import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { whileCurrent } from './latest-clinic-request';
import { LocalClinicsService } from './local-clinics.service';

export interface BusinessHoursPeriod {
  id: number;
  dayOfWeek: number;
  opensAt: string;
  closesAt: string;
}

export interface BusinessHoursPeriodInput {
  dayOfWeek: number;
  opensAt: string;
  closesAt: string;
}

export interface ClinicServiceSetting {
  id: number;
  name: string;
  durationMinutes: number;
  active: boolean;
}

export interface ClinicServiceSettingInput {
  name: string;
  durationMinutes: number;
}

export interface SchedulingConfiguration {
  configured: boolean;
  slotStepMinutes: number;
  defaultDurationMinutes: number;
  businessHours: BusinessHoursPeriod[];
  services: ClinicServiceSetting[];
}

export interface SchedulingConfigurationInput {
  slotStepMinutes: number;
  defaultDurationMinutes: number;
  businessHours: BusinessHoursPeriodInput[];
  services: ClinicServiceSettingInput[];
}

export interface AvailabilityResponse {
  date: string;
  serviceName: string;
  durationMinutes: number;
  availableTimes: string[];
}

@Injectable({ providedIn: 'root' })
export class SchedulingApiService {
  private readonly http = inject(HttpClient);
  private readonly clinics = inject(LocalClinicsService);

  getConfiguration(): Observable<SchedulingConfiguration> {
    const revision = this.clinics.clinicRevision;
    return this.http.get<SchedulingConfiguration>(`${API_BASE_URL}/local/scheduling`).pipe(
      whileCurrent(() => revision === this.clinics.clinicRevision)
    );
  }

  saveConfiguration(input: SchedulingConfigurationInput): Observable<SchedulingConfiguration> {
    return this.http.put<SchedulingConfiguration>(`${API_BASE_URL}/local/scheduling`, input);
  }

  getAvailability(date: string, serviceName: string, excludingAppointmentId?: number): Observable<AvailabilityResponse> {
    const params: Record<string, string> = { date, serviceName };
    if (excludingAppointmentId !== undefined) params['excludingAppointmentId'] = String(excludingAppointmentId);
    return this.http.get<AvailabilityResponse>(`${API_BASE_URL}/availability`, {
      params,
    });
  }
}
