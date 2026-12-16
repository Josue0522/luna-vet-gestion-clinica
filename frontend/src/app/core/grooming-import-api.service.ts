import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';

export interface GroomingImportRow {
  date: string;
  turn: number | null;
  petName: string;
  species: string | null;
  breed: string | null;
  ownerName: string;
  phone: string;
  email: string | null;
  appointmentTime: string | null;
  bath: boolean;
  grooming: boolean;
  serviceName: string | null;
  price: number | null;
  observations: string | null;
}

export interface GroomingImportSummary {
  rowsReceived: number;
  ownersCreated: number;
  petsCreated: number;
  appointmentsCreated: number;
  duplicatesSkipped: number;
}

export interface GroomingAiExtractionRow {
  date: string;
  turn: string;
  petName: string;
  breed: string;
  ownerName: string;
  phone: string;
  appointmentTime: string;
  bath: string;
  grooming: string;
  price: string;
  observations: string;
  reviewFlags: string[];
}

export interface GroomingAiExtractionResponse {
  rows: GroomingAiExtractionRow[];
}

@Injectable({ providedIn: 'root' })
export class GroomingImportApiService {
  private readonly http = inject(HttpClient);

  importRows(rows: GroomingImportRow[]): Observable<GroomingImportSummary> {
    return this.http.post<GroomingImportSummary>(`${API_BASE_URL}/imports/grooming`, { rows });
  }

  extractRows(files: File[]): Observable<GroomingAiExtractionResponse> {
    const body = new FormData();
    for (const file of files) body.append('files', file, file.name);
    return this.http.post<GroomingAiExtractionResponse>(`${API_BASE_URL}/imports/grooming/extract`, body);
  }
}
