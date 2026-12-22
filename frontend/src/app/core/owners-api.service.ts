import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { LatestClinicRequest, whileCurrent } from './latest-clinic-request';
import { LocalClinicsService } from './local-clinics.service';
import { Owner } from './models';

interface OwnerDto {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  petCount: number;
  createdAt: string;
}

export interface OwnerInput {
  fullName: string;
  phone: string;
  email: string | null;
}

@Injectable({ providedIn: 'root' })
export class OwnersApiService {
  private readonly http = inject(HttpClient);
  private readonly clinics = inject(LocalClinicsService);
  private readonly latestLoad = new LatestClinicRequest(() => this.clinics.clinicRevision);
  readonly owners = signal<Owner[]>([]);

  load(): Observable<Owner[]> {
    const isCurrent = this.latestLoad.begin();
    this.owners.set([]);
    return this.http.get<OwnerDto[]>(`${API_BASE_URL}/owners`).pipe(
      whileCurrent(isCurrent),
      map(owners => owners.map(toOwner)),
      tap(owners => this.owners.set(owners))
    );
  }

  create(input: OwnerInput): Observable<Owner> {
    return this.http.post<OwnerDto>(`${API_BASE_URL}/owners`, input).pipe(
      map(toOwner),
      tap(owner => this.owners.update(owners => [owner, ...owners]))
    );
  }
}

function toOwner(dto: OwnerDto): Owner {
  return {
    id: dto.id,
    name: dto.fullName,
    email: dto.email ?? '',
    phone: dto.phone,
    pets: dto.petCount,
    since: new Intl.DateTimeFormat('es-EC', { month: 'short', year: 'numeric' }).format(new Date(dto.createdAt))
  };
}
