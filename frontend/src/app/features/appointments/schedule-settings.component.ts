import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCalendarClock as CalendarClock,
  LucideClock3 as Clock3,
  LucidePlus as Plus,
  LucideSave as Save,
  LucideTrash2 as Trash2,
} from '@lucide/angular';
import { SchedulingApiService } from '../../core/scheduling-api.service';
import { LocalClinicsService } from '../../core/local-clinics.service';

interface DaySchedule {
  dayOfWeek: number;
  label: string;
  periods: { opensAt: string; closesAt: string }[];
}

interface ServiceFormRow {
  name: string;
  durationMinutes: number;
}

const WEEKDAYS = [
  { dayOfWeek: 1, label: 'Lunes' },
  { dayOfWeek: 2, label: 'Martes' },
  { dayOfWeek: 3, label: 'Miércoles' },
  { dayOfWeek: 4, label: 'Jueves' },
  { dayOfWeek: 5, label: 'Viernes' },
  { dayOfWeek: 6, label: 'Sábado' },
  { dayOfWeek: 7, label: 'Domingo' },
];

@Component({
  selector: 'lv-schedule-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, CalendarClock, Clock3, Plus, Save, Trash2],
  template: `
    <main class="schedule-settings-page">
      <header class="page-heading schedule-settings-heading">
        <div>
          <span class="eyebrow">AGENDA · CONFIGURACIÓN DE DEMOSTRACIÓN</span>
          <h1>Horarios y servicios</h1>
          <p>Define las reglas que usarán la agenda y el asistente de voz para ofrecer citas.</p>
        </div>
        <span class="schedule-demo-badge">DEMO LOCAL</span>
      </header>

      <div class="schedule-settings-notice" role="note">
        <b>Clínica activa: {{clinicName()}}</b>
        <span>Esta configuración se guarda solo para la clínica de demostración seleccionada.</span>
      </div>

      <p *ngIf="loading()" class="schedule-settings-state" role="status">Cargando configuración…</p>
      <p *ngIf="loadError()" class="field-error schedule-settings-error" role="alert">{{loadError()}}</p>

      <form *ngIf="!loading() && !loadError()" (ngSubmit)="save()" class="schedule-settings-form">
        <p *ngIf="!clinics.isAdmin()" class="muted">Consulta el horario de la clínica. Solo una persona administradora puede editarlo.</p>
        <fieldset class="schedule-role-fields" [disabled]="!clinics.isAdmin()">
        <section class="dashboard-panel schedule-settings-panel">
          <div class="schedule-panel-heading">
            <div class="schedule-panel-icon"><svg lucideCalendarClock [size]="19"></svg></div>
            <div>
              <span class="eyebrow">DISPONIBILIDAD</span>
              <h2>Horario de atención</h2>
              <p>Agrega uno o más intervalos por día. Si un día queda sin intervalos, se considera cerrado.</p>
            </div>
          </div>

          <div class="schedule-copy-row">
            <p>Si el horario se repite de lunes a viernes, puedes copiarlo en un paso. Esto reemplaza los horarios actuales de martes a viernes.</p>
            <button type="button" class="button button-outline" (click)="copyMondayToWeekdays()" [disabled]="!mondayPeriods().length">
              Copiar lunes a martes–viernes
            </button>
          </div>
          <p *ngIf="copyMessage()" class="schedule-copy-message" role="status">{{copyMessage()}}</p>

          <div class="schedule-days">
            <article class="schedule-day" *ngFor="let day of days()">
              <div class="schedule-day-heading">
                <b>{{day.label}}</b>
                <button type="button" class="button button-outline schedule-add-period" (click)="addPeriod(day.dayOfWeek)" [attr.aria-label]="'Agregar intervalo para ' + day.label">
                  <svg lucidePlus [size]="15"></svg><span>Agregar horario</span>
                </button>
              </div>
              <div *ngIf="day.periods.length === 0" class="schedule-day-closed">Cerrado</div>
              <div *ngFor="let period of day.periods; let index = index" class="schedule-period">
                <label>
                  <span class="sr-only">{{day.label}}, apertura, intervalo {{index + 1}}</span>
                  <input type="time" [name]="'open-' + day.dayOfWeek + '-' + index" [ngModel]="period.opensAt" (ngModelChange)="updatePeriod(day.dayOfWeek, index, 'opensAt', $event)" required>
                </label>
                <span class="schedule-period-separator">a</span>
                <label>
                  <span class="sr-only">{{day.label}}, cierre, intervalo {{index + 1}}</span>
                  <input type="time" [name]="'close-' + day.dayOfWeek + '-' + index" [ngModel]="period.closesAt" (ngModelChange)="updatePeriod(day.dayOfWeek, index, 'closesAt', $event)" required>
                </label>
                <button type="button" class="icon-button schedule-remove" [attr.aria-label]="'Quitar intervalo de ' + day.label" (click)="removePeriod(day.dayOfWeek, index)"><svg lucideTrash2 [size]="16"></svg></button>
              </div>
            </article>
          </div>
        </section>

        <section class="dashboard-panel schedule-settings-panel">
          <div class="schedule-panel-heading">
            <div class="schedule-panel-icon"><svg lucideClock3 [size]="19"></svg></div>
            <div>
              <span class="eyebrow">DURACIÓN</span>
              <h2>Duración de las citas</h2>
              <p>La disponibilidad evita cruces y respeta los intervalos de atención.</p>
            </div>
          </div>

          <div class="schedule-rules-grid">
            <label>Separación entre horas disponibles
              <select name="slotStepMinutes" [ngModel]="slotStepMinutes()" (ngModelChange)="slotStepMinutes.set(+$event)">
                <option [ngValue]="5">5 minutos</option><option [ngValue]="10">10 minutos</option>
                <option [ngValue]="15">15 minutos</option><option [ngValue]="20">20 minutos</option>
                <option [ngValue]="30">30 minutos</option><option [ngValue]="60">60 minutos</option>
              </select>
            </label>
            <label>Duración predeterminada
              <div class="schedule-duration-input"><input type="number" name="defaultDuration" min="5" max="480" step="5" [ngModel]="defaultDurationMinutes()" (ngModelChange)="defaultDurationMinutes.set(+$event)" required><span>minutos</span></div>
            </label>
          </div>
          <p class="schedule-help-text">La duración predeterminada se usa como referencia cuando una cita histórica tiene un servicio que aún no está configurado.</p>
        </section>

        <section class="dashboard-panel schedule-settings-panel">
          <div class="schedule-panel-heading schedule-services-heading">
            <div>
              <span class="eyebrow">CATÁLOGO DE LA CLÍNICA</span>
              <h2>Servicios y duración</h2>
              <p>Los nombres deben coincidir con los que se registran en las citas.</p>
            </div>
            <button type="button" class="button button-outline" (click)="addService()"><svg lucidePlus [size]="16"></svg> Agregar servicio</button>
          </div>

          <div class="schedule-service-list" *ngIf="services().length; else emptyServices">
            <div *ngFor="let service of services(); let index = index" class="schedule-service-row">
              <label>Servicio
                <input [name]="'service-name-' + index" maxlength="180" [ngModel]="service.name" (ngModelChange)="updateService(index, 'name', $event)" placeholder="Ej. Consulta general" required>
              </label>
              <label>Duración
                <div class="schedule-duration-input"><input type="number" [name]="'service-duration-' + index" min="5" max="480" step="5" [ngModel]="service.durationMinutes" (ngModelChange)="updateService(index, 'durationMinutes', +$event)" required><span>minutos</span></div>
              </label>
              <button type="button" class="icon-button schedule-remove" [attr.aria-label]="'Quitar servicio ' + (service.name || (index + 1))" (click)="removeService(index)"><svg lucideTrash2 [size]="17"></svg></button>
            </div>
          </div>
          <ng-template #emptyServices><p class="schedule-empty-services">Agrega los servicios que ofrece esta clínica para calcular sus espacios de atención.</p></ng-template>
        </section>

        <p *ngIf="saveError()" class="field-error schedule-settings-error" role="alert">{{saveError()}}</p>
        <p *ngIf="savedMessage()" class="schedule-saved-message" role="status">{{savedMessage()}}</p>
        <footer class="schedule-settings-footer">
          <p *ngIf="!configured()">La agenda por voz no ofrecerá horarios hasta que guardes una configuración válida.</p>
          <p *ngIf="configured()">La configuración está activa para la clínica seleccionada.</p>
          <button type="submit" class="button button-primary" [disabled]="saving() || !isValid()">
            <svg lucideSave [size]="16"></svg>{{saving() ? 'Guardando…' : 'Guardar configuración'}}
          </button>
        </footer>
        </fieldset>
      </form>
    </main>
  `,
})
export class ScheduleSettingsComponent {
  private readonly schedulingApi = inject(SchedulingApiService);
  readonly clinics = inject(LocalClinicsService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly configured = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly savedMessage = signal('');
  readonly copyMessage = signal('');
  readonly clinicName = signal('Clínica activa');
  readonly slotStepMinutes = signal(15);
  readonly defaultDurationMinutes = signal(30);
  readonly days = signal<DaySchedule[]>(WEEKDAYS.map(day => ({ ...day, periods: [] })));
  readonly services = signal<ServiceFormRow[]>([]);
  readonly mondayPeriods = computed(() => this.days().find(day => day.dayOfWeek === 1)?.periods ?? []);
  private loadedClinicId: number | null = null;

  readonly isValid = computed(() => {
    const hours = this.days().flatMap(day => day.periods.map(period => ({ day: day.dayOfWeek, ...period })));
    const services = this.services();
    const names = services.map(service => service.name.trim().toLocaleLowerCase('es-EC'));
    return this.slotStepMinutes() >= 5 && this.slotStepMinutes() <= 60
      && this.defaultDurationMinutes() >= 5 && this.defaultDurationMinutes() <= 480
      && hours.length > 0 && hours.every(period => period.opensAt && period.closesAt && period.opensAt < period.closesAt)
      && !hasOverlappingPeriods(hours)
      && services.length > 0
      && services.every(service => service.name.trim().length > 0
        && service.durationMinutes >= 5 && service.durationMinutes <= 480)
      && new Set(names).size === names.length;
  });

  constructor() {
    effect(() => {
      const clinic = this.clinics.activeClinic();
      if (!clinic || clinic.id === this.loadedClinicId) return;
      this.loadedClinicId = clinic.id;
      this.load(clinic.name);
    });
  }

  load(clinicName = 'Clínica activa'): void {
    this.loading.set(true);
    this.loadError.set('');
    this.clinicName.set(clinicName);
    this.schedulingApi.getConfiguration().subscribe({
      next: config => {
        this.configured.set(config.configured);
        this.slotStepMinutes.set(config.slotStepMinutes);
        this.defaultDurationMinutes.set(config.defaultDurationMinutes);
        this.days.set(WEEKDAYS.map(day => ({
          ...day,
          periods: config.businessHours
            .filter(period => period.dayOfWeek === day.dayOfWeek)
            .map(period => ({ opensAt: period.opensAt.slice(0, 5), closesAt: period.closesAt.slice(0, 5) })),
        })));
        this.services.set(config.services.map(service => ({ name: service.name, durationMinutes: service.durationMinutes })));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.loadError.set(error.status === 0
          ? 'No se pudo conectar con el backend local. Comprueba que esté iniciado y actualizado.'
          : 'No se pudo cargar la configuración de esta clínica.');
      },
    });
  }

  addPeriod(dayOfWeek: number): void {
    this.days.update(days => days.map(day => day.dayOfWeek === dayOfWeek
      ? { ...day, periods: [...day.periods, { opensAt: '', closesAt: '' }] }
      : day));
    this.resetFeedback();
  }

  updatePeriod(dayOfWeek: number, index: number, field: 'opensAt' | 'closesAt', value: string): void {
    this.days.update(days => days.map(day => day.dayOfWeek !== dayOfWeek ? day : {
      ...day,
      periods: day.periods.map((period, current) => current === index ? { ...period, [field]: value } : period),
    }));
    this.resetFeedback();
  }

  removePeriod(dayOfWeek: number, index: number): void {
    this.days.update(days => days.map(day => day.dayOfWeek !== dayOfWeek ? day : {
      ...day, periods: day.periods.filter((_, current) => current !== index),
    }));
    this.resetFeedback();
  }

  copyMondayToWeekdays(): void {
    const periods = this.mondayPeriods();
    if (!periods.length) return;
    this.days.update(days => days.map(day => [2, 3, 4, 5].includes(day.dayOfWeek)
      ? { ...day, periods: periods.map(period => ({ ...period })) }
      : day));
    this.resetFeedback();
    this.copyMessage.set('Horario copiado al formulario. Pulsa “Guardar configuración” para aplicarlo.');
  }

  addService(): void {
    this.services.update(services => [...services, { name: '', durationMinutes: this.defaultDurationMinutes() }]);
    this.resetFeedback();
  }

  updateService(index: number, field: 'name' | 'durationMinutes', value: string | number): void {
    this.services.update(services => services.map((service, current) => current === index
      ? { ...service, [field]: value }
      : service));
    this.resetFeedback();
  }

  removeService(index: number): void {
    this.services.update(services => services.filter((_, current) => current !== index));
    this.resetFeedback();
  }

  save(): void {
    if (!this.isValid() || this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.savedMessage.set('');
    const input = {
      slotStepMinutes: this.slotStepMinutes(),
      defaultDurationMinutes: this.defaultDurationMinutes(),
      businessHours: this.days().flatMap(day => day.periods.map(period => ({
        dayOfWeek: day.dayOfWeek,
        opensAt: period.opensAt,
        closesAt: period.closesAt,
      }))),
      services: this.services().map(service => ({ name: service.name.trim(), durationMinutes: service.durationMinutes })),
    };
    this.schedulingApi.saveConfiguration(input).subscribe({
      next: config => {
        this.configured.set(config.configured);
        this.savedMessage.set('Horario y servicios guardados para la clínica de demostración.');
        this.saving.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.saveError.set(error.status === 0
          ? 'No se pudo guardar. Comprueba la conexión con el backend local.'
          : error.status === 403
            ? 'Solo la administradora de la clínica puede cambiar esta configuración.'
            : error.status === 409
              ? 'La clínica cambió de contexto. Recarga la página e inténtalo de nuevo.'
              : error.error?.detail || error.error?.message || 'Revisa los horarios y servicios; no deben superponerse ni repetirse.');
      },
    });
  }

  private resetFeedback(): void {
    this.saveError.set('');
    this.savedMessage.set('');
    this.copyMessage.set('');
  }
}

function hasOverlappingPeriods(periods: { day: number; opensAt: string; closesAt: string }[]): boolean {
  const days = new Set(periods.map(period => period.day));
  for (const day of days) {
    const sameDay = periods.filter(period => period.day === day).sort((left, right) => left.opensAt.localeCompare(right.opensAt));
    for (let index = 1; index < sameDay.length; index++) {
      if (sameDay[index].opensAt < sameDay[index - 1].closesAt) return true;
    }
  }
  return false;
}
