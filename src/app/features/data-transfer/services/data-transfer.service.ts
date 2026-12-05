import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class DataTransferService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  // --- Expense Data ---
  requestExpenseExport(email: string): Observable<void> {
    const params = new HttpParams().set('email', email);
    return this.http.post<void>(`${this.baseUrl}/expense/export`, null, { params });
  }

  importExpenseData(file: File): Observable<void> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<void>(`${this.baseUrl}/expense/import`, formData);
  }

  // --- Renter Data ---
  requestRenterExport(recipientEmail: string): Observable<void> {
    const params = new HttpParams().set('recipientEmail', recipientEmail);
    return this.http.post<void>(`${this.baseUrl}/renter/export`, null, { params });
  }

  importRenterData(fromFirestore: boolean, file?: File): Observable<{ message: string }> {
    let params = new HttpParams().set('fromFirestore', fromFirestore);
    const formData = new FormData();

    if (file) {
      formData.append('file', file);
    }

    return this.http.post<{ message: string }>(`${this.baseUrl}/renter/import`, formData, {
      params,
    });
  }
}
