import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideBell as Bell,
  LucideCalendarDays as CalendarDays,
  LucideChartNoAxesColumnIncreasing as ChartNoAxesColumnIncreasing,
  LucideHouse as House,
  LucideLogOut as LogOut,
  LucidePawPrint as PawPrint,
  LucidePlus as Plus,
  LucideSearch as Search,
  LucideSettings2 as Settings2,
  LucideUsers as Users,
  LucideUsersRound as UsersRound,
  LucideX as X,
} from '@lucide/angular';
import { AppointmentsApiService } from '../core/appointments-api.service';
import { BRAND_ASSETS } from '../core/brand-assets';
import { OwnersApiService } from '../core/owners-api.service';
import { PetsApiService } from '../core/pets-api.service';
import { LocalClinicsService } from '../core/local-clinics.service';
import { AuthApiService } from '../core/auth-api.service';

interface PanelSearchResult {
  title: string;
  detail: string;
  kind: string;
  route: string;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

@Component({
  selector: 'lv-shell',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Bell,
    CalendarDays,
    ChartNoAxesColumnIncreasing,
    House,
    LogOut,
    PawPrint,
    Plus,
    Search,
    Settings2,
    Users,
    UsersRound,
    X,
  ],
  template: `
    <div class="app-shell">
      <aside class="sidebar" aria-label="Panel de navegación">
        <a routerLink="/" class="sidebar-brand" aria-label="LUNA Vet, inicio">
          <img [src]="branding.fullLogo" alt="LUNA Vet">
        </a>

        <p class="sidebar-clinic">{{localClinics.activeClinic()?.name || 'Clínica de demostración'}}</p>

        <nav class="primary-nav" aria-label="Navegación principal">
          <a routerLink="/" [routerLinkActiveOptions]="{exact:true}" routerLinkActive="active">
            <svg lucideHouse [size]="19"></svg><span>Inicio</span>
          </a>
          <a routerLink="/agenda" routerLinkActive="active">
            <svg lucideCalendarDays [size]="19"></svg><span>Agenda</span>
          </a>
          <a routerLink="/configuracion-citas" routerLinkActive="active">
            <svg lucideSettings2 [size]="19"></svg><span>Horarios</span>
          </a>
          <a routerLink="/reportes" routerLinkActive="active">
            <svg lucideChartNoAxesColumnIncreasing [size]="19"></svg><span>Reportes</span>
          </a>
          <a routerLink="/mascotas" routerLinkActive="active">
            <svg lucidePawPrint [size]="19"></svg><span>Pacientes</span>
          </a>
          <a routerLink="/propietarios" routerLinkActive="active">
            <svg lucideUsers [size]="19"></svg><span>Propietarios</span>
          </a>
          <a *ngIf="localClinics.isAdmin()" routerLink="/equipo" routerLinkActive="active">
            <svg lucideUsersRound [size]="19"></svg><span>Equipo</span>
          </a>
        </nav>

        <div class="profile" aria-label="Perfil de cuenta">
          <span class="avatar avatar-dark">{{profileInitials()}}</span>
          <span class="profile-copy">
            <b>{{auth.user()?.fullName || 'Cuenta de clínica'}}</b>
            <small>{{activeRoleLabel()}}</small>
          </span>
        </div>
      </aside>

      <div class="workspace">
        <header class="app-topbar">
          <a routerLink="/" class="mobile-brand" aria-label="LUNA Vet, inicio">
            <img [src]="branding.fullLogo" alt="LUNA Vet">
          </a>

          <div class="top-search-wrap">
            <label class="global-search">
              <svg lucideSearch [size]="19" aria-hidden="true"></svg>
              <input
                type="search"
                aria-label="Buscar paciente, propietario o cita en datos de demostración"
                aria-controls="panel-search-results"
                [attr.aria-expanded]="searchOpen() && searchQuery().trim().length > 0"
                placeholder="Buscar paciente, propietario o cita..."
                autocomplete="off"
                [ngModel]="searchQuery()"
                (ngModelChange)="searchQuery.set($event)"
                (focus)="searchOpen.set(true)"
                (keydown.escape)="closeSearch()"
                (keydown.enter)="openFirstSearchResult()"
              >
            </label>

            <div
              *ngIf="searchOpen() && searchQuery().trim().length > 0"
              id="panel-search-results"
              class="search-results"
              role="listbox"
              aria-label="Resultados de búsqueda de demostración"
            >
              <button
                *ngFor="let result of searchResults()"
                type="button"
                class="search-result"
                role="option"
                (click)="openSearchResult(result)"
              >
                <span class="search-result-copy"><b>{{result.title}}</b><small>{{result.detail}}</small></span>
                <span class="search-result-kind">{{result.kind}}</span>
              </button>
              <p *ngIf="searchResults().length === 0" class="search-empty">
                Sin coincidencias en los datos de demostración.
              </p>
            </div>
          </div>

          <div class="topbar-actions">
            <div class="clinic-test-switcher">
              <span class="clinic-demo-label">DEMO LOCAL</span>
              <label class="sr-only" for="active-demo-clinic">Clínica activa de demostración</label>
              <select
                id="active-demo-clinic"
                aria-label="Clínica activa de demostración"
                [ngModel]="localClinics.activeClinicId()"
                [ngModelOptions]="{standalone:true}"
                [disabled]="localClinics.loading() || clinicBusy() || localClinics.clinics().length === 0"
                (ngModelChange)="selectClinic($event)"
              >
                <option *ngFor="let clinic of localClinics.clinics()" [ngValue]="clinic.id">{{clinic.name}}</option>
              </select>
              <button
                *ngIf="localClinics.isAdmin()"
                type="button"
                class="clinic-create-button"
                aria-label="Crear clínica ficticia de prueba"
                title="Crear clínica ficticia de prueba"
                [disabled]="clinicBusy()"
                (click)="openClinicForm()"
              ><svg lucidePlus [size]="17"></svg></button>
            </div>
            <a *ngIf="localClinics.isAdmin()" class="icon-button mobile-team-link" routerLink="/equipo" aria-label="Equipo" title="Equipo"><svg lucideUsersRound [size]="18"></svg></a>
            <div class="notification-wrap">
              <button
                type="button"
                class="icon-button notification-button"
                aria-label="Notificaciones de demostración"
                [attr.aria-expanded]="notificationsOpen()"
                (click)="notificationsOpen.update(open => !open)"
              >
                <svg lucideBell [size]="21"></svg>
              </button>
              <div *ngIf="notificationsOpen()" class="notification-popover" role="status">
                <b>Notificaciones</b>
                <p>No hay notificaciones disponibles en este entorno de demostración.</p>
              </div>
            </div>
            <button type="button" class="icon-button shell-logout" aria-label="Cerrar sesión" title="Cerrar sesión" (click)="logout()"><svg lucideLogOut [size]="18"></svg></button>

          </div>
        </header>

        <div class="clinic-alert" *ngIf="clinicError()" role="alert">
          <div><b>Entorno local sin conexión</b><span>{{clinicError()}}</span></div>
          <button type="button" class="button button-outline" (click)="retryClinicLoad()">Reintentar</button>
        </div>

        <main class="main-area">
          <section class="page-wrap">
            <p *ngIf="!localClinics.loading() && !clinicError() && !localClinics.activeClinic()" class="panel" role="status">
              Tu cuenta no tiene acceso a una clínica. Pide una invitación a una persona administradora.
            </p>
            <div [hidden]="!localClinics.activeClinic()"><router-outlet /></div>
          </section>
        </main>

        <nav class="mobile-nav" aria-label="Navegación móvil">
          <a routerLink="/" [routerLinkActiveOptions]="{exact:true}" routerLinkActive="active">
            <svg lucideHouse [size]="20"></svg><small>Inicio</small>
          </a>
          <a routerLink="/agenda" routerLinkActive="active">
            <svg lucideCalendarDays [size]="20"></svg><small>Agenda</small>
          </a>
          <a routerLink="/configuracion-citas" routerLinkActive="active">
            <svg lucideSettings2 [size]="20"></svg><small>Horarios</small>
          </a>
          <a routerLink="/reportes" routerLinkActive="active">
            <svg lucideChartNoAxesColumnIncreasing [size]="20"></svg><small>Reportes</small>
          </a>
          <a routerLink="/mascotas" routerLinkActive="active">
            <svg lucidePawPrint [size]="20"></svg><small>Pacientes</small>
          </a>
          <a routerLink="/propietarios" routerLinkActive="active">
            <svg lucideUsers [size]="20"></svg><small>Propietarios</small>
          </a>
        </nav>

        <div class="modal-backdrop" *ngIf="clinicFormOpen()" (click)="clinicFormOpen.set(false)">
          <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="demo-clinic-title" (click)="$event.stopPropagation()">
            <button type="button" class="modal-close icon-button" aria-label="Cerrar" (click)="clinicFormOpen.set(false)"><svg lucideX [size]="18"></svg></button>
            <span class="eyebrow">ENTORNO LOCAL</span>
            <h2 id="demo-clinic-title">Crear clínica de prueba</h2>
            <p class="muted">Se guardará en PostgreSQL y quedará seleccionada para probar sus registros de forma separada.</p>
            <form (ngSubmit)="createClinic()">
              <label>Nombre de la clínica
                <input
                  name="demoClinicName"
                  maxlength="120"
                  required
                  placeholder="Ej. Veterinaria Huellitas"
                  [ngModel]="clinicName()"
                  (ngModelChange)="clinicName.set($event)"
                >
              </label>
              <p class="clinic-demo-disclaimer">Solo para pruebas locales: esto no crea una cuenta de usuario ni habilita acceso para una clínica real.</p>
              <p class="field-error" *ngIf="clinicError()" role="alert">{{clinicError()}}</p>
              <div class="form-actions">
                <button type="button" class="button button-outline" [disabled]="clinicBusy()" (click)="clinicFormOpen.set(false)">Cancelar</button>
                <button class="button button-primary" [disabled]="!clinicName().trim() || clinicBusy()">{{clinicBusy() ? 'Guardando…' : 'Crear clínica de prueba'}}</button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  `,
})
export class ShellComponent {
  readonly branding = BRAND_ASSETS;
  readonly localClinics = inject(LocalClinicsService);
  readonly auth = inject(AuthApiService);
  readonly searchQuery = signal('');
  readonly searchOpen = signal(false);
  readonly notificationsOpen = signal(false);
  readonly clinicFormOpen = signal(false);
  readonly clinicName = signal('');
  readonly clinicBusy = signal(false);
  readonly clinicError = signal('');
  readonly profileInitials = computed(() => (this.auth.user()?.fullName || 'LV')
    .trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase());
  readonly activeRoleLabel = computed(() => {
    const role = this.localClinics.activeClinic()?.role;
    if (role === 'CLINIC_ADMIN') return 'Administradora';
    if (role === 'VETERINARIAN') return 'Veterinaria';
    if (role === 'RECEPTIONIST') return 'Recepción';
    return 'Cuenta de clínica';
  });

