import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Property, PropertyRequest } from '../models/renters.model';
import { DateRangePreset } from '../../expense/models/expense.model';

@Injectable({ providedIn: 'root' })
export class PropertyService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/properties';

  getProperties(dateRange: DateRangePreset = 'ALL_TIME'): Observable<Property[]> {
    const params = new HttpParams().set('dateRange', dateRange);
    return this.http.get<Property[]>(this.baseUrl, { params });
  }

  getPropertyById(id: number, dateRange: DateRangePreset = 'ALL_TIME'): Observable<Property> {
    const params = new HttpParams().set('dateRange', dateRange);
    return this.http.get<Property>(`${this.baseUrl}/${id}`, { params });
  }

  createProperty(request: PropertyRequest): Observable<Property> {
    return this.http.post<Property>(this.baseUrl, request);
  }

  updateProperty(id: number, request: PropertyRequest): Observable<Property> {
    return this.http.put<Property>(`${this.baseUrl}/${id}`, request);
  }

  deleteProperty(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
