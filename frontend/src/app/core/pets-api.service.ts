import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { Pet } from './models';

interface PetDto {
  id: number;
  name: string;
  species: string | null;
  breed: string;
  birthDate: string | null;
  ownerId: number;
  ownerName: string;
  ownerPhone: string;
  createdAt: string;
}

export interface PetInput {
  name: string;
  species: string | null;
  breed: string;
  birthDate: string | null;
  ownerId: number;
}

export interface PatientImportRow {
  ownerName: string;
  phone: string;
  email: string | null;
  petName: string;
  species: string | null;
  breed: string;
}

export interface PatientImportSummary {
  rowsReceived: number;
  ownersCreated: number;
  petsCreated: number;
  duplicatesSkipped: number;
}

@Injectable({ providedIn: 'root' })
export class PetsApiService {
  private readonly http = inject(HttpClient);
  readonly pets = signal<Pet[]>([]);

  load(): Observable<Pet[]> {
    this.pets.set([]);
    return this.http.get<PetDto[]>(`${API_BASE_URL}/pets`).pipe(
      map(pets => pets.map(toPet)),
      tap(pets => this.pets.set(pets))
    );
  }

  create(input: PetInput): Observable<Pet> {
    return this.http.post<PetDto>(`${API_BASE_URL}/pets`, input).pipe(
      map(toPet),
      tap(pet => this.pets.update(pets => [pet, ...pets]))
    );
  }

  importPatients(rows: PatientImportRow[]): Observable<PatientImportSummary> {
    return this.http.post<PatientImportSummary>(`${API_BASE_URL}/imports/patients`, { rows });
  }
}

function toPet(dto: PetDto): Pet {
  const palette = ['mint', 'sand', 'blue', 'rose'];
  return {
    id: dto.id,
    name: dto.name,
    species: dto.species ?? 'No especificada',
    breed: dto.breed,
    age: dto.birthDate ? formatAge(dto.birthDate) : 'No registrada',
    owner: dto.ownerName,
    initials: dto.name.trim().slice(0, 2).toUpperCase(),
    color: palette[dto.id % palette.length]
  };
}

function formatAge(dateValue: string): string {
  const [year, month, day] = dateValue.split('-').map(Number);
  const birthDate = new Date(year, month - 1, day);
  const today = new Date();
  let years = today.getFullYear() - birthDate.getFullYear();
  let months = today.getMonth() - birthDate.getMonth();
  if (today.getDate() < birthDate.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years > 0) return `${years} ${years === 1 ? 'año' : 'años'}`;
  return `${Math.max(1, months)} ${months === 1 ? 'mes' : 'meses'}`;
}
