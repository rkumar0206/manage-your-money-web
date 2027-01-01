import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { finalize, startWith } from 'rxjs';

import { InrCurrencyPipe } from '../../../shared/pipes/inr-currency.pipe';
import { ToastService } from '../../../../core/services/toast.service';
import { ExpenseService } from '../../../expense/services/expense.service';
import { ExpenseCategoryService } from '../../../expense-category/services/expense-category.service';
import { CategoryName } from '../../../expense-category/models/expense-category.model';
import {
  DEFAULT_PILL_CLASS,
  PAYMENT_METHODS,
  PaymentMethodOption,
} from '../../../expense/models/expense.model';
import {
  AMOUNT_TYPES,
  AmountType,
  BILL_KINDS,
  BILL_KIND_MAP,
  FREQUENCIES,
  FREQUENCY_MAP,
  RecurrenceFrequency,
  RecurringBillCreateRequest,
  RecurringBillResponse,
  RecurringBillUpdateRequest,
} from '../../models/recurring-bill.model';
import { RecurringBillService } from '../../services/recurring-bill.service';
import {
  PillGlideTabsComponent,
  PillOption,
} from '../../../../shared/components/pill-glide-tabs/pill-glide-tabs.component';
import { ReminderStore } from '../../stores/reminder.store';
import { extractHttpErrorMessage } from '../../../shared/utils/http-error.util';

// ===========================================================================
// Client-side recurrence preview (mirrors RecurrenceCalculator, next N only)
// ===========================================================================

interface Ymd {
  y: number;
  m: number;
  d: number;
}

function parseIsoDate(iso: string): Ymd | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(y, m - 1, d);
  if (check.getFullYear() !== y || check.getMonth() !== m - 1 || check.getDate() !== d) {
    return null;
  }
  return { y, m, d };
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

function addMonthsClamped(start: Ymd, addMonths: number): Ymd {
  const total = start.y * 12 + (start.m - 1) + addMonths;
  const ny = Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  const nd = Math.min(start.d, daysInMonth(ny, nm));
  return { y: ny, m: nm, d: nd };
}

function toIso(v: Ymd): string {
  return `${v.y}-${String(v.m).padStart(2, '0')}-${String(v.d).padStart(2, '0')}`;
}

function nthOccurrence(
  start: Ymd,
  frequency: RecurrenceFrequency,
  interval: number,
  n: number,
): Ymd {
  const mult = n * interval;
  switch (frequency) {
    case 'DAILY': {
      const dt = new Date(start.y, start.m - 1, start.d + mult);
      return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
    }
    case 'WEEKLY': {
      const dt = new Date(start.y, start.m - 1, start.d + mult * 7);
      return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
    }
    case 'MONTHLY':
      return addMonthsClamped(start, mult);
    case 'YEARLY':
      return addMonthsClamped(start, mult * 12);
  }
}

function computeNextOccurrences(
  startIso: string,
  endIso: string | null,
  frequency: RecurrenceFrequency,
  interval: number,
  count = 3,
): string[] {
  const start = parseIsoDate(startIso);
  if (!start || interval <= 0) return [];
  const end = endIso ? parseIsoDate(endIso) : null;
  const startStr = toIso(start);
  const endStr = end ? toIso(end) : null;
  if (endStr && startStr > endStr) return [];

  const out: string[] = [];
  for (let n = 0; out.length < count && n < 1000; n++) {
    const occ = nthOccurrence(start, frequency, interval, n);
    const iso = toIso(occ);
    if (endStr && iso > endStr) break;
    out.push(iso);
  }
  return out;
}

function yearlyEquivalent(
  amount: number,
  frequency: RecurrenceFrequency,
  interval: number,
): number | null {
  if (!Number.isFinite(amount) || amount < 0 || interval <= 0) return null;
  let yearly: number;
  switch (frequency) {
    case 'DAILY':
      yearly = (amount * 365) / interval;
      break;
    case 'WEEKLY':
      yearly = (amount * 52) / interval;
      break;
    case 'MONTHLY':
      yearly = (amount * 12) / interval;
      break;
    case 'YEARLY':
      yearly = amount / interval;
      break;
  }
  return Math.round(yearly * 100) / 100;
}

