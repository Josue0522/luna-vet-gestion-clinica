import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import {
  LucideArrowRight as ArrowRight,
  LucideCalendarDays as CalendarDays,
  LucideCalendarPlus as CalendarPlus,
  LucideChartNoAxesColumnIncreasing as ChartNoAxesColumnIncreasing,
  LucidePawPrint as PawPrint,
  LucideUserRound as UserRound,
  LucideUserRoundPlus as UserRoundPlus,
} from '@lucide/angular';
import { AppointmentsApiService } from '../../core/appointments-api.service';
import { AuthApiService } from '../../core/auth-api.service';
import { LocalClinicsService } from '../../core/local-clinics.service';
import { LatestClinicRequest, whileCurrent } from '../../core/latest-clinic-request';
import { Appointment, Pet } from '../../core/models';
import { PetsApiService } from '../../core/pets-api.service';

interface WeekDaySummary {
  label: string;
  count: number;
  height: number;
}

@Component({
  selector: 'lv-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ArrowRight,
    CalendarDays,
    CalendarPlus,
    ChartNoAxesColumnIncreasing,
    PawPrint,
    UserRound,
    UserRoundPlus,
  ],
  template: `
    <div class="dashboard">
      <section class="dashboard-overview" aria-label="Resumen del día">
        <div class="dashboard-intro">
          <p class="dashboard-eyebrow">
            {{referenceDateLabel()}}
            <span class="dashboard-demo-label">· Datos locales de demostración</span>
          </p>
          <div class="dashboard-greeting-row">
            <div class="dashboard-welcome">
              <h1>{{greeting()}}, {{firstName()}}</h1>
            </div>
            <a
              *ngIf="clinics.canManageAgenda()"
              class="button button-primary dashboard-new-appointment"
              [routerLink]="['/agenda']"
              [queryParams]="{nueva: '1'}"
            >
              <svg lucideCalendarPlus [size]="17"></svg><span>Nueva cita</span>
            </a>
          </div>

          <div class="dashboard-indicator-row">
            <section class="dashboard-metrics" aria-label="Indicadores del día">
              <div class="dashboard-metric">
                <strong>{{appointmentsUnavailable() ? '—' : dayAppointments().length}}</strong><span>Citas del día</span>
              </div>
              <div class="dashboard-metric">
                <strong>{{appointmentsUnavailable() ? '—' : inConsultationCount()}}</strong><span>En consulta</span>
              </div>
              <div class="dashboard-metric">
                <strong>{{appointmentsUnavailable() ? '—' : pendingCount()}}</strong><span>Pendientes</span>
              </div>
              <div class="dashboard-metric">
                <strong>{{petsLoading() || petsError() ? '—' : petCount()}}</strong><span>Mascotas</span>
                <span *ngIf="petsLoading()" class="dashboard-load-note" role="status">Cargando mascotas…</span>
                <div *ngIf="petsError()" class="dashboard-section-error">
                  <p role="alert">No se pudieron cargar las mascotas.</p>
                  <button type="button" class="text-button" aria-label="Reintentar cargar mascotas" (click)="loadPets()">Reintentar</button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </section>

      <div class="dashboard-columns">
        <section class="dashboard-panel dashboard-agenda" aria-labelledby="today-agenda-title">
          <header class="dashboard-panel-heading">
            <span class="dashboard-section-icon"><svg lucideCalendarDays [size]="20"></svg></span>
            <div class="dashboard-heading-copy">
              <h2 id="today-agenda-title">Agenda de hoy</h2>
            </div>
            <a class="dashboard-text-link" routerLink="/agenda">
              Ver agenda completa <svg lucideArrowRight [size]="16"></svg>
            </a>
          </header>

          <div *ngIf="appointmentsError()" class="dashboard-section-error dashboard-agenda-feedback">
            <p role="alert">No se pudieron cargar las citas. Revisa la conexión.</p>
            <button type="button" class="text-button" aria-label="Reintentar cargar citas" (click)="loadAppointments()">Reintentar</button>
          </div>
          <p *ngIf="appointmentsLoading()" class="dashboard-load-note dashboard-agenda-feedback" role="status">Cargando citas…</p>

          <ng-container *ngIf="!appointmentsUnavailable()">
          <div class="appointment-list" *ngIf="todayAppointments().length > 0; else noTodayAppointments">
            <article class="appointment-row" *ngFor="let appointment of todayAppointments()">
              <time class="appointment-time">{{appointment.time}}</time>
              <span class="pet-avatar" [ngClass]="'pet-avatar-' + appointment.color" [attr.aria-label]="'Paciente ' + appointment.pet">
                {{petInitials(appointment.pet)}}
              </span>
              <span class="appointment-main">
                <b>{{appointment.pet}}</b>
                <small>{{appointment.service}}</small>
              </span>
              <span class="appointment-owner">
                <svg lucideUserRound [size]="15"></svg><span>{{appointment.owner}}</span>
              </span>
              <span class="status-pill" [ngClass]="'status-pill ' + statusClass(appointment.status)">
                {{appointment.status}}
              </span>
            </article>
          </div>
          <ng-template #noTodayAppointments>
            <div class="dashboard-empty">
              <svg lucideCalendarDays [size]="22"></svg>
              <b>No hay citas para hoy</b>
            </div>
          </ng-template>
          </ng-container>
        </section>

        <aside class="dashboard-side-column" aria-label="Próximas citas y acciones">
          <section *ngIf="!appointmentsUnavailable()" class="dashboard-panel next-appointments" aria-labelledby="next-appointments-title">
            <header class="dashboard-panel-heading">
              <span class="dashboard-section-icon"><svg lucideCalendarDays [size]="20"></svg></span>
              <div class="dashboard-heading-copy">
                <h2 id="next-appointments-title">{{nextAppointmentsTitle()}}</h2>
              </div>
            </header>

            <div *ngIf="nextAppointments().length > 0; else noNextAppointments" class="next-appointment-list">
              <a
                *ngFor="let appointment of nextAppointments()"
                class="next-appointment-row"
                routerLink="/agenda"
                [attr.aria-label]="'Abrir agenda: ' + appointment.pet + ', ' + appointment.service + ', ' + appointment.time"
              >
                <span *ngIf="appointmentDateKey(appointment) !== referenceDateKey()" class="next-date">
                  <b>{{appointmentDay(appointment)}}</b><small>{{appointmentMonth(appointment)}}</small>
                </span>
                <span class="next-time">{{appointment.time}}</span>
                <span class="next-appointment-copy">
                  <b>{{appointment.pet}} <span>· {{appointment.service}}</span></b>
                  <small>{{appointment.owner}} · {{appointment.ownerPhone}}</small>
                </span>
                <svg class="next-arrow" lucideArrowRight [size]="16" aria-hidden="true"></svg>
              </a>
            </div>
            <ng-template #noNextAppointments>
              <div class="dashboard-empty dashboard-empty-compact">
                <span>No hay más citas en la agenda disponible.</span>
              </div>
            </ng-template>
          </section>

          <section *ngIf="clinics.canManageAgenda()" class="dashboard-panel dashboard-quick-actions" aria-labelledby="quick-actions-title">
            <header class="dashboard-panel-heading compact-heading">
              <span class="dashboard-section-icon dashboard-action-mark"><svg lucidePawPrint [size]="20"></svg></span>
              <div class="dashboard-heading-copy">
                <h2 id="quick-actions-title">Acciones rápidas</h2>
              </div>
            </header>
            <div class="quick-action-grid">
              <a class="quick-action quick-action-pet" routerLink="/mascotas">
                <span class="quick-action-icon"><svg lucidePawPrint [size]="21"></svg></span>
                <b>Registrar mascota</b>
              </a>
              <a class="quick-action quick-action-owner" routerLink="/propietarios">
                <span class="quick-action-icon"><svg lucideUserRoundPlus [size]="21"></svg></span>
                <b>Registrar propietario</b>
              </a>
            </div>
          </section>

          <section *ngIf="!appointmentsUnavailable() && weekTotal() > 0" class="dashboard-panel weekly-appointments" aria-labelledby="weekly-appointments-title">
            <header class="dashboard-panel-heading">
              <span class="dashboard-section-icon"><svg lucideChartNoAxesColumnIncreasing [size]="20"></svg></span>
              <div class="dashboard-heading-copy">
                <h2 id="weekly-appointments-title">Citas de la semana</h2>
                <p>{{weekTotal()}} citas · {{weekRangeLabel()}}</p>
              </div>
            </header>

            <div class="week-chart" role="img" [attr.aria-label]="weekChartDescription()">
              <div class="week-chart-column" *ngFor="let day of weekDays()">
                <span class="week-chart-value" *ngIf="day.count > 0">{{day.count}}</span>
                <span
                  *ngIf="day.count > 0"
                  class="week-chart-bar week-chart-bar-active"
                  [style.height.px]="day.height"
                ></span>
                <small>{{day.label}}</small>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  `,
})
export class DashboardComponent {
  private readonly appointmentsData = inject(AppointmentsApiService);
  private readonly petsData = inject(PetsApiService);
  readonly clinics = inject(LocalClinicsService);
  private readonly auth = inject(AuthApiService);

