import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, map, tap, throwError } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { LatestClinicRequest, whileCurrent } from './latest-clinic-request';
import { LocalClinicsService } from './local-clinics.service';
import { Appointment, AppointmentStatus } from './models';

interface AppointmentDto {
  id: number;
  petId: number;
  appointmentDate: string;
  appointmentTime: string | null;
  sourceTurn: number | null;
  petName: string;
  species: string | null;
  breed: string;
  ownerName: string;
  ownerPhone: string;
  serviceName: string;
  status: AppointmentStatus;
  price: number | null;
  observations: string | null;
}

export interface AppointmentInput {
  petId: number;
  appointmentDate: string;
  appointmentTime: string;
  serviceName: string;
  status: AppointmentStatus;
  price: number | null;
  observations: string | null;
}

@Injectable({ providedIn: 'root' })
export class AppointmentsApiService {
  private readonly http = inject(HttpClient);
  private readonly clinics = inject(LocalClinicsService);
  private readonly latestLoad = new LatestClinicRequest(() => this.clinics.clinicRevision);
  readonly appointments = signal<Appointment[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');

  listByDateRange(from: string, to: string): Observable<Appointment[]> {
    const ranges = splitDateRange(from, to);
    return forkJoin(ranges.map(range => {
      const params = new HttpParams().set('from', range.from).set('to', range.to);
      return this.http.get<AppointmentDto[]>(`${API_BASE_URL}/appointments`, { params }).pipe(
        map(items => items.map(toAppointment))
      );
    })).pipe(map(groups => sortAppointments(groups.flat())));
  }

  load(from: string, to: string): Observable<Appointment[]> {
    const isCurrent = this.latestLoad.begin();
    this.loading.set(true);
    this.loadError.set('');
    this.appointments.set([]);

    return this.listByDateRange(from, to).pipe(
      whileCurrent(isCurrent),
      tap(items => this.appointments.set(items)),
      catchError(error => {
        this.appointments.set([]);
        this.loadError.set('No se pudieron cargar las citas de esta clínica.');
        return throwError(() => error);
      }),
      finalize(() => { if (isCurrent()) this.loading.set(false); })
    );
  }

  create(input: AppointmentInput): Observable<Appointment> {
    return this.http.post<AppointmentDto>(`${API_BASE_URL}/appointments`, input).pipe(
      map(toAppointment),
      tap(appointment => this.appointments.update(items => sortAppointments([...items, appointment])))
    );
  }

  book(input: AppointmentInput): Observable<Appointment> {
    return this.http.post<AppointmentDto>(`${API_BASE_URL}/appointments/book`, input).pipe(
      map(toAppointment),
      tap(appointment => this.appointments.update(items => sortAppointments([...items, appointment])))
    );
  }

  reschedule(id: number, appointmentDate: string, appointmentTime: string): Observable<Appointment> {
    return this.http.patch<AppointmentDto>(`${API_BASE_URL}/appointments/${id}/schedule`, {
      appointmentDate,
      appointmentTime,
    }).pipe(
      map(toAppointment),
      tap(updated => this.appointments.update(items => sortAppointments(
        items.map(item => item.id === updated.id ? updated : item)
      )))
    );
  }

  updateStatus(id: number, status: AppointmentStatus): Observable<Appointment> {
    return this.http.patch<AppointmentDto>(`${API_BASE_URL}/appointments/${id}/status`, { status }).pipe(
      map(toAppointment),
      tap(updated => this.appointments.update(items => sortAppointments(
        items.map(item => item.id === updated.id ? updated : item)
      )))
    );
  }
}

function toAppointment(dto: AppointmentDto): Appointment {
  const palette = ['mint', 'sand', 'blue', 'rose'];
  return {
    id: dto.id,
    petId: dto.petId,
    date: dto.appointmentDate,
    time: dto.appointmentTime?.slice(0, 5) ?? null,
    sourceTurn: dto.sourceTurn ?? null,
    pet: dto.petName,
    species: dto.species ?? 'No especificada',
    breed: dto.breed,
    owner: dto.ownerName,
    ownerPhone: dto.ownerPhone,
    service: dto.serviceName,
    status: dto.status,
    price: dto.price,
    observations: dto.observations,
    color: palette[dto.id % palette.length]
  };
}

function sortAppointments(items: Appointment[]): Appointment[] {
  return items.sort((left, right) => left.date.localeCompare(right.date)
    || (left.time ?? '').localeCompare(right.time ?? '')
    || left.id - right.id);
}

function splitDateRange(from: string, to: string): { from: string; to: string }[] {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || to < from) return [{ from, to }];

  const ranges: { from: string; to: string }[] = [];
  let cursor = start;
  while (cursor <= end) {
    const chunkEnd = new Date(cursor);
    chunkEnd.setUTCDate(chunkEnd.getUTCDate() + 92);
    const lastDate = chunkEnd < end ? chunkEnd : end;
    ranges.push({ from: cursor.toISOString().slice(0, 10), to: lastDate.toISOString().slice(0, 10) });
    cursor = new Date(lastDate);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return ranges;
}
