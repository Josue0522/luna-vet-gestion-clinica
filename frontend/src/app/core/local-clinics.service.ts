import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, finalize, map, tap } from 'rxjs';
import { API_BASE_URL } from './api-config';

export interface DemoClinic {
  id: number;
  name: string;
  timezone: string;
  role: 'CLINIC_ADMIN' | 'VETERINARIAN' | 'RECEPTIONIST';
}

interface LocalClinicWorkspaceResponse {
  clinics: DemoClinic[];
  activeClinicId: number;
}

@Injectable({ providedIn: 'root' })
export class LocalClinicsService {
  private readonly http = inject(HttpClient);
  readonly clinics = signal<DemoClinic[]>([]);
  readonly activeClinicId = signal<number | null>(null);
  readonly activeClinic = computed(() =>
    this.clinics().find(clinic => clinic.id === this.activeClinicId()) ?? null
  );
  readonly loading = signal(false);

  load(): Observable<DemoClinic[]> {
    this.loading.set(true);
    return this.http.get<LocalClinicWorkspaceResponse>(`${API_BASE_URL}/local/clinics`).pipe(
      tap(workspace => this.apply(workspace)),
      map(workspace => workspace.clinics),
      finalize(() => this.loading.set(false))
    );
  }

  create(name: string): Observable<DemoClinic[]> {
    return this.http.post<LocalClinicWorkspaceResponse>(`${API_BASE_URL}/local/clinics`, {
      name: name.trim(),
      timezone: 'America/Guayaquil'
    }).pipe(tap(workspace => this.apply(workspace)), map(workspace => workspace.clinics));
  }

  select(clinicId: number): Observable<DemoClinic[]> {
    return this.http.put<LocalClinicWorkspaceResponse>(`${API_BASE_URL}/local/clinics/active`, { clinicId })
      .pipe(tap(workspace => this.apply(workspace)), map(workspace => workspace.clinics));
  }

  private apply(workspace: LocalClinicWorkspaceResponse): void {
    this.clinics.set(workspace.clinics);
    this.activeClinicId.set(workspace.activeClinicId);
    this.loading.set(false);
  }
}