  readonly appointments = this.appointmentsData.appointments;
  readonly appointmentsLoading = this.appointmentsData.loading;
  readonly appointmentsError = this.appointmentsData.loadError;
  readonly appointmentsUnavailable = computed(() => this.appointmentsLoading() || Boolean(this.appointmentsError()));
  readonly pets = signal<Pet[]>([]);
  readonly petsLoading = signal(false);
  readonly petsError = signal(false);
  private readonly latestPetsLoad = new LatestClinicRequest(() => this.clinics.clinicRevision);
  readonly referenceDate = signal(new Date());
  readonly greeting = computed(() => {
    const hour = this.referenceDate().getHours();
    return hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  });
  readonly firstName = computed(() => this.auth.user()?.fullName.trim().split(/\s+/)[0] || '');

  readonly referenceDateKey = computed(() => this.dateKey(this.referenceDate()));
  readonly dayAppointments = computed(() => this.appointments()
    .filter(appointment => this.appointmentDateKey(appointment) === this.referenceDateKey() && appointment.status !== 'Cancelada')
    .sort((left, right) => (left.time ?? '').localeCompare(right.time ?? '')));
  readonly todayAppointments = computed(() => this.dayAppointments().slice(0, 4));
  readonly nextAppointments = computed(() => {
    const visibleIds = new Set(this.todayAppointments().map(appointment => appointment.id));
    const cutoffTime = `${String(this.referenceDate().getHours()).padStart(2, '0')}:${String(this.referenceDate().getMinutes()).padStart(2, '0')}`;

    return this.appointments()
      .filter(appointment => {
        const dateKey = this.appointmentDateKey(appointment);
        if (appointment.status === 'Cancelada' || appointment.status === 'Completada') return false;
        return dateKey > this.referenceDateKey()
          || (dateKey === this.referenceDateKey() && Boolean(appointment.time) && appointment.time! > cutoffTime && !visibleIds.has(appointment.id));
      })
      .sort((left, right) => {
        const dateDifference = this.appointmentDateKey(left).localeCompare(this.appointmentDateKey(right));
        return dateDifference || (left.time ?? '').localeCompare(right.time ?? '');
      })
      .slice(0, 3);
  });
  readonly inConsultationCount = computed(() => this.dayAppointments().filter(appointment => appointment.status === 'En consulta').length);
  readonly pendingCount = computed(() => this.dayAppointments().filter(appointment => appointment.status === 'Pendiente').length);
  readonly petCount = computed(() => this.pets().length);
  readonly weekDays = computed(() => this.createWeekSummary());
  readonly weekTotal = computed(() => this.weekDays().reduce((total, day) => total + day.count, 0));

