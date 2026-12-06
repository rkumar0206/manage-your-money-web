import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RenterPaymentResponse } from '../../services/renter-payment.service';
import { RenterResponse } from '../../models/renters.model';
import { ScrollLockDirective } from '../../../shared/directives/scroll-lock.directive';

@Component({
  selector: 'app-payment-receipt-dialog',
  standalone: true,
  imports: [CommonModule, ScrollLockDirective],
  templateUrl: './payment-receipt-dialog.component.html',
  styleUrl: './payment-receipt-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentReceiptDialogComponent {
  readonly renter = input.required<RenterResponse>();
  readonly payment = input.required<RenterPaymentResponse>();
  readonly closed = output<void>();

  protected readonly copySuccess = signal(false);
  protected readonly generatedDate = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  protected readonly totalCharges = computed(() => {
    const p = this.payment();
    let base = p.houseRent + (p.parkingRent || 0);

    if (p.extras) {
      base += p.extras.reduce((sum, e) => sum + (e.fieldAmount || 0), 0);
    }

    // Multiply the base items by the number of months
    let total = base;
    if (p.billPeriodType === 'BY_MONTH' && p.numberOfMonths && p.numberOfMonths > 1) {
      total = base * p.numberOfMonths;
    }

    // Electricity is added once, not multiplied
    if (p.electricityBillIncluded) {
      total += p.elecTotalBill || 0;
    }

    return total;
  });
  protected printReceipt(): void {
    window.print();
  }

  protected async shareReceipt(): Promise<void> {
    const p = this.payment();
    const r = this.renter();

    const text = `
*Payment Receipt - ${r.propertyName}*
----------------------------
Renter: ${r.name} (Room ${r.roomNumber})
Date: ${this.generatedDate}
----------------------------
Base Rent: ₹${p.houseRent}
${p.parkingRent ? `Parking: ₹${p.parkingRent}\n` : ''}${p.electricityBillIncluded ? `Electricity: ₹${p.elecTotalBill}\n` : ''}${p.extras?.map((e) => `${e.fieldName}: ₹${e.fieldAmount}`).join('\n') || ''}
----------------------------
*Net Demand:* ₹${p.netDemand}
*Amount Paid:* ₹${p.amountPaid}
*Balance:* ${p.currentDueOrAdvance === 0 ? 'Settled' : p.currentDueOrAdvance < 0 ? 'Due: ₹' + p.currentDueOrAdvance * -1 : 'Advance: ₹' + p.currentDueOrAdvance}
----------------------------
Generated via Manage-Your-Money
    `.trim();

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Payment Receipt - ${r.name}`,
          text: text,
        });
      } catch (err) {
        console.log('Share canceled', err);
      }
    } else {
      // Fallback for desktop browsers without Web Share API
      await navigator.clipboard.writeText(text);
      this.copySuccess.set(true);
      setTimeout(() => this.copySuccess.set(false), 2000);
    }
  }

  protected formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  }
}
