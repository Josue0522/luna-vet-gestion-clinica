import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideChartNoAxesColumnIncreasing as ChartNoAxesColumnIncreasing, LucideCalendarDays as CalendarDays } from '@lucide/angular';
import { AppointmentsApiService } from '../../core/appointments-api.service';
import { LocalClinicsService } from '../../core/local-clinics.service';
import { Appointment, AppointmentStatus } from '../../core/models';

type ReportPeriod = '7d' | '30d' | 'month' | 'year' | 'custom';

interface DateRange {
  from: string;
  to: string;
}

interface ReportBar {
  label: string;
  count: number;
  width: number;
  title: string;
}

interface TrendBar extends ReportBar {
  height: number;
}

const STATUS_ORDER: AppointmentStatus[] = ['Confirmada', 'En consulta', 'Pendiente', 'Completada', 'Cancelada'];
const WEEKDAYS = [
  { key: 1, label: 'Lunes', short: 'Lun' },
  { key: 2, label: 'Martes', short: 'Mar' },
  { key: 3, label: 'Miércoles', short: 'Mié' },
  { key: 4, label: 'Jueves', short: 'Jue' },
  { key: 5, label: 'Viernes', short: 'Vie' },
  { key: 6, label: 'Sábado', short: 'Sáb' },
  { key: 0, label: 'Domingo', short: 'Dom' },
];

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseDateKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function shiftDate(date: Date, days: number): Date {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

function dayDifference(from: Date, to: Date): number {
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86_400_000) + 1;
}

