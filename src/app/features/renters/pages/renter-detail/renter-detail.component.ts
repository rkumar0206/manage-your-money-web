import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { RenterService } from '../../services/renter.service';
import { RenterPaymentService, RenterPaymentResponse } from '../../services/renter-payment.service';
import { RenterResponse } from '../../models/renters.model';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import {
  PaymentReceiptDialogComponent
} from '../../components/payment-receipt-dialog/payment-receipt-dialog.component';

@Component({
  selector: 'app-renter-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, ConfirmDialogComponent, PaymentReceiptDialogComponent],
  templateUrl: './renter-detail.component.html',
  styleUrl: './renter-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenterDetailComponent {
  private readonly renterService = inject(RenterService);
  private readonly paymentService = inject(RenterPaymentService);
  private readonly router = inject(Router);
  protected readonly receiptTarget = signal<RenterPaymentResponse | null>(null);

  readonly renterId = input.required<string>();

  protected readonly renter = signal<RenterResponse | null>(null);
  protected readonly payments = signal<RenterPaymentResponse[]>([]);

  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  // Dialog State
  protected readonly isPaymentFormOpen = signal(false);
  protected readonly paymentToEdit = signal<RenterPaymentResponse | null>(null);

  protected readonly deleteTarget = signal<RenterPaymentResponse | null>(null);
  protected readonly isDeleting = signal(false);

  // Computed stats for the top header
  protected readonly totalPaid = computed(() =>
    this.payments().reduce((sum, p) => sum + p.amountPaid, 0),
  );

  constructor() {
    effect(() => {
      const rId = Number(this.renterId());
      if (rId) this.loadData(rId);
    });
  }

  protected loadData(renterId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      renter: this.renterService.getRenterById(renterId),
      payments: this.paymentService.getPaymentsForRenter(renterId),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (res) => {
          this.renter.set(res.renter);
          this.payments.set(res.payments);
        },
        error: () => this.errorMessage.set('Could not load renter details.'),
      });
  }

  // --- Payment Actions ---
  protected openAddPayment(): void {
    if (this.renter()?.status === 'INACTIVE') return;
    this.router.navigate(['/renters/renter', this.renterId(), 'payment', 'new']);
  }

  protected openEditPayment(payment: RenterPaymentResponse): void {
    this.router.navigate(['/renters/renter', this.renterId(), 'payment', payment.id]);
  }

  protected onPaymentSaved(): void {
    this.isPaymentFormOpen.set(false);
    this.loadData(Number(this.renterId()));
  }

  protected confirmDeletePayment(): void {
    const target = this.deleteTarget();
    if (!target) return;

    this.isDeleting.set(true);
    this.paymentService
      .deletePayment(target.id)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.loadData(Number(this.renterId()));
        },
        error: (err) => alert(err?.error?.message || 'Failed to delete payment.'),
      });
  }

  // Helper for LIFO rule (Only index 0 is the latest payment)
  protected isLatestPayment(index: number): boolean {
    return index === 0;
  }

  protected formatMonth(month: number | undefined, year: number | undefined): string {
    if (!month || !year) return '';
    const d = new Date(year, month - 1);
    return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(d);
  }

  protected formatDate(iso: string | null | undefined): string {
    if (!iso) return '';
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  }

  protected formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '';
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  }

  protected readonly Number = Number;

  // Add method
  protected openReceipt(payment: RenterPaymentResponse, event: Event): void {
    event.stopPropagation();
    this.receiptTarget.set(payment);
  }
}
