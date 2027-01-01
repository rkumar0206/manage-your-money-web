import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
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
import { ToastService } from '../../../../core/services/toast.service';
import { RecurringBillService } from '../../services/recurring-bill.service';
import { OccurrenceAdjustRequest, OccurrenceResponse } from '../../models/recurring-bill.model';
import { extractHttpErrorMessage } from '../../../shared/utils/http-error.util';

@Component({
  selector: 'app-adjust-occurrence-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, BottomSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet
      title="Adjust occurrence"
      [subtitle]="occurrence().billName"
      [dismissible]="!submitting()"
      (closed)="onSheetClosed()"
    >
      <div class="space-y-4">
        <div>
          <label for="adj-due" class="mb-1.5 block text-sm font-medium text-slate-700">
            Due date <span class="text-red-500">*</span>
          </label>
          <input
            id="adj-due"
            type="date"
            [ngModel]="dueDate()"
            (ngModelChange)="dueDate.set($event)"
            class="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
          />
          <p class="mt-1 text-[11px] text-slate-400">
            Moving the date cancels active reminders and creates a new one.
          </p>
        </div>

        <div>
          <label for="adj-amount" class="mb-1.5 block text-sm font-medium text-slate-700">
            Expected amount
            <span class="ml-1 text-[11px] font-normal text-slate-400">optional</span>
          </label>
          <div class="relative">
            <span
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400"
              >₹</span
            >
            <input
              id="adj-amount"
              type="number"
              inputmode="decimal"
              step="0.01"
              min="0"
              [ngModel]="expectedAmount()"
              (ngModelChange)="expectedAmount.set($event)"
              placeholder="Leave empty for variable"
              class="w-full rounded-xl border border-slate-200 bg-white/80 py-3 pl-8 pr-3 text-sm font-semibold text-slate-900 placeholder-slate-400 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>
        </div>

        <div>
          <label for="adj-note" class="mb-1.5 block text-sm font-medium text-slate-700">
            Note
            <span class="ml-1 text-[11px] font-normal text-slate-400">optional</span>
          </label>
          <textarea
            id="adj-note"
            rows="2"
            maxlength="500"
            [ngModel]="note()"
            (ngModelChange)="note.set($event)"
            placeholder="Reason for adjustment…"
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
              Saving…
            } @else {
              Save changes
            }
          </button>
        </div>
      </div>
    </app-bottom-sheet>
  `,
})
export class AdjustOccurrenceDialogComponent implements OnInit {
  readonly occurrence = input.required<OccurrenceResponse>();

  readonly confirmed = output<OccurrenceResponse>();
  readonly closed = output<void>();

  private readonly billService = inject(RecurringBillService);
  private readonly toast = inject(ToastService);
  private readonly sheet = viewChild(BottomSheetComponent);

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly dueDate = signal('');
  protected readonly expectedAmount = signal<number | null>(null);
  protected readonly note = signal('');

  ngOnInit(): void {
    const occ = this.occurrence();
    this.dueDate.set(occ.dueDate);
    this.expectedAmount.set(occ.expectedAmount != null ? Number(occ.expectedAmount) : null);
    this.note.set(occ.note ?? '');
  }

  protected submit(): void {
    if (this.submitting()) return;

    const due = this.dueDate().trim();
    if (!due) {
      this.errorMessage.set('Due date is required.');
      return;
    }

    const rawAmt = this.expectedAmount();
    let amt: number | null = null;
    if (rawAmt != null) {
      const n = Number(rawAmt);
      if (Number.isNaN(n) || n < 0) {
        this.errorMessage.set('Expected amount must be 0 or more.');
        return;
      }
      amt = n;
    }

    const payload: OccurrenceAdjustRequest = {
      dueDate: due,
      expectedAmount: amt,
      note: this.note().trim() || null,
    };

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.billService
      .adjustOccurrence(this.occurrence().id, payload)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (updated) => {
          this.toast.success('Occurrence updated');
          this.confirmed.emit(updated);
          this.sheet()?.close();
        },
        error: (err: unknown) => {
          const msg = extractHttpErrorMessage(err, 'Could not adjust this occurrence.');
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
