import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  ActiveRemindersResponse,
  ReminderCountResponse,
  ReminderCreateRequest,
  ReminderResponse,
  ReminderSnoozeRequest,
} from '../models/reminder.model';

@Injectable({ providedIn: 'root' })
export class ReminderService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/reminders';

  getActive(): Observable<ActiveRemindersResponse> {
    return this.http.get<ActiveRemindersResponse>(`${this.baseUrl}/active`);
  }

  getActiveCount(): Observable<ReminderCountResponse> {
    return this.http.get<ReminderCountResponse>(`${this.baseUrl}/active/count`);
  }

  dismiss(id: number): Observable<ReminderResponse> {
    return this.http.post<ReminderResponse>(`${this.baseUrl}/${id}/dismiss`, null);
  }

  snooze(id: number, payload: ReminderSnoozeRequest): Observable<ReminderResponse> {
    return this.http.post<ReminderResponse>(`${this.baseUrl}/${id}/snooze`, payload);
  }

  getScheduled(): Observable<ActiveRemindersResponse> {
    return this.http.get<ActiveRemindersResponse>(`${this.baseUrl}/scheduled`);
  }

  createCustom(payload: ReminderCreateRequest): Observable<ReminderResponse> {
    return this.http.post<ReminderResponse>(this.baseUrl, payload);
  }

  deleteCustom(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
