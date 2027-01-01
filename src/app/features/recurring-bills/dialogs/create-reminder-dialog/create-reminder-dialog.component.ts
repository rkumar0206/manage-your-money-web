import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';

import { BottomSheetComponent } from '../../../../shared/components/bottom-sheet/bottom-sheet.component';
import { CheckmarkDrawComponent } from '../../../../shared/components/checkmark-draw/checkmark-draw.component';
import { ToastService } from '../../../../core/services/toast.service';
import { ReminderStore } from '../../stores/reminder.store';
import { ReminderCreateRequest, ReminderResponse } from '../../models/reminder.model';

@Component({
  selector: 'app-create-reminder-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, BottomSheetComponent, CheckmarkDrawComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet
      title="New reminder"
      subtitle="Custom in-app reminder"
      [dismissible]="!submitting() && !success()"
      (closed)="onSheetClosed()"
    >
      @if (success()) {
        <div class="flex flex-col items-center justify-center py-10 text-indigo-500">
          <app-checkmark-draw [size]="72" />
          <p class="mt-4 text-base font-bold text-slate-900">Reminder scheduled</p>
          <p class="mt-1 text-xs text-slate-500">{{ successHint() }}</p>
        </div>
      } @else {
        <div class="space-y-4">
          <div>
            <label for="rem-title" class="mb-1.5 block text-sm font-medium text-slate-700">
              Title <span class="text-red-500">*</span>
            </label>
            <input
              id="rem-title"
              type="text"
              maxlength="255"
              [ngModel]="title()"
              (ngModelChange)="title.set($event)"
              placeholder="e.g. Pay credit card bill"
              class="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>

          <div>
            <label for="rem-message" class="mb-1.5 block text-sm font-medium text-slate-700">
              Message
              <span class="ml-1 text-[11px] font-normal text-slate-400">optional</span>
            </label>
            <textarea
              id="rem-message"
              rows="2"
              maxlength="500"
              [ngModel]="message()"
              (ngModelChange)="message.set($event)"
              placeholder="Any extra details…"
              class="w-full resize-none rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            ></textarea>
          </div>

          <div>
            <label for="rem-date" class="mb-1.5 block text-sm font-medium text-slate-700">
              Remind at <span class="text-red-500">*</span>
            </label>
            <input
              id="rem-date"
              type="datetime-local"
              [ngModel]="remindAtLocal()"
              (ngModelChange)="remindAtLocal.set($event)"
              class="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            />
            <p class="mt-1.5 text-[11px] text-slate-400">
              @if (isDueImmediately()) {
                This time is now or in the past — it will appear in your active reminders right
                away.
              } @else {
                It will appear in your reminders when it becomes due.
              }
            </p>
          </div>

          @if (errorMessage()) {
            <div
              role="alert"
              class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {{ errorMessage() }}
            </div>
          }

          <div class="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              (click)="close()"
              [disabled]="submitting()"
              class="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition-all duration-200 hover:border-slate-300 hover:text-slate-900 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              (click)="submit()"
              [disabled]="submitting()"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              @if (submitting()) {
                <svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-opacity="0.25"
                    stroke-width="4"
                  />
                  <path
                    d="M22 12a10 10 0 0 1-10 10"
                    stroke="currentColor"
                    stroke-width="4"
                    stroke-linecap="round"
                  />
                </svg>
                Creating…
              } @else {
                Create reminder
              }
            </button>
          </div>
        </div>
      }
    </app-bottom-sheet>
  `,
})
export class CreateReminderDialogComponent {
  readonly created = output<ReminderResponse>();
  readonly closed = output<void>();

  private readonly store = inject(ReminderStore);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sheet = viewChild(BottomSheetComponent);

  protected readonly submitting = signal(false);
  protected readonly success = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly title = signal('');
  protected readonly message = signal('');
  protected readonly remindAtLocal = signal(this.defaultLocalDateTime());

  protected readonly successHint = signal('');

  private successTimer: ReturnType<typeof setTimeout> | null = null;
  private createdReminder: ReminderResponse | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.successTimer) clearTimeout(this.successTimer);
    });
  }

  protected isDueImmediately(): boolean {
    const v = this.remindAtLocal().trim();
    if (!v) return false;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return false;
    return d.getTime() <= Date.now();
  }

  protected submit(): void {
    if (this.submitting() || this.success()) return;

    const title = this.title().trim();
    if (!title) {
      this.errorMessage.set('Title is required.');
      return;
    }

    const local = this.remindAtLocal().trim();
    if (!local) {
      this.errorMessage.set('Remind time is required.');
      return;
    }

    const date = new Date(local);
    if (Number.isNaN(date.getTime())) {
      this.errorMessage.set('Please enter a valid date/time.');
      return;
    }

    const payload: ReminderCreateRequest = {
      title,
      message: this.message().trim() || null,
      remindAt: date.toISOString(),
    };

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.store
      .createCustom(payload)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (created) => {
          this.createdReminder = created;
          this.success.set(true);
          this.successHint.set(
            this.isDueImmediately()
              ? 'It is due now and visible in reminders.'
              : 'It will appear in reminders when due.',
          );
          this.toast.success('Reminder created');
          this.successTimer = setTimeout(() => {
            this.created.emit(created);
            this.sheet()?.close();
          }, 800);
        },
        error: (err) => {
          const msg = err?.error?.message || err?.error?.error || 'Could not create reminder.';
          this.errorMessage.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected close(): void {
    if (this.submitting()) return;
    this.sheet()?.close();
  }

  protected onSheetClosed(): void {
    this.closed.emit();
  }

  private defaultLocalDateTime(): string {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}
