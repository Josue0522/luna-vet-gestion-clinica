import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, switchMap, tap, throwError } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { ClinicRole } from './clinic-role';
import { LocalClinicsService } from './local-clinics.service';

export interface AuthClinic {
  id: number;
  name: string;
  timezone: string;
  role: ClinicRole;
}

export interface AuthSession {
  userId: number;
  fullName: string;
  email: string;
  clinics: AuthClinic[];
  activeClinicId: number | null;
}

export interface ClinicRegistrationInput {
  clinicName: string;
  administratorName: string;
  email: string;
  password: string;
}

interface CsrfResponse {
  token: string;
}

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly clinics = inject(LocalClinicsService);
  readonly user = signal<AuthSession | null>(null);

  me(): Observable<AuthSession> {
    return this.http.get<AuthSession>(`${API_BASE_URL}/auth/me`).pipe(
      tap(user => this.user.set(user)),
      catchError(error => {
        this.user.set(null);
        return throwError(() => error);
      })
    );
  }

  login(email: string, password: string): Observable<AuthSession> {
    return this.refreshCsrf().pipe(
      switchMap(() => this.http.post<AuthSession>(`${API_BASE_URL}/auth/login`, {
        email: email.trim().toLowerCase(),
        password
      })),
      tap(user => {
        this.clinics.reset();
        this.user.set(user);
      }),
      switchMap(user => this.refreshCsrf().pipe(map(() => user)))
    );
  }

  registerClinic(input: ClinicRegistrationInput): Observable<AuthSession> {
    return this.refreshCsrf().pipe(
      switchMap(() => this.http.post(`${API_BASE_URL}/auth/register-clinic`, {
        ...input,
        clinicName: input.clinicName.trim(),
        administratorName: input.administratorName.trim(),
        email: input.email.trim().toLowerCase()
      })),
      switchMap(() => this.login(input.email, input.password))
    );
  }

  logout(): Observable<void> {
    return this.refreshCsrf().pipe(
      switchMap(() => this.http.post<void>(`${API_BASE_URL}/auth/logout`, {})),
      tap(() => {
        this.clinics.reset();
        this.user.set(null);
      })
    );
  }

  refreshCsrf(): Observable<void> {
    return this.http.get<CsrfResponse>(`${API_BASE_URL}/auth/csrf`).pipe(map(() => undefined));
  }
}
