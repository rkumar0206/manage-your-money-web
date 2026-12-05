import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PaymentReceiptDialogComponent } from './payment-receipt-dialog.component';

describe('PaymentReceiptDialog', () => {
  let component: PaymentReceiptDialogComponent;
  let fixture: ComponentFixture<PaymentReceiptDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaymentReceiptDialogComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PaymentReceiptDialogComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