  private readonly router = inject(Router);
  private readonly appointmentsData = inject(AppointmentsApiService);
  private readonly searchAppointments = signal<ReturnType<AppointmentsApiService['appointments']>>([]);
  private searchClinicRevision = -1;
  private readonly petsData = inject(PetsApiService);
  private readonly ownersData = inject(OwnersApiService);
  private loadedClinicSearchData: number | null = null;

  constructor() {
    this.localClinics.load().subscribe({
      error: () => this.clinicError.set('No se pudieron cargar las clínicas locales. Comprueba que el backend esté iniciado y actualizado.')
    });
    effect(() => {
      const clinicId = this.localClinics.activeClinicId();
      if (clinicId === null || clinicId === this.loadedClinicSearchData) return;
      this.loadedClinicSearchData = clinicId;
      this.ownersData.load().subscribe({ error: () => undefined });
      this.petsData.load().subscribe({ error: () => undefined });
    });
    effect(onCleanup => {
      const clinicId = this.localClinics.activeClinicId();
      // Reload the search results when the agenda refreshes or changes a record.
      this.appointmentsData.appointments();
      if (clinicId === null) return;
      const start = new Date();
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      const revision = this.localClinics.clinicRevision;
      if (revision !== this.searchClinicRevision) this.searchAppointments.set([]);
      this.searchClinicRevision = revision;
      const search = this.appointmentsData.listByDateRange(dateKey(start), dateKey(end)).subscribe({
        next: appointments => {
          if (revision === this.localClinics.clinicRevision) this.searchAppointments.set(appointments);
        },
        error: () => undefined
      });
      onCleanup(() => search.unsubscribe());
    });
  }

