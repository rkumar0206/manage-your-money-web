import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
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
import { RecurringBillService } from '../../services/recurring-bill.service';
import { OccurrenceResponse } from '../../models/recurring-bill.model';
import { extractHttpErrorMessage } from '../../../shared/utils/http-error.util';

@Component({
  selector: 'app-skip-occurrence-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, BottomSheetComponent, CheckmarkDrawComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet
      title="Skip occurrence"
      [subtitle]="occurrence().billName + ' · due ' + formatDate(occurrence().dueDate)"
      [dismissible]="!submitting() && !success()"
      (closed)="onSheetClosed()"
    >
      @if (success()) {
        <div class="flex flex-col items-center justify-center py-10 text-amber-500">
          <app-checkmark-draw [size]="72" />
          <p class="mt-4 text-base font-bold text-slate-900">Skipped</p>
          <p class="mt-1 text-xs text-slate-500">No expense was created for this cycle.</p>
        </div>
      } @else {
        <div class="space-y-4">
          <div
            class="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-800"
          >
            Skipping marks this cycle as not paid and creates no expense. You can reopen it later
            from History.
          </div>

          <div>
            <label for="skip-note" class="mb-1.5 block text-sm font-medium text-slate-700">
              Note
              <span class="ml-1 text-[11px] font-normal text-slate-400">optional</span>
            </label>
            <textarea
              id="skip-note"
              rows="2"
              maxlength="500"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
              placeholder="Why are you skipping this cycle?"
              class="w-full resize-none rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            ></textarea>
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
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-amber-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-600 hover:shadow-xl active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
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
                Skipping…
              } @else {
                Skip occurrence
              }
            </button>
          </div>
        </div>
      }
    </app-bottom-sheet>
  `,
})
export class SkipOccurrenceDialogComponent {
  readonly occurrence = input.required<OccurrenceResponse>();

  readonly confirmed = output<OccurrenceResponse>();
  readonly closed = output<void>();

  private readonly billService = inject(RecurringBillService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sheet = viewChild(BottomSheetComponent);

  protected readonly submitting = signal(false);
  protected readonly success = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly note = signal('');

  private successTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.successTimer) clearTimeout(this.successTimer);
    });
  }

  protected formatDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  }

  protected submit(): void {
    if (this.submitting() || this.success()) return;

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.billService
      .skipOccurrence(this.occurrence().id, { note: this.note().trim() || null })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (updated) => {
          this.success.set(true);
          this.successTimer = setTimeout(() => {
            this.confirmed.emit(updated);
            this.sheet()?.close();
          }, 650);
        },
        error: (err: unknown) => {
          const msg = extractHttpErrorMessage(err, 'Could not skip this occurrence.');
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
}