@Component({
  selector: 'lv-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, CalendarDays, ChartNoAxesColumnIncreasing],
  template: `
    <div class="reports-page">
      <header class="page-heading reports-heading">
        <div>
          <div class="eyebrow">ANÁLISIS DE CLÍNICA <span class="demo-inline">· Reportes de demostración</span></div>
          <h1>Reportes</h1>
          <p>Revisa qué servicios y momentos concentran más citas en la clínica activa.</p>
        </div>
        <span class="reports-demo-badge"><svg lucideChartNoAxesColumnIncreasing [size]="15"></svg> Datos de demostración</span>
      </header>

      <section class="reports-period dashboard-panel" aria-label="Período del reporte">
        <div class="reports-period-heading">
          <div class="reports-period-icon"><svg lucideCalendarDays [size]="18"></svg></div>
          <div><span class="eyebrow">PERÍODO CONSULTADO</span><b>{{rangeLabel()}}</b></div>
        </div>
        <div class="reports-period-controls">
          <div class="reports-period-options" role="group" aria-label="Elegir período">
            <button type="button" *ngFor="let option of periodOptions" [class.selected]="period() === option.value"
              [attr.aria-pressed]="period() === option.value" (click)="selectPeriod(option.value)">{{option.label}}</button>
          </div>
          <form class="reports-custom-range" *ngIf="period() === 'custom'" (ngSubmit)="applyCustomRange()">
            <label>Desde<input type="date" name="reportFrom" [ngModel]="draftFrom()" (ngModelChange)="draftFrom.set($event)" required></label>
            <label>Hasta<input type="date" name="reportTo" [ngModel]="draftTo()" (ngModelChange)="draftTo.set($event)" required></label>
            <button type="submit" class="button button-primary" [disabled]="!customRangeValid()">Aplicar</button>
          </form>
        </div>
        <p class="reports-period-note">La demanda cuenta las citas no canceladas. Los datos corresponden a la clínica seleccionada.</p>
      </section>

      <p *ngIf="loadError()" class="field-error reports-error" role="alert">{{loadError()}} <button type="button" class="text-button" (click)="reload()">Reintentar</button></p>
      <div *ngIf="loading()" class="reports-state"><b>Calculando reportes…</b><span>Consultando las citas del período seleccionado.</span></div>

      <div class="reports-state" *ngIf="!loading() && !loadError() && !appointments().length">
        <svg lucideChartNoAxesColumnIncreasing [size]="25"></svg>
        <b>No hay citas en este período</b>
        <span>Prueba otro rango o confirma que los registros se importaron correctamente en esta clínica.</span>
      </div>

      <ng-container *ngIf="!loading() && !loadError() && appointments().length">
        <section class="reports-kpis" aria-label="Indicadores del período">
          <article class="reports-kpi">
            <span>Demanda registrada</span><b>{{demandAppointments().length}}</b>
            <small>Citas no canceladas</small>
          </article>
          <article class="reports-kpi">
            <span>Completadas</span><b>{{completedCount()}}</b>
            <small>{{completionRate()}}% de la demanda</small>
          </article>
          <article class="reports-kpi">
            <span>Pendientes</span><b>{{pendingCount()}}</b>
            <small>Con estado pendiente</small>
          </article>
          <article class="reports-kpi reports-kpi-cancelled">
            <span>Canceladas</span><b>{{cancelledCount()}}</b>
            <small>Se muestran aparte de la demanda</small>
          </article>
        </section>

        <section class="reports-panel dashboard-panel reports-trend-panel">
          <div class="reports-panel-heading">
            <div><span class="eyebrow">MOVIMIENTO</span><h2>{{trendTitle()}}</h2><p>Citas no canceladas durante el rango elegido.</p></div>
            <span class="reports-panel-total">{{appointmentCount(demandAppointments().length)}}</span>
          </div>
          <div class="reports-trend-chart" role="img" [attr.aria-label]="trendDescription()">
            <div class="reports-trend-column" *ngFor="let bar of trend()" [attr.title]="bar.title">
              <span class="reports-trend-value" *ngIf="bar.count">{{bar.count}}</span>
              <div class="reports-trend-track"><i [style.height.%]="bar.height"></i></div>
              <small>{{bar.label}}</small>
            </div>
          </div>
        </section>

        <div class="reports-panel-grid">
          <section class="reports-panel dashboard-panel">
            <div class="reports-panel-heading">
              <div><span class="eyebrow">SERVICIOS</span><h2>Mayor demanda</h2><p>Ordenados por cantidad de citas no canceladas.</p></div>
            </div>
            <div class="reports-bars" *ngIf="serviceDemand().length">
              <div class="reports-bar-row" *ngFor="let item of serviceDemand()" [attr.title]="item.title">
                <div class="reports-bar-label"><b>{{item.label}}</b><span>{{item.count}}</span></div>
                <div class="reports-bar-track"><i [style.width.%]="item.width"></i></div>
              </div>
            </div>
            <p class="reports-no-scheduled" *ngIf="!serviceDemand().length">No hay servicios para comparar.</p>
            <div class="reports-callout" *ngIf="topService()"><span>Servicio más solicitado</span><b>{{topService()?.label}}</b><small>{{appointmentCount(topService()!.count)}} en el período</small></div>
          </section>

          <section class="reports-panel dashboard-panel">
            <div class="reports-panel-heading">
              <div><span class="eyebrow">ESTADOS</span><h2>Seguimiento de citas</h2><p>Distribución de todas las citas, incluidas las canceladas.</p></div>
            </div>
            <div class="reports-bars reports-status-bars">
              <div class="reports-bar-row" *ngFor="let item of statusBreakdown()" [ngClass]="'reports-status-' + statusClass(item.label)" [attr.title]="item.title">
                <div class="reports-bar-label"><b>{{item.label}}</b><span>{{item.count}} <small>· {{item.width}}%</small></span></div>
                <div class="reports-bar-track"><i [style.width.%]="item.width"></i></div>
              </div>
            </div>
          </section>

          <section class="reports-panel dashboard-panel">
            <div class="reports-panel-heading">
              <div><span class="eyebrow">DÍAS</span><h2>Cuándo hay más movimiento</h2><p>Comparación por día de la semana.</p></div>
            </div>
            <div class="reports-bars reports-weekday-bars">
              <div class="reports-bar-row" *ngFor="let item of weekdayDemand()" [attr.title]="item.title">
                <div class="reports-bar-label"><b>{{item.label}}</b><span>{{item.count}}</span></div>
                <div class="reports-bar-track"><i [style.width.%]="item.width"></i></div>
              </div>
            </div>
            <div class="reports-callout" *ngIf="peakWeekday()"><span>Día con más citas</span><b>{{peakWeekday()?.label}}</b><small>{{appointmentCount(peakWeekday()!.count, 'cita no cancelada', 'citas no canceladas')}}</small></div>
          </section>

          <section class="reports-panel dashboard-panel">
            <div class="reports-panel-heading">
              <div><span class="eyebrow">HORAS</span><h2>Horas de mayor demanda</h2><p>Solo incluye citas que tienen hora registrada.</p></div>
            </div>
            <div class="reports-bars" *ngIf="hourDemand().length">
              <div class="reports-bar-row" *ngFor="let item of hourDemand()" [attr.title]="item.title">
                <div class="reports-bar-label"><b>{{item.label}}</b><span>{{item.count}}</span></div>
                <div class="reports-bar-track"><i [style.width.%]="item.width"></i></div>
              </div>
            </div>
            <div class="reports-no-scheduled" *ngIf="!hourDemand().length">Las citas de este período no tienen horas registradas.</div>
            <div class="reports-callout" *ngIf="peakHour()"><span>Hora más concurrida</span><b>{{peakHour()?.label}}</b><small>{{appointmentCount(peakHour()!.count)}} con hora registrada</small></div>
          </section>
        </div>

        <p class="reports-footnote">Los reportes describen los registros disponibles. No estiman capacidad, ocupación ni rendimiento por veterinario porque esos datos no están asociados a las citas.</p>
      </ng-container>
    </div>
  `
})
export class ReportsComponent {
  private readonly appointmentApi = inject(AppointmentsApiService);
  private readonly clinics = inject(LocalClinicsService);
  private requestVersion = 0;