  readonly searchResults = computed<PanelSearchResult[]>(() => {
    const query = this.searchQuery().trim().toLocaleLowerCase('es-EC');
    if (!query) return [];

    const pets = this.petsData.pets()
      .filter(pet => `${pet.name} ${pet.species} ${pet.breed} ${pet.owner}`.toLocaleLowerCase('es-EC').includes(query))
      .map(pet => ({ title: pet.name, detail: `${pet.species} · ${pet.owner}`, kind: 'Paciente', route: '/mascotas' }));
    const owners = this.ownersData.owners()
      .filter(owner => `${owner.name} ${owner.email} ${owner.phone}`.toLocaleLowerCase('es-EC').includes(query))
      .map(owner => ({ title: owner.name, detail: `${owner.pets} mascotas · ${owner.email}`, kind: 'Propietario', route: '/propietarios' }));
    const appointments = this.searchAppointments()
      .filter(appointment => `${appointment.pet} ${appointment.service} ${appointment.owner} ${appointment.ownerPhone}`.toLocaleLowerCase('es-EC').includes(query))
      .map(appointment => ({ title: appointment.pet, detail: `${appointment.time ?? 'Hora sin registrar'} · ${appointment.service} · ${appointment.owner}`, kind: 'Cita', route: '/agenda' }));

    return [...pets, ...owners, ...appointments].slice(0, 6);
  });

