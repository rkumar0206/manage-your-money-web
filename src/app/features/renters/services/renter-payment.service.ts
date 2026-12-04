import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface PaymentExtra {
  fieldName: string;
  fieldAmount: number;
}

export interface RenterPaymentRequest {
  renterId: number;
  amountPaid: number;
  billPeriodType: 'BY_MONTH' | 'BY_DATE';

  houseRent: number;
  parkingRent: number;
  note: string;
  extras: PaymentExtra[];

  electricityBillIncluded: boolean;
  elecPreviousReading?: number;
  elecCurrentReading?: number;
  elecRate?: number;

  // Month
  fromMonth?: number;
  fromYear?: number;
  toMonth?: number;
  toYear?: number;
  numberOfMonths?: number;

  // Date
  fromDate?: string;
  toDate?: string;
  numberOfDays?: number;
}

export interface RenterPaymentResponse {
  id: number;
  renterId: number;
  renterName: string;
  roomNumber: string;

  amountPaid: number;
  netDemand: number;
  houseRent: number;
  parkingRent: number;
  previousDueOrAdvance: number;
  currentDueOrAdvance: number; // <-- Only current due is here

  currencySymbol: string;
  note: string;
  extras: PaymentExtra[];

  electricityBillIncluded: boolean;
  elecPreviousReading?: number;
  elecCurrentReading?: number;
  elecDiffReading?: number;
  elecRate?: number;
  elecTotalBill?: number;

  billPeriodType: 'BY_MONTH' | 'BY_DATE';

  fromMonth?: number;
  fromYear?: number;
  toMonth?: number;
  toYear?: number;
  numberOfMonths?: number;

  fromDate?: string; // Spring sends Instant as ISO String
  toDate?: string;
  numberOfDays?: number;

  created: string;
  modified: string;
}

export interface RenterPaymentPrefillResponse {
  previousDueOrAdvance: number;
  houseRent: number;
  parkingRent: number;
  extras: PaymentExtra[];
  electricityBillIncluded: boolean;
  elecPreviousReading: number;
  elecRate: number;

  nextFromMonth: number;
  nextFromYear: number;
  nextToMonth: number;
  nextToYear: number;
  nextFromDate: string;
  nextToDate: string;
}

@Injectable({ providedIn: 'root' })
export class RenterPaymentService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/renter-payments';

  getPaymentsForRenter(renterId: number): Observable<RenterPaymentResponse[]> {
    return this.http.get<RenterPaymentResponse[]>(`${this.baseUrl}/renter/${renterId}`);
  }

  getPaymentById(paymentId: number): Observable<RenterPaymentResponse> {
    return this.http.get<RenterPaymentResponse>(`${this.baseUrl}/${paymentId}`);
  }

  getPrefillData(renterId: number): Observable<RenterPaymentPrefillResponse> {
    return this.http.get<RenterPaymentPrefillResponse>(`${this.baseUrl}/prefill/${renterId}`);
  }

  // Generate a bill preview without saving
  generateBill(request: RenterPaymentRequest): Observable<RenterPaymentResponse> {
    return this.http.post<RenterPaymentResponse>(`${this.baseUrl}/bill`, request);
  }

  createPayment(request: RenterPaymentRequest): Observable<RenterPaymentResponse> {
    return this.http.post<RenterPaymentResponse>(this.baseUrl, request);
  }

  updatePayment(id: number, request: RenterPaymentRequest): Observable<RenterPaymentResponse> {
    return this.http.put<RenterPaymentResponse>(`${this.baseUrl}/${id}`, request);
  }

  deletePayment(paymentId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${paymentId}`);
  }
}