  readonly referenceDateLabel = computed(() => this.formatDate(this.referenceDate(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }));
  readonly weekRangeLabel = computed(() => {
    const start = this.startOfWeek(this.referenceDate());
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const startMonth = new Intl.DateTimeFormat('es-EC', { month: 'short' }).format(start).replace('.', '');
    const endMonth = new Intl.DateTimeFormat('es-EC', { month: 'short' }).format(end).replace('.', '');
    return start.getMonth() === end.getMonth()
      ? `${start.getDate()}–${end.getDate()} ${endMonth}`
      : `${start.getDate()} ${startMonth}–${end.getDate()} ${endMonth}`;
  });

  constructor() {
    effect(() => {
      const clinicId = this.clinics.activeClinicId();
      if (clinicId === null) return;
      this.loadAppointments();
      this.loadPets();
    });
  }

  loadAppointments(): void {
    const start = this.startOfWeek(this.referenceDate());
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    this.appointmentsData.load(this.dateKey(start), this.dateKey(end)).subscribe({ error: () => undefined });
  }

  loadPets(): void {
    const isCurrent = this.latestPetsLoad.begin();
    this.pets.set([]);
    this.petsError.set(false);
    this.petsLoading.set(true);
    this.petsData.list().pipe(
      whileCurrent(isCurrent),
      finalize(() => { if (isCurrent()) this.petsLoading.set(false); })
    ).subscribe({
      next: pets => this.pets.set(pets),
      error: () => this.petsError.set(true),
    });
  }