  closeSearch() {
    this.searchOpen.set(false);
  }

  openFirstSearchResult() {
    const firstResult = this.searchResults()[0];
    if (firstResult) this.openSearchResult(firstResult);
  }

  openSearchResult(result: PanelSearchResult) {
    this.searchQuery.set('');
    this.searchOpen.set(false);
    void this.router.navigateByUrl(result.route);
  }

  openClinicForm(): void {
    if (!this.localClinics.isAdmin()) return;
    this.clinicError.set('');
    this.clinicName.set('');
    this.clinicFormOpen.set(true);
  }

  retryClinicLoad(): void {
    this.clinicError.set('');
    this.localClinics.load().subscribe({
      error: () => this.clinicError.set('No se pudieron cargar las clínicas locales. Comprueba que el backend esté iniciado y actualizado.')
    });
  }

  selectClinic(clinicId: number | string): void {
    const id = Number(clinicId);
    if (this.clinicBusy() || !Number.isSafeInteger(id) || id <= 0 || id === this.localClinics.activeClinicId()) return;
    this.clinicBusy.set(true);
    this.clinicError.set('');
    this.localClinics.select(id).subscribe({
      next: () => this.clinicBusy.set(false),
      error: () => {
        this.clinicBusy.set(false);
        this.clinicError.set('No se pudo cambiar la clínica de prueba.');
      }
    });
  }

  createClinic(): void {
    const name = this.clinicName().trim();
    if (!name || this.clinicBusy() || !this.localClinics.isAdmin()) return;
    this.clinicBusy.set(true);
    this.clinicError.set('');
    this.localClinics.create(name).subscribe({
      next: () => {
        this.clinicBusy.set(false);
        this.clinicFormOpen.set(false);
        this.clinicName.set('');
      },
      error: () => {
        this.clinicBusy.set(false);
        this.clinicError.set('No se pudo guardar. Comprueba que el backend local esté funcionando.');
      }
    });
  }

  logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => this.clinicError.set('No se pudo cerrar sesión. Comprueba la conexión con el backend.')
    });
  }

}
