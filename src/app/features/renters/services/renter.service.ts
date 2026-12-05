import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { RenterRequest, RenterResponse } from '../models/renters.model';

@Injectable({ providedIn: 'root' })
export class RenterService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/renters';

  getRentersByProperty(propertyId: number): Observable<RenterResponse[]> {
    const params = new HttpParams().set('propertyId', propertyId);
    return this.http.get<RenterResponse[]>(this.baseUrl, { params });
  }

  getRenterById(id: number): Observable<RenterResponse> {
    return this.http.get<RenterResponse>(`${this.baseUrl}/${id}`);
  }

  createRenter(request: RenterRequest): Observable<RenterResponse> {
    return this.http.post<RenterResponse>(this.baseUrl, request);
  }

  updateRenter(id: number, request: RenterRequest): Observable<RenterResponse> {
    return this.http.put<RenterResponse>(`${this.baseUrl}/${id}`, request);
  }

  updateRenterStatus(id: number): Observable<{ message: string }> {
    return this.http.patch<{ message: string }>(`${this.baseUrl}/${id}/status`, {});
  }

  deleteRenter(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