  nextAppointmentsTitle() {
    const appointments = this.nextAppointments();
    return appointments.length > 0 && appointments.every(appointment => this.appointmentDateKey(appointment) === this.referenceDateKey())
      ? 'Más tarde hoy'
      : 'Próximas citas';
  }

  petInitials(name: string) {
    return this.pets().find(pet => pet.name === name)?.initials ?? name.slice(0, 2).toLocaleUpperCase('es-EC');
  }

  statusClass(status: Appointment['status']) {
    return status.toLocaleLowerCase('es-EC').replaceAll(' ', '-');
  }

  appointmentDateKey(appointment: Appointment) {
    return appointment.date;
  }

  appointmentDay(appointment: Appointment) {
    return this.parseDate(appointment.date).getDate();
  }

  appointmentMonth(appointment: Appointment) {
    return new Intl.DateTimeFormat('es-EC', { month: 'short' })
      .format(this.parseDate(appointment.date))
      .replace('.', '')
      .toLocaleUpperCase('es-EC');
  }

  weekChartDescription() {
    return `Citas por día: ${this.weekDays().map(day => `${day.label} ${day.count}`).join(', ')}.`;
  }

  private createWeekSummary(): WeekDaySummary[] {
    const start = this.startOfWeek(this.referenceDate());
    const labels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const counts = labels.map((_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const key = this.dateKey(date);
      return this.appointments().filter(appointment => this.appointmentDateKey(appointment) === key && appointment.status !== 'Cancelada').length;
    });
    const maxCount = Math.max(...counts, 0);

    return labels.map((label, index) => {
      const count = counts[index];
      return { label, count, height: count === 0 || maxCount === 0 ? 0 : Math.max(10, Math.round((count / maxCount) * 76)) };
    });
  }

  private startOfWeek(date: Date) {
    const start = new Date(date);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    start.setHours(12, 0, 0, 0);
    return start;
  }

  private dateKey(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private parseDate(value?: string) {
    return value ? new Date(`${value}T12:00:00`) : this.referenceDate();
  }

  private formatDate(date: Date, options: Intl.DateTimeFormatOptions) {
    return new Intl.DateTimeFormat('es-EC', options).format(date);
  }
}
