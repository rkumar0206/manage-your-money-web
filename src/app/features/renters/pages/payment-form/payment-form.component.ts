import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { startWith } from 'rxjs/operators';
import { finalize } from 'rxjs';
import {
  RenterPaymentService,
  RenterPaymentRequest,
  PaymentExtra,
} from '../../services/renter-payment.service';

@Component({
  selector: 'app-payment-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './payment-form.component.html',
  styleUrl: './payment-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly paymentService = inject(RenterPaymentService);

  readonly renterId = input.required<string>();
  readonly paymentId = input<string | undefined>(undefined);

  protected readonly isEdit = computed(() => !!this.paymentId());
  protected readonly isLoading = signal(false);
  protected readonly isFetching = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly previousDueOrAdvance = signal<number>(0);

  protected readonly isPrevReadingEditable = signal(false);

  protected readonly months = [
    { value: 1, name: 'January' },
    { value: 2, name: 'February' },
    { value: 3, name: 'March' },
    { value: 4, name: 'April' },
    { value: 5, name: 'May' },
    { value: 6, name: 'June' },
    { value: 7, name: 'July' },
    { value: 8, name: 'August' },
    { value: 9, name: 'September' },
    { value: 10, name: 'October' },
    { value: 11, name: 'November' },
    { value: 12, name: 'December' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    billPeriodType: ['BY_MONTH' as 'BY_MONTH' | 'BY_DATE', Validators.required],

    fromMonth: [new Date().getMonth() + 1],
    fromYear: [new Date().getFullYear()],
    toMonth: [new Date().getMonth() + 1],
    toYear: [new Date().getFullYear()],
    numberOfMonths: [1],

    fromDate: [''],
    toDate: [''],

    houseRent: [0, Validators.required],
    parkingRent: [0],
    note: [''],

    electricityBillIncluded: [false],
    elecPreviousReading: [0],
    elecCurrentReading: [0],
    elecRate: [0],

    extras: this.fb.array([]),

    amountPaid: [0, Validators.required],
  });

  protected get extras() {
    return this.form.controls.extras as FormArray;
  }

  private readonly formValue = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
  );

  // 1. Calculate Net Demand (Correctly applying the months multiplier)
  protected readonly netDemand = computed(() => {
    const v = this.formValue();
    if (!v) return 0;

    let totalElecBill = 0;
    if (
      v.electricityBillIncluded &&
      v.elecCurrentReading != null &&
      v.elecPreviousReading != null
    ) {
      const diff = (v.elecCurrentReading || 0) - (v.elecPreviousReading || 0);
      totalElecBill = diff * (v.elecRate || 0);
    }

    let extrasTotal = 0;
    if (v.extras && Array.isArray(v.extras)) {
      extrasTotal = v.extras.reduce((sum: number, e: any) => sum + (Number(e.fieldAmount) || 0), 0);
    }

    const baseRent = Number(v.houseRent) || 0;
    const parking = Number(v.parkingRent) || 0;
    const prevDue = this.previousDueOrAdvance() || 0;

    let totalBase = baseRent + parking + extrasTotal;

    // Apply the months multiplier here
    if (v.billPeriodType === 'BY_MONTH') {
      const months = Number(v.numberOfMonths) || 1;
      totalBase = totalBase * months;
    }

    return totalBase + totalElecBill - prevDue;
  });

  // 2. Build the full preview
  protected readonly localBillPreview = computed(() => {
    const v = this.formValue();
    if (!v) return null;

    let diffReading = 0;
    let totalElecBill = 0;
    if (
      v.electricityBillIncluded &&
      v.elecCurrentReading != null &&
      v.elecPreviousReading != null
    ) {
      diffReading = (v.elecCurrentReading || 0) - (v.elecPreviousReading || 0);
      totalElecBill = diffReading * (v.elecRate || 0);
    }

    let extrasTotal = 0;
    if (v.extras && Array.isArray(v.extras)) {
      extrasTotal = v.extras.reduce((sum: number, e: any) => sum + (Number(e.fieldAmount) || 0), 0);
    }

    const baseRent = Number(v.houseRent) || 0;
    const parking = Number(v.parkingRent) || 0;
    const amountPaid = Number(v.amountPaid) || 0;
    const months = Number(v.numberOfMonths) || 1;

    const nd = this.netDemand();
    const currentDueOrAdvance = amountPaid - nd;

    return {
      houseRent: baseRent,
      parkingRent: parking,
      extrasTotal: extrasTotal,
      elecTotalBill: totalElecBill,
      diffReading: diffReading,
      netDemand: nd,
      amountPaid,
      currentDueOrAdvance,
      isMultiMonth: v.billPeriodType === 'BY_MONTH' && months > 1,
      months: months,
    };
  });

  constructor() {
    this.form.controls.fromMonth.valueChanges.subscribe(() => this.calculateMonths());
    this.form.controls.fromYear.valueChanges.subscribe(() => this.calculateMonths());
    this.form.controls.toMonth.valueChanges.subscribe(() => this.calculateMonths());
    this.form.controls.toYear.valueChanges.subscribe(() => this.calculateMonths());

    // 3. Safe Auto-fill effect (prevents infinite loops)
    effect(
      () => {
        const nd = this.netDemand();
        untracked(() => {
          // Only update if the value is different to prevent loop
          if (this.form.controls.amountPaid.value !== nd) {
            this.form.controls.amountPaid.setValue(nd, { emitEvent: true });
          }
        });
      },
      { allowSignalWrites: true },
    );

    effect(
      () => {
        const rId = Number(this.renterId());
        if (rId) this.loadInitialData(rId);
      },
      { allowSignalWrites: true },
    );
  }

  private loadInitialData(rId: number) {
    this.isFetching.set(true);
    this.errorMessage.set(null);

    if (this.isEdit()) {
      this.paymentService
        .getPaymentById(Number(this.paymentId()))
        .pipe(finalize(() => this.isFetching.set(false))) // GUARANTEES loading stops
        .subscribe({
          next: (p) => {
            this.previousDueOrAdvance.set(p.previousDueOrAdvance);
            this.form.patchValue({
              billPeriodType: p.billPeriodType,
              houseRent: p.houseRent,
              parkingRent: p.parkingRent,
              note: p.note,
              electricityBillIncluded: p.electricityBillIncluded,
              elecPreviousReading: p.elecPreviousReading,
              elecCurrentReading: p.elecCurrentReading,
              elecRate: p.elecRate,
              amountPaid: p.amountPaid,
              ...(p.billPeriodType === 'BY_MONTH'
                ? {
                    fromMonth: p.fromMonth,
                    fromYear: p.fromYear,
                    toMonth: p.toMonth,
                    toYear: p.toYear,
                    numberOfMonths: p.numberOfMonths,
                  }
                : {
                    fromDate: p.fromDate ? p.fromDate.split('T')[0] : '',
                    toDate: p.toDate ? p.toDate.split('T')[0] : '',
                  }),
            });
            this.extras.clear();
            p.extras?.forEach((e) => this.addExtra(e.fieldName, e.fieldAmount));
          },
          error: () => this.errorMessage.set('Failed to load payment details.'),
        });
    } else {
      this.paymentService
        .getPrefillData(rId)
        .pipe(finalize(() => this.isFetching.set(false)))
        .subscribe({
          next: (data) => {
            this.isPrevReadingEditable.set(data.elecPreviousReading == null);
            this.previousDueOrAdvance.set(data.previousDueOrAdvance);

            // Auto-switch to BY_DATE if month fields are missing but dates exist
            if (
              (!data.nextFromMonth || !data.nextToMonth) &&
              data.nextFromDate &&
              data.nextToDate
            ) {
              this.form.controls.billPeriodType.setValue('BY_DATE');
            }

            this.form.patchValue({
              houseRent: data.houseRent,
              parkingRent: data.parkingRent,
              electricityBillIncluded: data.electricityBillIncluded,
              elecPreviousReading: data.elecPreviousReading,
              elecCurrentReading: data.elecPreviousReading,
              elecRate: data.elecRate,
              fromMonth: data.nextFromMonth || new Date().getMonth() + 1,
              fromYear: data.nextFromYear || new Date().getFullYear(),
              toMonth: data.nextToMonth || new Date().getMonth() + 1,
              toYear: data.nextToYear || new Date().getFullYear(),
              fromDate: this.formatToLocalDate(data.nextFromDate),
              toDate: this.formatToLocalDate(data.nextToDate),
            });
            this.extras.clear();
            data.extras?.forEach((e) => this.addExtra(e.fieldName, e.fieldAmount));
            this.calculateMonths();
          },
          error: () => this.errorMessage.set('Failed to load prefill data.'),
        });
    }
  }

  protected addExtra(name = '', amount = 0): void {
    this.extras.push(
      this.fb.nonNullable.group({
        fieldName: [name, Validators.required],
        fieldAmount: [amount, Validators.required],
      }),
    );
  }

  protected removeExtra(index: number): void {
    this.extras.removeAt(index);
  }

  private calculateMonths(): void {
    if (this.form.controls.billPeriodType.value !== 'BY_MONTH') return;
    const fM = this.form.controls.fromMonth.value;
    const fY = this.form.controls.fromYear.value;
    const tM = this.form.controls.toMonth.value;
    const tY = this.form.controls.toYear.value;

    if (fM && fY && tM && tY) {
      const months = (tY - fY) * 12 + (tM - fM) + 1;
      this.form.controls.numberOfMonths.setValue(Math.max(1, months));
    }
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    const payload = this.buildPayload();

    const req$ = this.isEdit()
      ? this.paymentService.updatePayment(Number(this.paymentId()), payload)
      : this.paymentService.createPayment(payload);

    req$.pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: () => this.router.navigate(['/renters/renter', this.renterId()]),
      error: (err) => this.errorMessage.set(err?.error?.message || 'Failed to save payment.'),
    });
  }

  private buildPayload(): RenterPaymentRequest {
    const v = this.form.getRawValue();
    return {
      renterId: Number(this.renterId()),
      amountPaid: v.amountPaid,
      billPeriodType: v.billPeriodType,
      houseRent: v.houseRent,
      parkingRent: v.parkingRent,
      note: v.note,
      extras: v.extras as PaymentExtra[],
      electricityBillIncluded: v.electricityBillIncluded,
      elecPreviousReading: v.elecPreviousReading,
      elecCurrentReading: v.elecCurrentReading,
      elecRate: v.elecRate,
      ...(v.billPeriodType === 'BY_MONTH'
        ? {
            fromMonth: v.fromMonth,
            fromYear: v.fromYear,
            toMonth: v.toMonth,
            toYear: v.toYear,
            numberOfMonths: v.numberOfMonths,
          }
        : {
            fromDate: v.fromDate ? new Date(v.fromDate).toISOString() : undefined,
            toDate: v.toDate ? new Date(v.toDate).toISOString() : undefined,
          }),
    };
  }

  private formatToLocalDate(isoString: string | null | undefined): string {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';

    // Get local year, month, and day
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  // Add this new computed signal near the top of your class
  protected readonly isDateRangeValid = computed(() => {
    const v = this.formValue();
    if (!v) return true;

    if (v.billPeriodType === 'BY_MONTH') {
      const fM = Number(v.fromMonth);
      const fY = Number(v.fromYear);
      const tM = Number(v.toMonth);
      const tY = Number(v.toYear);

      // If empty, let the form validators handle it
      if (!fM || !fY || !tM || !tY) return true;

      // Invalid if "To" is strictly BEFORE "From"
      if (tY < fY) return false;
      if (tY === fY && tM < fM) return false;

      // Valid if they are equal or "To" is after "From"
      return true;
    } else {
      if (!v.fromDate || !v.toDate) return true;

      const from = new Date(v.fromDate).getTime();
      const to = new Date(v.toDate).getTime();

      // Valid if To is equal to or after From
      return to >= from;
    }
  });
}
