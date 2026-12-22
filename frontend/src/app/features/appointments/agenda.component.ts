import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideCalendarDays as CalendarDays,
  LucideChevronLeft as ChevronLeft,
  LucideChevronRight as ChevronRight,
  LucideFilter as Filter,
  LucidePlus as Plus,
  LucideUpload as Upload,
  LucideX as X,
} from '@lucide/angular';
import { Appointment, AppointmentStatus } from '../../core/models';
import { AppointmentInput, AppointmentsApiService } from '../../core/appointments-api.service';
import { LocalClinicsService } from '../../core/local-clinics.service';
import { ClinicServiceSetting, SchedulingApiService } from '../../core/scheduling-api.service';
import { PetsApiService } from '../../core/pets-api.service';
import { GroomingImportSummary } from '../../core/grooming-import-api.service';
import { GroomingRecordImportComponent } from './grooming-record-import.component';

@Component({
  selector: 'lv-agenda',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CalendarDays, ChevronLeft, ChevronRight, Filter, Plus, Upload, X, GroomingRecordImportComponent],
  template: `
    <div class="page-heading agenda-page-heading">
      <div>
        <div class="eyebrow">Agenda de demostración</div>
        <h1>Agenda</h1>
      </div>
      <div class="agenda-heading-actions">
        <button *ngIf="clinics.isAdmin()" type="button" class="button button-outline" (click)="importOpen.set(true)">
          <svg lucideUpload [size]="16"></svg> Importar fichas
        </button>
        <button *ngIf="clinics.canManageAgenda()" #newAppointmentButton type="button" class="button button-primary" (click)="openNewAppointment()">
          <svg lucidePlus [size]="17"></svg> Nueva cita
        </button>
      </div>
    </div>

    <section class="panel calendar-panel">
      <div class="calendar-toolbar">
        <div class="calendar-title">
          <span class="calendar-symbol"><svg lucideCalendarDays [size]="19"></svg></span>
          <div>
            <h2>{{viewMode() === 'month' ? monthLabel() : weekLabel()}}</h2>
            <p *ngIf="viewMode() === 'week'">Semana {{weekNumber()}} · {{weekYear()}}</p>
            <p *ngIf="viewMode() === 'month'">Historial de citas de la clínica activa</p>
          </div>
        </div>
        <div class="calendar-actions">
          <div class="calendar-controls">
            <button type="button" class="button button-outline" [attr.aria-label]="viewMode() === 'month' ? 'Mes anterior' : 'Semana anterior'" (click)="navigateCalendar(-1)"><svg lucideChevronLeft [size]="16"></svg></button>
            <button type="button" class="button button-outline today-btn" (click)="goToToday()">Hoy</button>
            <button type="button" class="button button-outline" [attr.aria-label]="viewMode() === 'month' ? 'Mes siguiente' : 'Semana siguiente'" (click)="navigateCalendar(1)"><svg lucideChevronRight [size]="16"></svg></button>
          </div>
          <label class="agenda-date-picker">
            <span>{{viewMode() === 'month' ? 'Ir a mes' : 'Ir a fecha'}}</span>
            <input [type]="viewMode() === 'month' ? 'month' : 'date'" [ngModel]="viewMode() === 'month' ? monthPickerValue() : selectedDate()" (ngModelChange)="setCalendarSelection($event)" [attr.aria-label]="viewMode() === 'month' ? 'Seleccionar mes' : 'Seleccionar fecha'">
          </label>
          <div class="agenda-view-switch" role="group" aria-label="Vista de agenda">
            <button type="button" [class.selected]="viewMode() === 'week'" [attr.aria-pressed]="viewMode() === 'week'" (click)="setViewMode('week')">Semana</button>
            <button type="button" [class.selected]="viewMode() === 'month'" [attr.aria-pressed]="viewMode() === 'month'" (click)="setViewMode('month')">Mes</button>
          </div>
        </div>
      </div>

      <div class="agenda-filters">
        <div class="filter-tabs" aria-label="Filtrar citas por estado">
          <button type="button" [class.selected]="filter() === 'Todas'" (click)="filter.set('Todas')">Todas <span>{{appointments().length}}</span></button>
          <button type="button" [class.selected]="filter() === 'Confirmada'" (click)="filter.set('Confirmada')">Confirmadas <span>{{statusCount('Confirmada')}}</span></button>
          <button type="button" [class.selected]="filter() === 'En consulta'" (click)="filter.set('En consulta')">En consulta <span>{{statusCount('En consulta')}}</span></button>
          <button type="button" [class.selected]="filter() === 'Pendiente'" (click)="filter.set('Pendiente')">Pendientes <span>{{statusCount('Pendiente')}}</span></button>
          <button type="button" [class.selected]="filter() === 'Completada'" (click)="filter.set('Completada')">Completadas <span>{{statusCount('Completada')}}</span></button>
          <button type="button" [class.selected]="filter() === 'Cancelada'" (click)="filter.set('Cancelada')">Canceladas <span>{{statusCount('Cancelada')}}</span></button>
        </div>
        <button type="button" class="button button-outline filter-button" disabled title="El personal veterinario aún no está configurado">
          <svg lucideFilter [size]="15"></svg> Todos los veterinarios
        </button>
      </div>

      <p *ngIf="loadError()" class="field-error agenda-error" role="alert">
        {{loadError()}} <button type="button" class="text-button" (click)="refresh()">Reintentar</button>
      </p>
      <div *ngIf="loading()" class="empty-state"><b>Cargando citas…</b></div>

      <section class="agenda-month-view" *ngIf="viewMode() === 'month' && !loading() && !loadError()">
        <div class="agenda-month-overview">
          <div><span>Citas del mes</span><b>{{appointments().length}}</b></div>
          <div><span>Completadas</span><b>{{statusCount('Completada')}}</b></div>
          <div><span>Pendientes</span><b>{{statusCount('Pendiente')}}</b></div>
        </div>
        <div class="agenda-month-layout">
          <div class="agenda-month-calendar" aria-label="Calendario mensual de citas">
            <div class="agenda-month-weekday" *ngFor="let weekday of monthWeekdays">{{weekday}}</div>
            <button type="button" class="agenda-month-day" *ngFor="let day of monthDays()"
              [class.agenda-month-day-outside]="!day.inMonth" [class.agenda-month-day-today]="day.iso === todayKey()"
              [class.agenda-month-day-selected]="day.iso === selectedDate()" [disabled]="!day.inMonth"
              [attr.aria-pressed]="day.iso === selectedDate()" [attr.aria-label]="dateLabel(day.iso) + ', ' + day.count + (day.count === 1 ? ' cita' : ' citas')"
              (click)="selectMonthDay(day.iso)">
              <b>{{day.date}}</b>
              <span *ngIf="day.iso === todayKey()" class="agenda-month-today-label">Hoy</span>
              <small *ngIf="day.count">{{day.count}} {{day.count === 1 ? 'cita' : 'citas'}}</small>
            </button>
          </div>

          <section class="agenda-month-day-panel" aria-live="polite">
            <div class="agenda-month-day-heading">
              <div><span class="eyebrow">DETALLE DEL DÍA</span><h3>{{dateLabel(selectedDate())}}</h3></div>
              <b>{{selectedDayAppointments().length}}</b>
            </div>
            <button type="button" class="agenda-month-appointment" *ngFor="let appointment of selectedDayAppointments()"
              [ngClass]="'event-status-' + statusClass(appointment.status)" (click)="openAppointmentDetails(appointment)">
              <time>{{appointment.time || 'Sin hora'}}</time>
              <span class="agenda-month-appointment-copy"><b>{{appointment.pet}}</b><small>{{appointment.service}} · {{appointment.owner}}</small></span>
              <small class="agenda-month-appointment-status">{{appointment.status}}</small>
            </button>
            <div class="agenda-month-empty" *ngIf="!selectedDayAppointments().length">
              <b>No hay citas para este día</b><span>Elige otra fecha del calendario para consultar sus registros.</span>
            </div>
          </section>
        </div>
      </section>

      <div class="agenda-week-grid" *ngIf="viewMode() === 'week' && !loading() && !loadError() && appointments().length" aria-label="Citas de lunes a viernes">
        <section class="agenda-day" *ngFor="let day of workDays()" [class.agenda-day-today]="day.iso === todayKey()" [attr.aria-label]="day.fullLabel">
          <h3>{{day.name}} {{day.date}} <span *ngIf="day.iso === todayKey()">Hoy</span></h3>
          <div class="agenda-day-cards">
            <button type="button" class="agenda-appointment" *ngFor="let appointment of timedAppointmentsForDay(day.iso)"
              [ngClass]="'event-status-' + statusClass(appointment.status)"
              [attr.aria-label]="appointment.time + ', ' + appointment.pet + ', ' + appointment.service + ', ' + appointment.status"
              (click)="openAppointmentDetails(appointment)">
              <span class="agenda-appointment-top"><b>{{appointment.time}}</b><small class="agenda-status">{{appointment.status}}</small></span>
              <strong>{{appointment.pet}}</strong>
              <span class="agenda-service">{{appointment.service}}</span>
            </button>
            <p class="agenda-day-empty" *ngIf="!timedAppointmentsForDay(day.iso).length">Sin citas con hora</p>
          </div>
        </section>
      </div>

      <div class="empty-state calendar-empty" *ngIf="viewMode() === 'week' && !loading() && !loadError() && !appointments().length">
        <svg lucideCalendarDays [size]="24"></svg>
        <b>No hay citas para mostrar esta semana</b>
        <span>Las citas registradas aparecerán aquí.</span>
      </div>

      <section class="unscheduled-appointments" *ngIf="viewMode() === 'week' && !loading() && !loadError() && appointmentsWithoutTime().length">
        <h3>Registros sin hora</h3>
        <button type="button" *ngFor="let appointment of appointmentsWithoutTime()" (click)="openAppointmentDetails(appointment)">
          <b>{{dateLabel(appointment.date)}}</b><span>{{appointment.pet}} · {{appointment.service}}</span><small>{{appointment.owner}}</small>
        </button>
      </section>

      <section class="weekend-appointments" *ngIf="viewMode() === 'week' && !loading() && !loadError() && weekendAppointments().length">
        <h3>Citas del fin de semana</h3>
        <button type="button" *ngFor="let appointment of weekendAppointments()" (click)="openAppointmentDetails(appointment)">
          <b>{{dateLabel(appointment.date)}} · {{appointment.time || 'Hora sin registrar'}}</b>
          <span>{{appointment.pet}} · {{appointment.service}}</span><small>{{appointment.owner}} · {{appointment.status}}</small>
        </button>
      </section>

      <div class="calendar-legend">
        <span><i class="legend-dot mint-bg"></i> Confirmada</span>
        <span><i class="legend-dot blue-bg"></i> En consulta</span>
        <span><i class="legend-dot sand-bg"></i> Pendiente</span>
        <span class="demo-legend">Datos de demostración · Horarios referenciales</span>
      </div>
    </section>

    <div class="detail-backdrop" *ngIf="selected()" (click)="selected.set(null)">
      <aside class="detail-drawer" role="dialog" aria-modal="true" aria-labelledby="appointment-detail-title" (click)="$event.stopPropagation()">
        <div class="drawer-top">
          <span class="eyebrow">CITA · #{{selected()?.id}}</span>
          <button type="button" class="icon-button" aria-label="Cerrar" (click)="selected.set(null)"><svg lucideX [size]="18"></svg></button>
        </div>
        <h2 id="appointment-detail-title">{{selected()?.pet}}</h2>
        <p class="muted">{{selected()?.species}} · {{selected()?.breed}}</p>
        <div class="drawer-status"><span class="status-pill" [ngClass]="'status-pill ' + statusClass(selected()?.status || '')">{{selected()?.status}}</span></div>
        <div class="detail-block"><small>FECHA Y HORA</small><b>{{dateLabel(selected()?.date)}} · {{selected()?.time || 'Hora sin registrar'}}</b></div>
        <div class="detail-block" *ngIf="selected()?.sourceTurn !== null"><small>TURNO DE LA FICHA</small><b>{{selected()?.sourceTurn}}</b></div>
        <div class="detail-block"><small>PROPIETARIO</small><b>{{selected()?.owner}}</b><span>{{selected()?.ownerPhone}}</span></div>
        <div class="detail-block"><small>SERVICIO</small><b>{{selected()?.service}}</b></div>
        <div class="detail-block" *ngIf="selected()?.price !== null"><small>VALOR</small><b>{{selected()?.price | currency:'USD':'symbol':'1.2-2':'es-EC'}}</b></div>
        <div class="detail-block" *ngIf="selected()?.observations"><small>OBSERVACIONES</small><b>{{selected()?.observations}}</b></div>
        <div class="detail-block"><small>VETERINARIO</small><b>Sin asignar</b></div>
        <p class="detail-demo">Registro de la clínica local de demostración.</p>
        <button *ngIf="clinics.canManageAgenda() && (selected()?.status === 'Confirmada' || selected()?.status === 'Pendiente')" type="button" class="button button-primary full-width" (click)="startReschedule()">Reagendar cita</button>
        <div class="appointment-role-actions" *ngIf="statusActions().length">
          <button *ngFor="let action of statusActions()" type="button" class="button button-outline"
            [disabled]="statusSaving()" (click)="applyStatus(action.status)">{{action.label}}</button>
        </div>
        <p *ngIf="statusError()" class="field-error" role="alert">{{statusError()}}</p>
        <section *ngIf="rescheduleOpen()" class="reschedule-panel" aria-labelledby="reschedule-title">
          <h3 id="reschedule-title">Elegir nuevo horario</h3>
          <p class="muted">Servicio: {{selected()?.service}}. Solo se muestran horas libres de esta clínica.</p>
          <label>Nueva fecha
            <input type="date" name="rescheduleDate" [min]="todayKey()" [(ngModel)]="rescheduleDate" (ngModelChange)="onRescheduleDateChanged()">
          </label>
          <label>Nueva hora
            <select name="rescheduleTime" [(ngModel)]="rescheduleTime" [disabled]="rescheduleAvailabilityLoading() || !rescheduleTimes().length">
              <option value="">{{rescheduleAvailabilityLoading() ? 'Consultando disponibilidad…' : 'Seleccionar hora disponible'}}</option>
              <option *ngFor="let time of rescheduleTimes()" [value]="time">{{time}}</option>
            </select>
          </label>
          <p *ngIf="rescheduleError()" class="field-error" role="alert">{{rescheduleError()}}</p>
          <p *ngIf="!rescheduleAvailabilityLoading() && !rescheduleError() && !rescheduleTimes().length" class="schedule-form-note" role="status">No hay horas disponibles para esa fecha.</p>
          <div class="reschedule-actions">
            <button type="button" class="button button-outline" [disabled]="rescheduleSaving()" (click)="rescheduleOpen.set(false)">Cancelar</button>
            <button type="button" class="button button-primary" [disabled]="rescheduleSaving() || !rescheduleDate || !rescheduleTime" (click)="saveReschedule()">{{rescheduleSaving() ? 'Guardando…' : 'Guardar nuevo horario'}}</button>
          </div>
        </section>
        <button type="button" class="button button-outline full-width" (click)="selected.set(null)">Cerrar detalle</button>
      </aside>
    </div>

    <dialog #newAppointmentDialog class="modal-card appointment-modal" aria-labelledby="new-appointment-title"
      (cancel)="$event.preventDefault(); closeNewAppointment()"
      (click)="closeNewAppointmentFromBackdrop($event)"
      (keydown)="keepAppointmentFocus($event)">
        <button type="button" class="modal-close icon-button" aria-label="Cerrar" [disabled]="saving()" (click)="closeNewAppointment()"><svg lucideX [size]="18"></svg></button>
        <span class="eyebrow">CLÍNICA ACTIVA</span>
        <h2 id="new-appointment-title">Agendar una cita</h2>
        <p class="muted">La cita se guardará en la agenda de esta clínica.</p>
        <form (ngSubmit)="saveNewAppointment()">
          <label>Mascota
            <select name="newPetId" autofocus required [(ngModel)]="newPetId">
              <option [ngValue]="null">Seleccionar mascota</option>
              <option *ngFor="let pet of pets()" [ngValue]="pet.id">{{pet.name}} · {{pet.owner}}</option>
            </select>
          </label>
          <p class="muted" *ngIf="pets().length === 0">Primero registra una mascota para agendarla. <a routerLink="/mascotas" (click)="newOpen.set(false)">Ir a pacientes</a></p>
          <div class="form-two">
            <label>Servicio
              <select name="newService" required [(ngModel)]="newService" (ngModelChange)="onBookingCriteriaChanged()" [disabled]="!schedulingConfigured() || !clinicServices().length">
                <option [ngValue]="''">Seleccionar servicio</option>
                <option *ngFor="let service of clinicServices()" [value]="service.name">{{service.name}} · {{service.durationMinutes}} min</option>
              </select>
            </label>
            <label>Veterinario
              <select name="newVeterinarian" disabled><option>Sin asignar</option></select>
            </label>
          </div>
          <div class="form-two">
            <label>Fecha<input type="date" name="newDate" required [(ngModel)]="newDate" (ngModelChange)="onBookingCriteriaChanged()"></label>
            <label>Hora
              <select name="newTime" required [(ngModel)]="newTime" [disabled]="availabilityLoading() || !availableTimes().length">
                <option [ngValue]="''">{{availabilityLoading() ? 'Consultando disponibilidad…' : 'Seleccionar hora disponible'}}</option>
                <option *ngFor="let time of availableTimes()" [value]="time">{{time}}</option>
              </select>
            </label>
          </div>
          <p *ngIf="!schedulingConfigured() && !scheduleLoadError()" class="schedule-form-note" role="status">
            Configura primero los horarios y servicios de esta clínica. <a routerLink="/configuracion-citas" (click)="newOpen.set(false)">Abrir configuración</a>
          </p>
          <p *ngIf="scheduleLoadError()" class="field-error" role="alert">{{scheduleLoadError()}}</p>
          <p *ngIf="availabilityError()" class="field-error" role="alert">{{availabilityError()}}</p>
          <p *ngIf="schedulingConfigured() && !availabilityLoading() && !availabilityError() && !availableTimes().length" class="schedule-form-note" role="status">
            No hay horas disponibles para este servicio en esa fecha.
          </p>
          <p *ngIf="formError()" class="field-error" role="alert">{{formError()}}</p>
          <div class="form-actions">
            <button type="button" class="button button-outline" [disabled]="saving()" (click)="closeNewAppointment()">Cancelar</button>
            <button type="submit" class="button button-primary" [disabled]="saving() || !newPetId || !newService.trim() || !newDate || !newTime">{{saving() ? 'Guardando…' : 'Guardar cita'}}</button>
          </div>
        </form>
    </dialog>
    <lv-grooming-record-import *ngIf="importOpen()" (closed)="importOpen.set(false)" (imported)="onRecordsImported($event)"></lv-grooming-record-import>
    <div class="toast" *ngIf="notice()"><span role="status">{{notice()}}</span> <button type="button" aria-label="Cerrar aviso" (click)="notice.set('')">×</button></div>
  `,
})
export class AgendaComponent {
  private readonly appointmentData = inject(AppointmentsApiService);
  private readonly petData = inject(PetsApiService);
  readonly clinics = inject(LocalClinicsService);
  private readonly scheduling = inject(SchedulingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly queryParams = toSignal(this.route.queryParamMap);
  private readonly newAppointmentDialog = viewChild<ElementRef<HTMLDialogElement>>('newAppointmentDialog');
  private readonly newAppointmentButton = viewChild<ElementRef<HTMLButtonElement>>('newAppointmentButton');

  readonly appointments = this.appointmentData.appointments;
  readonly pets = this.petData.pets;
  readonly loading = this.appointmentData.loading;
  readonly loadError = this.appointmentData.loadError;
  readonly viewMode = signal<'week' | 'month'>('week');
  readonly selectedDate = signal(dateKey(new Date()));
  readonly monthWeekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  readonly filter = signal<'Todas' | AppointmentStatus>('Todas');
  readonly selected = signal<Appointment | null>(null);
  readonly statusSaving = signal(false);
  readonly statusError = signal('');
  readonly statusActions = computed<{ status: AppointmentStatus; label: string }[]>(() => {
    const status = this.selected()?.status;
    const role = this.clinics.activeClinic()?.role;
    const actions: { status: AppointmentStatus; label: string }[] = [];
    if (role === 'CLINIC_ADMIN' || role === 'RECEPTIONIST') {
      if (status === 'Pendiente') actions.push({ status: 'Confirmada', label: 'Confirmar cita' });
      if (status === 'Pendiente' || status === 'Confirmada') actions.push({ status: 'Cancelada', label: 'Cancelar cita' });
    }
    if (role === 'CLINIC_ADMIN' || role === 'VETERINARIAN') {
      if (status === 'Pendiente' || status === 'Confirmada') actions.push({ status: 'En consulta', label: 'Iniciar consulta' });
      if (status === 'En consulta') actions.push({ status: 'Completada', label: 'Completar consulta' });
    }
    return actions;
  });
  readonly newOpen = signal(false);
  readonly importOpen = signal(false);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly scheduleLoadError = signal('');
  readonly schedulingConfigured = signal(false);
  readonly clinicServices = signal<ClinicServiceSetting[]>([]);
  readonly availableTimes = signal<string[]>([]);
  readonly availabilityLoading = signal(false);
  readonly availabilityError = signal('');
  readonly rescheduleOpen = signal(false);
  readonly rescheduleTimes = signal<string[]>([]);
  readonly rescheduleAvailabilityLoading = signal(false);
  readonly rescheduleSaving = signal(false);
  readonly rescheduleError = signal('');
  readonly notice = signal('');
  readonly todayKey = signal(dateKey(new Date()));
  readonly monthPickerValue = computed(() => this.selectedDate().slice(0, 7));

  newPetId: number | null = null;
  newService = 'Consulta general';
  newDate = dateKey(new Date());
  newTime = '08:30';
  rescheduleDate = '';
  rescheduleTime = '';
  private loadedPetClinicId: number | null = null;
  private availabilityRequestId = 0;
  private rescheduleAvailabilityRequestId = 0;

  readonly weekStart = computed(() => {
    const anchor = parseDateKey(this.selectedDate());
    const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return monday;
  });
  readonly monthStart = computed(() => {
    const anchor = parseDateKey(this.selectedDate());
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  });
  readonly range = computed(() => {
    if (this.viewMode() === 'month') {
      const start = this.monthStart();
      return {
        from: dateKey(start),
        to: dateKey(new Date(start.getFullYear(), start.getMonth() + 1, 0)),
      };
    }
    const start = this.weekStart();
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { from: dateKey(start), to: dateKey(end) };
  });
  readonly rangeKey = computed(() => `${this.range().from}|${this.range().to}`);
  readonly days = computed(() => {
    const start = this.weekStart();
    const names = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    return names.map((name, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return {
        name,
        date: date.getDate(),
        iso: dateKey(date),
        fullLabel: new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long' }).format(date),
      };
    });
  });
  readonly workDays = computed(() => this.days().slice(0, 5));
  readonly weekendAppointments = computed(() => this.days().slice(5)
    .flatMap(day => this.timedAppointmentsForDay(day.iso)));
  readonly weekLabel = computed(() => {
    const start = this.weekStart();
    const end = new Date(start);
    end.setDate(start.getDate() + 4);
    const startMonth = new Intl.DateTimeFormat('es-EC', { month: 'long' }).format(start);
    const endMonth = new Intl.DateTimeFormat('es-EC', { month: 'long' }).format(end);
    const year = end.getFullYear();
    return start.getMonth() === end.getMonth()
      ? `${start.getDate()}–${end.getDate()} de ${endMonth} de ${year}`
      : `${start.getDate()} de ${startMonth}–${end.getDate()} de ${endMonth} de ${year}`;
  });
  readonly weekNumber = computed(() => isoWeekNumber(this.weekStart()));
  readonly weekYear = computed(() => this.weekStart().getFullYear());
  readonly monthLabel = computed(() => {
    const label = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(this.monthStart());
    return label.charAt(0).toLocaleUpperCase('es-EC') + label.slice(1);
  });
  readonly monthDays = computed(() => {
    const month = this.monthStart();
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
    const gridStart = new Date(firstDay);
    gridStart.setDate(firstDay.getDate() - ((firstDay.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      const iso = dateKey(date);
      return {
        iso,
        date: date.getDate(),
        inMonth: date.getMonth() === month.getMonth(),
        count: this.appointmentsForDay(iso).length,
      };
    });
  });
  readonly selectedDayAppointments = computed(() => this.appointmentsForDay(this.selectedDate()));

  constructor() {
    effect(() => {
      const dialog = this.newAppointmentDialog()?.nativeElement;
      const shouldOpen = this.newOpen();
      if (!dialog || dialog.open === shouldOpen) return;
      if (shouldOpen) {
        dialog.showModal();
      } else {
        dialog.close();
        this.newAppointmentButton()?.nativeElement.focus();
      }
    });

    effect(() => {
      const clinicId = this.clinics.activeClinicId();
      const [from, to] = this.rangeKey().split('|');
      if (clinicId === null) return;
      this.selected.set(null);
      this.appointmentData.load(from, to).subscribe({ error: () => undefined });
      if (clinicId !== this.loadedPetClinicId) {
        if (this.loadedPetClinicId !== null) this.newOpen.set(false);
        this.loadedPetClinicId = clinicId;
        this.petData.load().subscribe({ error: () => this.formError.set('No se pudieron cargar las mascotas de esta clínica.') });
      }
    });

    effect(() => {
      if (!this.clinics.activeClinic() || this.queryParams()?.get('nueva') !== '1') return;
      if (this.clinics.canManageAgenda()) untracked(() => this.openNewAppointment());
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { nueva: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  setViewMode(mode: 'week' | 'month'): void {
    this.viewMode.set(mode);
  }

  setCalendarSelection(value: string): void {
    if (this.viewMode() === 'month') {
      if (/^\d{4}-\d{2}$/.test(value)) this.selectedDate.set(`${value}-01`);
      return;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) this.selectedDate.set(value);
  }

  navigateCalendar(direction: -1 | 1): void {
    const current = parseDateKey(this.selectedDate());
    const next = this.viewMode() === 'month'
      ? new Date(current.getFullYear(), current.getMonth() + direction, 1)
      : new Date(current.getFullYear(), current.getMonth(), current.getDate() + (direction * 7));
    this.selectedDate.set(dateKey(next));
  }

  goToToday(): void {
    this.selectedDate.set(this.todayKey());
  }

  selectMonthDay(date: string): void {
    this.selectedDate.set(date);
  }

  appointmentsForDay(day: string): Appointment[] {
    return this.appointments()
      .filter(item => item.date === day && (this.filter() === 'Todas' || item.status === this.filter()))
      .sort((left, right) => (left.time ?? '').localeCompare(right.time ?? '') || left.id - right.id);
  }

  timedAppointmentsForDay(day: string): Appointment[] {
    return this.appointmentsForDay(day).filter(item => item.time !== null);
  }

  statusCount(status: AppointmentStatus): number {
    return this.appointments().filter(item => item.status === status).length;
  }

  appointmentsWithoutTime(): Appointment[] {
    const visibleDays = new Set(this.days().map(day => day.iso));
    return this.appointments().filter(item => visibleDays.has(item.date)
      && item.time === null
      && (this.filter() === 'Todas' || item.status === this.filter()));
  }

  statusClass(status: string): string {
    return status.toLocaleLowerCase('es-EC').replaceAll(' ', '-');
  }

  dateLabel(value?: string): string {
    if (!value) return 'Fecha sin registrar';
    return new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date(`${value}T12:00:00`));
  }

  openNewAppointment(): void {
    if (!this.clinics.canManageAgenda()) return;
    this.newPetId = this.pets()[0]?.id ?? null;
    this.newService = '';
    this.newDate = dateKey(new Date());
    this.newTime = '';
    this.formError.set('');
    this.scheduleLoadError.set('');
    this.availabilityError.set('');
    this.availableTimes.set([]);
    this.schedulingConfigured.set(false);
    this.newOpen.set(true);
    this.scheduling.getConfiguration().subscribe({
      next: config => {
        this.schedulingConfigured.set(config.configured);
        this.clinicServices.set(config.services.filter(service => service.active));
        this.newService = this.clinicServices()[0]?.name ?? '';
        if (config.configured && this.newService) this.loadBookingAvailability();
      },
      error: (error: HttpErrorResponse) => {
        this.scheduleLoadError.set(error.status === 0
          ? 'No se pudo consultar la configuración. Comprueba que el backend esté iniciado y actualizado.'
          : 'No se pudo cargar la configuración de horarios de esta clínica.');
      },
    });
  }

  onBookingCriteriaChanged(): void {
    this.newTime = '';
    this.loadBookingAvailability();
  }

  closeNewAppointment(): void {
    if (!this.saving()) this.newOpen.set(false);
  }

  closeNewAppointmentFromBackdrop(event: MouseEvent): void {
    const dialog = this.newAppointmentDialog()?.nativeElement;
    if (!dialog || event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      this.closeNewAppointment();
    }
  }

  keepAppointmentFocus(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const dialog = this.newAppointmentDialog()?.nativeElement;
    if (!dialog) return;
    const controls = dialog.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), a[href]');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!first || !last) return;
    const active = dialog.ownerDocument.activeElement;
    if (event.shiftKey ? active === first : active === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  openAppointmentDetails(appointment: Appointment): void {
    this.statusError.set('');
    this.rescheduleOpen.set(false);
    this.rescheduleError.set('');
    this.rescheduleTimes.set([]);
    this.selected.set(appointment);
  }

  private loadBookingAvailability(): void {
    const requestId = ++this.availabilityRequestId;
    this.availabilityError.set('');
    this.availableTimes.set([]);
    if (!this.schedulingConfigured() || !this.newDate || !this.newService) {
      this.availabilityLoading.set(false);
      return;
    }
    const clinicId = this.clinics.activeClinicId();
    const requestedDate = this.newDate;
    const requestedService = this.newService;
    this.availabilityLoading.set(true);
    this.scheduling.getAvailability(requestedDate, requestedService).subscribe({
      next: availability => {
        if (requestId !== this.availabilityRequestId || clinicId !== this.clinics.activeClinicId()) return;
        this.availableTimes.set(availability.availableTimes.map(time => time.slice(0, 5)));
        this.availabilityLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (requestId !== this.availabilityRequestId || clinicId !== this.clinics.activeClinicId()) return;
        this.availabilityLoading.set(false);
        this.availabilityError.set(error.status === 0
          ? 'No se pudo consultar la disponibilidad. Comprueba que el backend siga activo.'
          : error.error?.detail || 'No se pudo consultar la disponibilidad de esa fecha.');
      },
    });
  }

  applyStatus(status: AppointmentStatus): void {
    const appointment = this.selected();
    if (!appointment || this.statusSaving() || !this.statusActions().some(action => action.status === status)) return;
    const revision = this.clinics.clinicRevision;
    this.statusSaving.set(true);
    this.statusError.set('');
    this.appointmentData.updateStatus(appointment.id, status).subscribe({
      next: updated => {
        this.statusSaving.set(false);
        if (revision === this.clinics.clinicRevision && this.selected()?.id === updated.id) {
          this.selected.set(updated);
          this.notice.set('Estado de la cita actualizado.');
        }
      },
      error: (error: HttpErrorResponse) => {
        this.statusSaving.set(false);
        if (revision === this.clinics.clinicRevision && this.selected()?.id === appointment.id) {
          this.statusError.set(error.error?.detail || 'No se pudo actualizar el estado de la cita.');
        }
      }
    });
  }

  startReschedule(): void {
    if (!this.clinics.canManageAgenda()) return;
    const appointment = this.selected();
    if (!appointment || !['Confirmada', 'Pendiente'].includes(appointment.status)) return;
    this.rescheduleDate = appointment.date;
    this.rescheduleTime = '';
    this.rescheduleError.set('');
    this.rescheduleOpen.set(true);
    this.loadRescheduleAvailability();
  }

  onRescheduleDateChanged(): void {
    this.rescheduleTime = '';
    this.loadRescheduleAvailability();
  }

  private loadRescheduleAvailability(): void {
    const appointment = this.selected();
    const requestId = ++this.rescheduleAvailabilityRequestId;
    this.rescheduleError.set('');
    this.rescheduleTimes.set([]);
    if (!appointment || !this.rescheduleDate) {
      this.rescheduleAvailabilityLoading.set(false);
      return;
    }
    const clinicId = this.clinics.activeClinicId();
    this.rescheduleAvailabilityLoading.set(true);
    this.scheduling.getAvailability(this.rescheduleDate, appointment.service, appointment.id).subscribe({
      next: availability => {
        if (requestId !== this.rescheduleAvailabilityRequestId || clinicId !== this.clinics.activeClinicId()) return;
        this.rescheduleTimes.set(availability.availableTimes.map(time => time.slice(0, 5)));
        this.rescheduleAvailabilityLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (requestId !== this.rescheduleAvailabilityRequestId || clinicId !== this.clinics.activeClinicId()) return;
        this.rescheduleAvailabilityLoading.set(false);
        this.rescheduleError.set(error.status === 0
          ? 'No se pudo consultar la disponibilidad. Comprueba que el backend siga activo.'
          : error.error?.detail || 'No se pudo consultar la disponibilidad de esa fecha.');
      },
    });
  }

  saveReschedule(): void {
    const appointment = this.selected();
    if (!appointment || !this.rescheduleDate || !this.rescheduleTime || this.rescheduleSaving()) return;
    this.rescheduleSaving.set(true);
    this.rescheduleError.set('');
    this.appointmentData.reschedule(appointment.id, this.rescheduleDate, this.rescheduleTime).subscribe({
      next: updated => {
        this.rescheduleSaving.set(false);
        this.rescheduleOpen.set(false);
        this.selected.set(null);
        this.viewMode.set('week');
        this.selectedDate.set(updated.date);
        const range = this.range();
        this.appointmentData.load(range.from, range.to).subscribe({
          next: () => this.notice.set(`Cita reagendada correctamente para ${this.dateLabel(updated.date)} a las ${updated.time}. La Agenda se actualizó.`),
          error: () => this.notice.set('La cita se reagendó, pero no se pudo recargar la Agenda. Pulsa Reintentar para actualizarla.'),
        });
      },
      error: (error: HttpErrorResponse) => {
        this.rescheduleSaving.set(false);
        const message = error.status === 0
          ? 'No se pudo conectar con el backend. Comprueba que siga activo.'
          : error.error?.detail || 'Ese horario ya no está disponible. Consulta las horas libres otra vez.';
        this.loadRescheduleAvailability();
        this.rescheduleError.set(message);
        this.notice.set(`No se pudo reagendar: ${message}`);
      },
    });
  }

  refresh(): void {
    const range = this.range();
    this.appointmentData.load(range.from, range.to).subscribe({ error: () => undefined });
  }

  onRecordsImported(summary: GroomingImportSummary): void {
    this.importOpen.set(false);
    this.refresh();
    this.notice.set(`Importadas ${summary.appointmentsCreated} cita(s); ${summary.duplicatesSkipped} duplicado(s) omitido(s).`);
  }

  saveNewAppointment(): void {
    if (!this.newPetId || !this.newService.trim() || !this.newDate || !this.newTime || this.saving()) return;
    this.saving.set(true);
    this.formError.set('');
    const input: AppointmentInput = {
      petId: this.newPetId,
      appointmentDate: this.newDate,
      appointmentTime: this.newTime,
      serviceName: this.newService.trim(),
      status: 'Confirmada',
      price: null,
      observations: null,
    };
    this.appointmentData.book(input).subscribe({
      next: appointment => {
        this.saving.set(false);
        this.newOpen.set(false);
        this.viewMode.set('week');
        this.selectedDate.set(appointment.date);
        this.notice.set(`Cita de ${appointment.pet} guardada en la clínica activa.`);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.formError.set(error.status === 0
          ? 'No se pudo conectar con el backend. Comprueba que siga activo.'
          : error.error?.detail || 'Ese horario puede haberse ocupado. Consulta de nuevo las horas disponibles.');
        this.loadBookingAvailability();
      },
    });
  }

}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseDateKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function isoWeekNumber(date: Date): number {
  const value = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1));
  return Math.ceil((((value.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}