  readonly periodOptions: { value: ReportPeriod; label: string }[] = [
    { value: '7d', label: '7 días' },
    { value: '30d', label: '30 días' },
    { value: 'month', label: 'Este mes' },
    { value: 'year', label: 'Este año' },
    { value: 'custom', label: 'Personalizado' },
  ];
  readonly period = signal<ReportPeriod>('year');
  readonly appointments = signal<Appointment[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly appliedRange = signal<DateRange>(this.currentYearRange());
  readonly draftFrom = signal(this.currentYearRange().from);
  readonly draftTo = signal(this.currentYearRange().to);
  readonly customRangeValid = computed(() =>
    /^\d{4}-\d{2}-\d{2}$/.test(this.draftFrom())
    && /^\d{4}-\d{2}-\d{2}$/.test(this.draftTo())
    && this.draftFrom() <= this.draftTo()
  );
  readonly rangeLabel = computed(() => {
    const { from, to } = this.appliedRange();
    if (this.period() === '7d') return 'Últimos 7 días';
    if (this.period() === '30d') return 'Últimos 30 días';
    if (this.period() === 'month') return new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(parseDateKey(from));
    if (this.period() === 'year') return `Año ${parseDateKey(from).getFullYear()}`;
    return `${this.formatDate(from)} – ${this.formatDate(to)}`;
  });

  readonly demandAppointments = computed(() => this.appointments().filter(item => item.status !== 'Cancelada'));
  readonly completedCount = computed(() => this.appointments().filter(item => item.status === 'Completada').length);
  readonly pendingCount = computed(() => this.appointments().filter(item => item.status === 'Pendiente').length);
  readonly cancelledCount = computed(() => this.appointments().filter(item => item.status === 'Cancelada').length);
  readonly completionRate = computed(() => {
    const demand = this.demandAppointments().length;
    return demand ? Math.round((this.completedCount() / demand) * 100) : 0;
  });
  readonly statusBreakdown = computed<ReportBar[]>(() => {
    const items = this.appointments();
    const total = items.length;
    return STATUS_ORDER.map(label => {
      const count = items.filter(item => item.status === label).length;
      const percent = total ? Math.round((count / total) * 100) : 0;
      return { label, count, width: percent, title: `${label}: ${count} (${percent}%)` };
    });
  });
  readonly serviceDemand = computed<ReportBar[]>(() => {
    const counts = new Map<string, number>();
    for (const appointment of this.demandAppointments()) {
      const service = appointment.service.trim() || 'Sin servicio especificado';
      counts.set(service, (counts.get(service) ?? 0) + 1);
    }
    const max = Math.max(1, ...counts.values());
    return [...counts.entries()]
      .map(([label, count]) => ({ label, count, width: Math.max(5, Math.round((count / max) * 100)), title: `${label}: ${this.appointmentCount(count)}` }))
      .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, 'es'))
      .slice(0, 6);
  });
  readonly topService = computed(() => this.serviceDemand()[0] ?? null);
  readonly weekdayDemand = computed<ReportBar[]>(() => {
    const counts = new Map(WEEKDAYS.map(day => [day.key, 0]));
    for (const appointment of this.demandAppointments()) {
      const day = parseDateKey(appointment.date).getDay();
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    const max = Math.max(1, ...counts.values());
    return WEEKDAYS.map(day => {
      const count = counts.get(day.key) ?? 0;
      return { label: day.label, count, width: count ? Math.max(5, Math.round((count / max) * 100)) : 0, title: `${day.label}: ${this.appointmentCount(count, 'cita no cancelada', 'citas no canceladas')}` };
    });
  });
  readonly peakWeekday = computed(() => this.weekdayDemand().filter(item => item.count).sort((a, b) => b.count - a.count)[0] ?? null);
  readonly hourDemand = computed<ReportBar[]>(() => {
    const counts = new Map<number, number>();
    for (const appointment of this.demandAppointments()) {
      const hour = appointment.time?.match(/^(\d{1,2}):\d{2}$/);
      if (!hour) continue;
      const value = Number(hour[1]);
      if (value < 0 || value > 23) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const max = Math.max(1, ...counts.values());
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0] - right[0])
      .slice(0, 6)
      .map(([hour, count]) => {
        const label = `${String(hour).padStart(2, '0')}:00`;
        return { label, count, width: Math.max(5, Math.round((count / max) * 100)), title: `${label}–${String(hour).padStart(2, '0')}:59: ${this.appointmentCount(count)}` };
      });
  });
  readonly peakHour = computed(() => this.hourDemand()[0] ?? null);
  readonly trend = computed<TrendBar[]>(() => {
    const { from, to } = this.appliedRange();
    const start = parseDateKey(from);
    const end = parseDateKey(to);
    const daily = dayDifference(start, end) <= 45;
    const demand = this.demandAppointments();
    const counts: { label: string; title: string; count: number }[] = [];

    if (daily) {
      for (let date = start; date <= end; date = shiftDate(date, 1)) {
        const key = dateKey(date);
        const count = demand.filter(item => item.date === key).length;
        counts.push({
          label: String(date.getDate()),
          title: `${this.formatDate(key)}: ${this.appointmentCount(count)}`,
          count,
        });
      }
    } else {
      const cursor = new Date(start.getFullYear(), start.getMonth(), 1, 12);
      const lastMonth = new Date(end.getFullYear(), end.getMonth(), 1, 12);
      while (cursor <= lastMonth) {
        const monthKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
        const count = demand.filter(item => item.date.startsWith(monthKey)).length;
        const label = new Intl.DateTimeFormat('es-EC', { month: 'short' }).format(cursor).replace('.', '');
        const title = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(cursor);
        counts.push({ label: label.charAt(0).toLocaleUpperCase('es-EC') + label.slice(1), title: `${title}: ${this.appointmentCount(count)}`, count });
        cursor.setMonth(cursor.getMonth() + 1);
      }
    }

    const max = Math.max(1, ...counts.map(item => item.count));
    return counts.map(item => ({
      ...item,
      width: 0,
      height: item.count ? Math.max(7, Math.round((item.count / max) * 100)) : 0,
    }));
  });
  readonly trendTitle = computed(() => dayDifference(parseDateKey(this.appliedRange().from), parseDateKey(this.appliedRange().to)) <= 45
    ? 'Citas por día'
    : 'Citas por mes');
  readonly trendDescription = computed(() => this.trend().map(item => item.title).join('. '));

  appointmentCount(count: number, singular = 'cita', plural = 'citas'): string {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  constructor() {
    effect(() => {
      const clinicId = this.clinics.activeClinicId();
      const range = this.appliedRange();
      const request = ++this.requestVersion;
      if (clinicId === null) {
        this.appointments.set([]);
        this.loading.set(false);
        return;
      }

      this.loading.set(true);
      this.loadError.set('');
      this.appointments.set([]);
      this.appointmentApi.listByDateRange(range.from, range.to).subscribe({
        next: items => {
          if (request === this.requestVersion) this.appointments.set(items);
        },
        error: () => {
          if (request !== this.requestVersion) return;
          this.loadError.set('No se pudieron cargar los reportes de esta clínica. Comprueba la conexión e inténtalo de nuevo.');
          this.loading.set(false);
        },
        complete: () => {
          if (request === this.requestVersion) this.loading.set(false);
        },
      });
    });
  }

  selectPeriod(period: ReportPeriod): void {
    this.period.set(period);
    if (period === 'custom') {
      this.draftFrom.set(this.appliedRange().from);
      this.draftTo.set(this.appliedRange().to);
      return;
    }

    const today = parseDateKey(dateKey(new Date()));
    let from: Date;
    if (period === '7d') from = shiftDate(today, -6);
    else if (period === '30d') from = shiftDate(today, -29);
    else if (period === 'month') from = new Date(today.getFullYear(), today.getMonth(), 1, 12);
    else from = new Date(today.getFullYear(), 0, 1, 12);

    const range = { from: dateKey(from), to: dateKey(today) };
    this.draftFrom.set(range.from);
    this.draftTo.set(range.to);
    this.appliedRange.set(range);
  }

  applyCustomRange(): void {
    if (!this.customRangeValid()) return;
    this.period.set('custom');
    this.appliedRange.set({ from: this.draftFrom(), to: this.draftTo() });
  }

  reload(): void {
    this.appliedRange.update(range => ({ ...range }));
  }

  statusClass(status: string): string {
    return status.toLocaleLowerCase('es-EC').replaceAll(' ', '-');
  }

  private formatDate(value: string): string {
    return new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric' }).format(parseDateKey(value));
  }

  private currentYearRange(): DateRange {
    const today = new Date();
    return { from: dateKey(new Date(today.getFullYear(), 0, 1, 12)), to: dateKey(today) };
  }
}
