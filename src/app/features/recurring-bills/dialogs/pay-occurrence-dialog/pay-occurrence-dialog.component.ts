import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { BottomSheetComponent } from '../../../../shared/components/bottom-sheet/bottom-sheet.component';
import { CheckmarkDrawComponent } from '../../../../shared/components/checkmark-draw/checkmark-draw.component';
import { InrCurrencyPipe } from '../../../shared/pipes/inr-currency.pipe';
import { ToastService } from '../../../../core/services/toast.service';
import { RecurringBillService } from '../../services/recurring-bill.service';
import { ExpenseService } from '../../../expense/services/expense.service';
import {
  DEFAULT_PILL_CLASS,
  PAYMENT_METHODS,
  PaymentMethodOption,
} from '../../../expense/models/expense.model';
import {
  OccurrenceResponse,
  PayOccurrenceRequest,
  RecurringBillResponse,
} from '../../models/recurring-bill.model';
import { extractHttpErrorMessage } from '../../../shared/utils/http-error.util';

@Component({
  selector: 'app-pay-occurrence-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    BottomSheetComponent,
    CheckmarkDrawComponent,
    InrCurrencyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet
      title="Pay bill"
      [subtitle]="occurrence().billName + ' · due ' + formatDate(occurrence().dueDate)"
      [dismissible]="!submitting() && !success()"
      (closed)="onSheetClosed()"
    >
      @if (success()) {
        <div class="flex flex-col items-center justify-center py-10 text-emerald-500">
          <app-checkmark-draw [size]="76" />
          <p class="mt-4 text-base font-bold text-slate-900">Paid!</p>
          <p class="mt-1 text-xs text-slate-500">{{ amount() | inr }} recorded as an expense</p>
        </div>
      } @else {
        <div class="space-y-4">
          <!-- Summary -->
          <div
            class="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3.5 py-2.5 text-xs"
          >
            <span class="text-slate-500">
              Expected
              <span class="font-semibold text-slate-800">
                @if (occurrence().expectedAmount != null) {
                  {{ occurrence().expectedAmount | inr }}
                } @else {
                  Variable
                }
              </span>
            </span>
            <span
              class="font-semibold"
              [class.text-red-600]="occurrence().daysUntilDue <= 0"
              [class.text-slate-500]="occurrence().daysUntilDue > 0"
            >
              @if (occurrence().daysUntilDue < 0) {
                Overdue by {{ -occurrence().daysUntilDue }}d
              } @else if (occurrence().daysUntilDue === 0) {
                Due today
              } @else {
                Due in {{ occurrence().daysUntilDue }}d
              }
            </span>
          </div>

          <!-- Amount -->
          <div>
            <label for="pay-amount" class="mb-1.5 block text-sm font-medium text-slate-700">
              Amount <span class="text-red-500">*</span>
            </label>
            <div class="relative">
              <span
                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400"
                >₹</span
              >
              <input
                id="pay-amount"
                type="number"
                inputmode="decimal"
                step="0.01"
                min="0"
                [ngModel]="amount()"
                (ngModelChange)="onAmountInput($event)"
                placeholder="0.00"
                class="w-full rounded-xl border border-slate-200 bg-white/80 py-3 pl-8 pr-3 text-sm font-semibold text-slate-900 placeholder-slate-400 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>
            @if (isVariable()) {
              <p class="mt-1 text-[11px] text-slate-400">
                Variable bill — enter the actual amount paid.
              </p>
            }
          </div>

          <!-- Paid on -->
          <div>
            <label for="pay-date" class="mb-1.5 block text-sm font-medium text-slate-700">
              Paid on
            </label>
            <input
              id="pay-date"
              type="datetime-local"
              [ngModel]="paidAt()"
              (ngModelChange)="paidAt.set($event)"
              class="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>

          <!-- Spent on -->
          <div>
            <label for="pay-spent-on" class="mb-1.5 block text-sm font-medium text-slate-700">
              Spent on
              <span class="ml-1 text-[11px] font-normal text-slate-400">expense note</span>
            </label>
            <input
              id="pay-spent-on"
              type="text"
              maxlength="500"
              [ngModel]="spentOn()"
              (ngModelChange)="spentOn.set($event)"
              placeholder="e.g. Netflix monthly"
              class="w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 shadow-sm outline-none transition-all duration-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>

          <!-- Payment methods -->
          <div>
            <p class="mb-2 text-sm font-medium text-slate-700">Payment methods</p>
            <div class="flex flex-wrap gap-2">
              @for (m of paymentMethodOptions(); track m.value) {
                <button
                  type="button"
                  (click)="toggleMethod(m.value)"
                  [class]="
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95 ' +
                    (isMethodSelected(m.value)
                      ? m.pillClass + ' ring-2 ring-indigo-500/20'
                      : 'border-slate-200 bg-white/60 text-slate-500 hover:border-slate-300 hover:text-slate-700')
                  "
                >
                  @if (isMethodSelected(m.value)) {
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      class="h-3.5 w-3.5"
                    >
                      <path
                        fill-rule="evenodd"
                        d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                        clip-rule="evenodd"
                      />
                    </svg>
                  }
                  {{ m.label }}
                </button>
              }
            </div>
          </div>

          <!-- Note -->
          <div>
            <label for="pay-note" class="mb-1.5 block text-sm font-medium text-slate-700">
              Note
              <span class="ml-1 text-[11px] font-normal text-slate-400">optional</span>
            </label>
            <textarea
              id="pay-note"
              rows="2"
              maxlength="500"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
              placeholder="Anything worth remembering…"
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
                Paying…
              } @else {
                Mark as paid
              }
            </button>
          </div>
        </div>
      }
    </app-bottom-sheet>
  `,
})
export class PayOccurrenceDialogComponent implements OnInit {
  readonly occurrence = input.required<OccurrenceResponse>();
  readonly bill = input.required<RecurringBillResponse>();

  readonly confirmed = output<OccurrenceResponse>();
  readonly closed = output<void>();

  private readonly billService = inject(RecurringBillService);
  private readonly expenseService = inject(ExpenseService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sheet = viewChild(BottomSheetComponent);

  protected readonly submitting = signal(false);
  protected readonly success = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly amount = signal<number | null>(null);
  protected readonly paidAt = signal('');
  protected readonly spentOn = signal('');
  protected readonly note = signal('');
  protected readonly selectedMethods = signal<ReadonlySet<string>>(new Set());

  /** Distinct payment methods actually used by the user (from expense history). */
  private readonly historyMethods = signal<string[]>([]);

  private successTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly isVariable = computed(() => this.bill().amountType === 'VARIABLE');

  protected readonly paymentMethodOptions = computed<PaymentMethodOption[]>(() => {
    const map = new Map<string, PaymentMethodOption>();

    for (const m of PAYMENT_METHODS) map.set(m.value, m);

    const add = (value: string) => {
      if (!value) return;
      if (!map.has(value)) {
        map.set(value, {
          value,
          label: value.replace(/_/g, ' '),
          pillClass: DEFAULT_PILL_CLASS,
        });
      }
    };

    for (const m of this.historyMethods()) add(m);
    for (const m of this.bill().paymentMethods ?? []) add(m);
    for (const m of this.selectedMethods()) add(m);

    return [...map.values()];
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.successTimer) clearTimeout(this.successTimer);
    });
  }

  ngOnInit(): void {
    const occ = this.occurrence();
    const bill = this.bill();
    this.amount.set(occ.expectedAmount != null ? Number(occ.expectedAmount) : null);
    this.paidAt.set(this.toLocalInput(new Date()));
    this.spentOn.set(bill.name);
    this.note.set(occ.note ?? '');
    this.selectedMethods.set(new Set(bill.paymentMethods ?? []));
    this.loadDistinctMethods();
  }

  private loadDistinctMethods(): void {
    this.expenseService
      .distinctPaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.historyMethods.set(res.methods ?? []),
        error: () => {
          /* non-critical — predefined + bill methods are still shown */
        },
      });
  }

  protected onAmountInput(value: number | null): void {
    this.amount.set(value);
  }

  protected toggleMethod(method: string): void {
    if (this.submitting() || this.success()) return;
    this.selectedMethods.update((curr) => {
      const next = new Set(curr);
      if (next.has(method)) next.delete(method);
      else next.add(method);
      return next;
    });
  }

  protected isMethodSelected(method: string): boolean {
    return this.selectedMethods().has(method);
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

    const rawAmount = this.amount();
    const amountNum = rawAmount == null ? NaN : Number(rawAmount);
    if (Number.isNaN(amountNum) || amountNum < 0) {
      this.errorMessage.set('Please enter a valid amount (0 or more).');
      return;
    }

    let paidAtIso: string | null = null;
    const local = this.paidAt().trim();
    if (local) {
      const d = new Date(local);
      if (Number.isNaN(d.getTime())) {
        this.errorMessage.set('Please enter a valid paid date/time.');
        return;
      }
      paidAtIso = d.toISOString();
    }

    const payload: PayOccurrenceRequest = {
      amount: amountNum,
      paidAt: paidAtIso,
      spentOn: this.spentOn().trim() || this.bill().name,
      paymentMethods: [...this.selectedMethods()],
      note: this.note().trim() || null,
    };

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.billService
      .payOccurrence(this.occurrence().id, payload)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (updated) => {
          this.success.set(true);
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([10, 40, 20]);
          }
          this.successTimer = setTimeout(() => {
            this.confirmed.emit(updated);
            this.sheet()?.close();
          }, 850);
        },
        error: (err: unknown) => {
          const msg = extractHttpErrorMessage(err, 'Could not pay this occurrence.');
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

  private toLocalInput(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}
