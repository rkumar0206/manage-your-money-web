import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  BillStatus,
  OccurrenceAdjustRequest,
  OccurrenceResponse,
  OccurrenceStatus,
  PayOccurrenceRequest,
  RecurringBillCreateRequest,
  RecurringBillResponse,
  RecurringBillSummaryResponse,
  RecurringBillUpdateRequest,
  SkipOccurrenceRequest,
  SpringPage,
  UpcomingOccurrencesResponse,
} from '../models/recurring-bill.model';

const PAGE_SIZE = 50;
const DEFAULT_SORT = 'created,desc';

export interface BillListParams {
  status?: BillStatus | null;
  includeArchived?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}

export interface OccurrenceSearchParams {
  billId?: number | null;
  status?: OccurrenceStatus | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  size?: number;
  sort?: string;
}

@Injectable({ providedIn: 'root' })
export class RecurringBillService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/recurring-bills';

  // ---------------------------------------------------------------------------
  // Bills
  // ---------------------------------------------------------------------------

  list(params: BillListParams = {}): Observable<SpringPage<RecurringBillResponse>> {
    let httpParams = new HttpParams()
      .set('page', params.page ?? 0)
      .set('size', params.size ?? PAGE_SIZE)
      .set('sort', params.sort ?? DEFAULT_SORT);

    if (params.status) httpParams = httpParams.set('status', params.status);
    if (params.includeArchived != null) {
      httpParams = httpParams.set('includeArchived', params.includeArchived);
    }

    return this.http.get<SpringPage<RecurringBillResponse>>(this.baseUrl, {
      params: httpParams,
    });
  }

  getById(id: number): Observable<RecurringBillResponse> {
    return this.http.get<RecurringBillResponse>(`${this.baseUrl}/${id}`);
  }

  create(payload: RecurringBillCreateRequest): Observable<RecurringBillResponse> {
    return this.http.post<RecurringBillResponse>(this.baseUrl, payload);
  }

  update(id: number, payload: RecurringBillUpdateRequest): Observable<RecurringBillResponse> {
    return this.http.put<RecurringBillResponse>(`${this.baseUrl}/${id}`, payload);
  }

  /** Soft-archives the bill (backend DELETE = archive). */
  archive(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  pause(id: number): Observable<RecurringBillResponse> {
    return this.http.post<RecurringBillResponse>(`${this.baseUrl}/${id}/pause`, null);
  }

  resume(id: number): Observable<RecurringBillResponse> {
    return this.http.post<RecurringBillResponse>(`${this.baseUrl}/${id}/resume`, null);
  }

  summary(): Observable<RecurringBillSummaryResponse> {
    return this.http.get<RecurringBillSummaryResponse>(`${this.baseUrl}/summary`);
  }

  upcoming(days = 7): Observable<UpcomingOccurrencesResponse> {
    const params = new HttpParams().set('days', days);
    return this.http.get<UpcomingOccurrencesResponse>(`${this.baseUrl}/upcoming`, {
      params,
    });
  }

  // ---------------------------------------------------------------------------
  // Occurrences
  // ---------------------------------------------------------------------------

  searchOccurrences(
    params: OccurrenceSearchParams = {},
  ): Observable<SpringPage<OccurrenceResponse>> {
    let httpParams = new HttpParams()
      .set('page', params.page ?? 0)
      .set('size', params.size ?? PAGE_SIZE)
      .set('sort', params.sort ?? 'dueDate,asc');

    if (params.billId != null) httpParams = httpParams.set('billId', params.billId);
    if (params.status) httpParams = httpParams.set('status', params.status);
    if (params.from) httpParams = httpParams.set('from', params.from);
    if (params.to) httpParams = httpParams.set('to', params.to);

    return this.http.get<SpringPage<OccurrenceResponse>>(`${this.baseUrl}/occurrences`, {
      params: httpParams,
    });
  }

  getOccurrence(id: number): Observable<OccurrenceResponse> {
    return this.http.get<OccurrenceResponse>(`${this.baseUrl}/occurrences/${id}`);
  }

  payOccurrence(id: number, payload?: PayOccurrenceRequest | null): Observable<OccurrenceResponse> {
    return this.http.post<OccurrenceResponse>(
      `${this.baseUrl}/occurrences/${id}/pay`,
      payload ?? {},
    );
  }

  skipOccurrence(
    id: number,
    payload?: SkipOccurrenceRequest | null,
  ): Observable<OccurrenceResponse> {
    return this.http.post<OccurrenceResponse>(
      `${this.baseUrl}/occurrences/${id}/skip`,
      payload ?? {},
    );
  }

  reopenOccurrence(id: number): Observable<OccurrenceResponse> {
    return this.http.post<OccurrenceResponse>(`${this.baseUrl}/occurrences/${id}/reopen`, null);
  }

  adjustOccurrence(id: number, payload: OccurrenceAdjustRequest): Observable<OccurrenceResponse> {
    return this.http.patch<OccurrenceResponse>(`${this.baseUrl}/occurrences/${id}`, payload);
  }
}
