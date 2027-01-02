import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  CategoryBreakdownResponseDTO,
  CategoryMonthlyStatsResponseDTO,
  CategoryStatsResponseDTO,
  DailyStatsResponseDTO,
  DateRangePreset,
  DayOfWeekStatsResponseDTO,
  ExpenseSummaryResponseDTO,
  PaymentMethodDistributionResponseDTO,
  TopVendorsResponseDTO,
} from '../models/expense.model';

@Injectable({ providedIn: 'root' })
export class ExpenseStatsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/expenses/stats';

  // ---------------------------------------------------------------------------
  // Category detail page
  // ---------------------------------------------------------------------------

  getCategoryTotalForDateRange(
    categoryId: number,
    dateRangePreset: DateRangePreset,
    paymentMethods?: string[],
  ): Observable<CategoryStatsResponseDTO> {
    let params = new HttpParams()
      .set('categoryId', categoryId)
      .set('dateRangePreset', dateRangePreset);

    if (paymentMethods?.length) {
      for (const pm of paymentMethods) params = params.append('paymentMethods', pm);
    }

    return this.http.get<CategoryStatsResponseDTO>(`${this.baseUrl}/category-total`, { params });
  }

  getMonthlyTotalsForYear(
    year: number,
    categoryId?: number,
    paymentMethods?: string[],
  ): Observable<CategoryMonthlyStatsResponseDTO> {
    let params = new HttpParams().set('year', year);

    if (categoryId != null) params = params.set('categoryId', categoryId);
    if (paymentMethods?.length) {
      for (const pm of paymentMethods) params = params.append('paymentMethods', pm);
    }

    return this.http.get<CategoryMonthlyStatsResponseDTO>(`${this.baseUrl}/monthly`, { params });
  }

  // ---------------------------------------------------------------------------
  // Dashboard widgets
  // ---------------------------------------------------------------------------

  getCategoryBreakdown(
    dateRangePreset: DateRangePreset = 'ALL_TIME',
    topN?: number,
    paymentMethods?: string[] | null,
  ): Observable<CategoryBreakdownResponseDTO> {
    let params = new HttpParams().set('dateRangePreset', dateRangePreset);
    if (topN != null && topN > 0) params = params.set('topN', topN);
    params = this.appendPaymentMethods(params, paymentMethods);
    return this.http.get<CategoryBreakdownResponseDTO>(`${this.baseUrl}/category-breakdown`, {
      params,
    });
  }

  getPaymentMethodDistribution(
    dateRangePreset: DateRangePreset = 'ALL_TIME',
    paymentMethods?: string[] | null,
  ): Observable<PaymentMethodDistributionResponseDTO> {
    let params = new HttpParams().set('dateRangePreset', dateRangePreset);
    params = this.appendPaymentMethods(params, paymentMethods);
    return this.http.get<PaymentMethodDistributionResponseDTO>(`${this.baseUrl}/payment-methods`, {
      params,
    });
  }

  getDayOfWeekStats(
    dateRangePreset: DateRangePreset = 'ALL_TIME',
    paymentMethods?: string[] | null,
  ): Observable<DayOfWeekStatsResponseDTO> {
    let params = new HttpParams().set('dateRangePreset', dateRangePreset);
    params = this.appendPaymentMethods(params, paymentMethods);
    return this.http.get<DayOfWeekStatsResponseDTO>(`${this.baseUrl}/day-of-week`, { params });
  }

  getTopVendors(
    dateRangePreset: DateRangePreset = 'ALL_TIME',
    limit = 5,
    paymentMethods?: string[] | null,
    categoryId?: number | null,
  ): Observable<TopVendorsResponseDTO> {
    let params = new HttpParams().set('dateRangePreset', dateRangePreset).set('limit', limit);
    params = this.appendPaymentMethods(params, paymentMethods);
    if (categoryId != null) params = params.set('categoryId', categoryId);
    return this.http.get<TopVendorsResponseDTO>(`${this.baseUrl}/top-vendors`, { params });
  }

  // ---------------------------------------------------------------------------
  // KPI summary
  // ---------------------------------------------------------------------------

  getSummary(
    dateRangePreset: DateRangePreset = 'ALL_TIME',
    paymentMethods?: string[] | null,
  ): Observable<ExpenseSummaryResponseDTO> {
    let params = new HttpParams().set('dateRangePreset', dateRangePreset);
    params = this.appendPaymentMethods(params, paymentMethods);
    return this.http.get<ExpenseSummaryResponseDTO>(`${this.baseUrl}/summary`, { params });
  }

  // ---------------------------------------------------------------------------
  // Daily heatmap
  // ---------------------------------------------------------------------------

  getDailyStats(year: number, paymentMethods?: string[] | null): Observable<DailyStatsResponseDTO> {
    let params = new HttpParams().set('year', year);
    params = this.appendPaymentMethods(params, paymentMethods);
    return this.http.get<DailyStatsResponseDTO>(`${this.baseUrl}/daily`, { params });
  }

  private appendPaymentMethods(params: HttpParams, paymentMethods?: string[] | null): HttpParams {
    if (!paymentMethods?.length) return params;
    for (const pm of paymentMethods) params = params.append('paymentMethods', pm);
    return params;
  }
}