function monthlyEquivalent(
  amount: number,
  frequency: RecurrenceFrequency,
  interval: number,
): number | null {
  const yearly = yearlyEquivalent(amount, frequency, interval);
  if (yearly == null) return null;
  return Math.round((yearly / 12) * 100) / 100;
}

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ===========================================================================

@Component({
  selector: 'app-bill-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    PillGlideTabsComponent,
    InrCurrencyPipe,
    FormsModule,
  ],
  templateUrl: './bill-form.component.html',
  styleUrl: './bill-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BillFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly billService = inject(RecurringBillService);
  private readonly categoryService = inject(ExpenseCategoryService);
  private readonly expenseService = inject(ExpenseService);
  private readonly toast = inject(ToastService);

  /** Route param — present only in edit mode (withComponentInputBinding). */
  readonly id = input<string | undefined>(undefined);

  protected readonly isEdit = computed(() => !!this.id());

  protected readonly isLoading = signal(false);
  protected readonly isPrefetching = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly archivedWarning = signal(false);
  protected readonly previewOpen = signal(false);

  protected readonly categories = signal<CategoryName[]>([]);
  protected readonly historyMethods = signal<string[]>([]);
  protected readonly selectedPaymentMethods = signal<ReadonlySet<string>>(new Set());

  // ---- Option lists ----
  protected readonly kindOptions = BILL_KINDS;
  protected readonly amountTypePillOptions: PillOption[] = AMOUNT_TYPES.map((t) => ({
    value: t.value,
    label: t.label,
  }));
  protected readonly frequencyPillOptions: PillOption[] = FREQUENCIES.map((f) => ({
    value: f.value,
    label: f.label,
  }));

  // ---- Form ----
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    description: ['', [Validators.maxLength(255)]],
    kind: ['BILL' as import('../../models/recurring-bill.model').BillKind],
    amountType: ['FIXED' as AmountType],
    amount: [null as number | null, [Validators.required, Validators.min(0)]],
    categoryId: [null as number | null, [Validators.required]],
    paymentMethods: [[] as string[]],
    frequency: ['MONTHLY' as RecurrenceFrequency, [Validators.required]],
    interval: [1, [Validators.required, Validators.min(1), Validators.max(365)]],
    startDate: [todayIso(), [Validators.required]],
    endDate: [''],
    autoPost: [false],
    reminderDaysBefore: [3, [Validators.min(0), Validators.max(30)]],
    note: ['', [Validators.maxLength(500)]],
  });

  protected get nameCtrl() {
    return this.form.controls.name;
  }
  protected get descriptionCtrl() {
    return this.form.controls.description;
  }
  protected get amountCtrl() {
    return this.form.controls.amount;
  }
  protected get categoryCtrl() {
    return this.form.controls.categoryId;
  }
  protected get intervalCtrl() {
    return this.form.controls.interval;
  }
  protected get startDateCtrl() {
    return this.form.controls.startDate;
  }
  protected get endDateCtrl() {
    return this.form.controls.endDate;
  }
  protected get reminderCtrl() {
    return this.form.controls.reminderDaysBefore;
  }
  protected get noteCtrl() {
    return this.form.controls.note;
  }

  /** Live snapshot of raw form values. */
  private readonly formValue = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  // ---- Live derived signals ----
  protected readonly amountType = computed(() => this.formValue().amountType);
  protected readonly isVariable = computed(() => this.amountType() === 'VARIABLE');
  protected readonly frequency = computed(() => this.formValue().frequency);
  protected readonly interval = computed(() => Number(this.formValue().interval) || 1);
  protected readonly startDate = computed(() => this.formValue().startDate);
  protected readonly endDate = computed(() => this.formValue().endDate);
  protected readonly autoPostValue = computed(() => !!this.formValue().autoPost);
  private readonly reminderStore = inject(ReminderStore);

  protected readonly endDateError = computed<string | null>(() => {
    const v = this.formValue();
    if (!v.endDate || !v.startDate) return null;
    if (v.endDate < v.startDate) return 'End date must be on or after start date.';
    return null;
  });

  protected readonly intervalSuffix = computed(() => {
    const f = FREQUENCY_MAP.get(this.frequency()!!);
    const unit = f?.unit ?? 'month';
    return this.interval() === 1 ? unit : `${unit}s`;
  });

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
    for (const m of this.selectedPaymentMethods()) add(m);

    return [...map.values()];
  });

  protected readonly scheduleText = computed(() => {
    const f = FREQUENCY_MAP.get(this.frequency()!!);
    if (!f) return '';
    const n = this.interval();
    return n === 1 ? `Every ${f.unit}` : `Every ${n} ${f.unit}s`;
  });

  protected readonly preview = computed(() => {
    const v = this.formValue();
    const amountNum = v.amountType === 'FIXED' && v.amount != null ? Number(v.amount) : null;
    const validAmount = amountNum != null && Number.isFinite(amountNum) && amountNum >= 0;

    const freq = v.frequency ?? 'MONTHLY';
    const intv = Number(v.interval) || 1;

    return {
      name: (v.name ?? '').trim() || 'Bill name',
      description: (v.description ?? '').trim() || null,
      kindLabel: BILL_KIND_MAP.get(v.kind!!)?.label ?? v.kind,
      isVariable: v.amountType === 'VARIABLE',
      amount: validAmount ? amountNum : null,
      schedule: this.scheduleText(),
      monthlyEq: validAmount ? monthlyEquivalent(amountNum!, freq, intv) : null,
      yearlyEq: validAmount ? yearlyEquivalent(amountNum!, freq, intv) : null,
      nextDates: computeNextOccurrences(v.startDate ?? '', v.endDate || null, freq, intv, 3),
      categoryName: this.categories().find((c) => c.id === v.categoryId)?.name ?? null,
      methods: [...this.selectedPaymentMethods()],
      autoPost: !!v.autoPost && v.amountType === 'FIXED',
      reminderDays: Number(v.reminderDaysBefore) || 0,
    };
  });

  protected readonly formatDate = (iso: string): string => {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  };

  constructor() {
    this.loadCategories();
    this.loadDistinctMethods();

    // Edit mode: fetch bill and patch the form
    effect(() => {
      const editId = this.id();
      if (!editId) return;
      untracked(() => this.loadBill(Number(editId)));
    });
  }

  ngOnInit(): void {
    this.syncAmountTypeState('FIXED', true);
  }

  // =========================================================================
  // Loaders
  // =========================================================================

  private loadCategories(): void {
    this.categoryService
      .getNames()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => this.categories.set(data ?? []),
        error: () => {
          this.errorMessage.set('Could not load categories.');
        },
      });
  }

  private loadDistinctMethods(): void {
    this.expenseService
      .distinctPaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.historyMethods.set(res.methods ?? []),
        error: () => {
          /* non-critical */
        },
      });
  }

  private loadBill(billId: number): void {
    if (Number.isNaN(billId)) {
      this.errorMessage.set('Invalid bill id.');
      return;
    }

    this.isPrefetching.set(true);
    this.errorMessage.set(null);
    this.archivedWarning.set(false);

    this.billService
      .getById(billId)
      .pipe(finalize(() => this.isPrefetching.set(false)))
      .subscribe({
        next: (bill) => this.patchFromBill(bill),
        error: () => this.errorMessage.set('Could not load this recurring bill.'),
      });
  }

  private patchFromBill(bill: RecurringBillResponse): void {
    this.archivedWarning.set(bill.status === 'ARCHIVED');

    this.form.patchValue({
      name: bill.name ?? '',
      description: bill.description ?? '',
      kind: bill.kind,
      amountType: bill.amountType,
      amount: bill.amount != null ? Number(bill.amount) : null,
      categoryId: bill.categoryId,
      paymentMethods: bill.paymentMethods ?? [],
      frequency: bill.frequency,
      interval: bill.interval,
      startDate: bill.startDate,
      endDate: bill.endDate ?? '',
      autoPost: bill.autoPost,
      reminderDaysBefore: bill.reminderDaysBefore,
      note: bill.note ?? '',
    });

    this.selectedPaymentMethods.set(new Set(bill.paymentMethods ?? []));

    // Sync dependent controls after patch (autoPost disabled when variable etc.)
    this.syncAmountTypeState(bill.amountType, true);
  }

  // =========================================================================
  // Amount type / autoPost state
  // =========================================================================

  protected onAmountTypeChange(value: string): void {
    const next = value as AmountType;
    if (next === this.form.controls.amountType.value) return;
    this.form.controls.amountType.setValue(next);
    this.form.controls.amountType.markAsDirty();
    this.syncAmountTypeState(next, false);
  }

  private syncAmountTypeState(type: AmountType, preserveAutoPost: boolean): void {
    const amount = this.form.controls.amount;
    const autoPost = this.form.controls.autoPost;

    if (type === 'VARIABLE') {
      amount.clearValidators();
      amount.updateValueAndValidity({ emitEvent: false });
      if (!preserveAutoPost) {
        autoPost.setValue(false);
        autoPost.markAsDirty();
      }
      autoPost.disable({ emitEvent: false });
    } else {
      amount.setValidators([Validators.required, Validators.min(0)]);
      amount.updateValueAndValidity({ emitEvent: false });
      autoPost.enable({ emitEvent: false });
    }
  }

  protected toggleAutoPost(): void {
    const ctrl = this.form.controls.autoPost;
    if (ctrl.disabled) return;
    ctrl.setValue(!ctrl.value);
    ctrl.markAsDirty();
  }

  // =========================================================================
  // Payment methods
  // =========================================================================

  protected isMethodSelected(method: string): boolean {
    return this.selectedPaymentMethods().has(method);
  }

  protected toggleMethod(method: string): void {
    const next = new Set(this.selectedPaymentMethods());
    if (next.has(method)) next.delete(method);
    else next.add(method);
    this.selectedPaymentMethods.set(next);

    const ctrl = this.form.controls.paymentMethods;
    ctrl.setValue([...next]);
    ctrl.markAsDirty();
  }

  // =========================================================================
  // Frequency / interval
  // =========================================================================

  protected onFrequencyChange(value: string): void {
    const next = value as RecurrenceFrequency;
    if (next === this.form.controls.frequency.value) return;
    this.form.controls.frequency.setValue(next);
    this.form.controls.frequency.markAsDirty();
  }

  protected onIntervalInput(value: number | null): void {
    const n = value == null ? 1 : Number(value);
    this.form.controls.interval.setValue(Number.isFinite(n) ? n : 1);
  }

  // =========================================================================
  // Submit / cancel
  // =========================================================================

  protected onSubmit(): void {
    if (this.archivedWarning()) return;

    if (this.form.invalid || this.endDateError()) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.getRawValue();
    const isVariable = v.amountType === 'VARIABLE';

    const payload: RecurringBillCreateRequest = {
      name: v.name.trim(),
      description: v.description?.trim() || null,
      kind: v.kind,
      amountType: v.amountType,
      amount: isVariable ? null : Number(v.amount),
      currency: '₹',
      categoryId: Number(v.categoryId),
      paymentMethods: [...this.selectedPaymentMethods()],
      frequency: v.frequency,
      interval: Number(v.interval) || 1,
      startDate: v.startDate,
      endDate: v.endDate?.trim() || null,
      autoPost: !isVariable && !!v.autoPost,
      reminderDaysBefore: Number(v.reminderDaysBefore) || 0,
      note: v.note?.trim() || null,
    };

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const request$ = this.isEdit()
      ? this.billService.update(Number(this.id()), {
          ...payload,
          isSynced: false,
        } as RecurringBillUpdateRequest)
      : this.billService.create(payload);

    request$.pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (saved) => {
        this.toast.success(this.isEdit() ? 'Bill updated' : 'Bill created');
        this.reminderStore.refreshCount();
        void this.router.navigate(['/bills', saved.id]);
      },
      error: (err) => {
        const msg = extractHttpErrorMessage(err, 'Could not save the bill. Please try again.');
        this.errorMessage.set(msg);
        this.toast.error(msg);
      },
    });
  }

  protected onCancel(): void {
    if (this.isEdit() && this.id()) {
      void this.router.navigate(['/bills', this.id()]);
    } else {
      void this.router.navigate(['/bills']);
    }
  }

  protected togglePreview(): void {
    this.previewOpen.update((v) => !v);
  }

  protected methodLabel(method: string): string {
    return (
      this.paymentMethodOptions().find((m) => m.value === method)?.label ??
      method.replace(/_/g, ' ')
    );
  }

  protected methodPillClass(method: string): string {
    const base =
      'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ';
    return (
      base +
      (this.paymentMethodOptions().find((m) => m.value === method)?.pillClass ?? DEFAULT_PILL_CLASS)
    );
  }
}
