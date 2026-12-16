import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideMail as Mail, LucidePawPrint as PawPrint, LucidePhone as Phone, LucidePlus as Plus, LucideSearch as Search, LucideUserRound as UserRound, LucideX as X } from '@lucide/angular';
import { OwnersApiService } from '../../core/owners-api.service';
import { Owner } from '../../core/models';
import { LocalClinicsService } from '../../core/local-clinics.service';

@Component({
  selector: 'lv-owners',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, Mail, PawPrint, Phone, Plus, Search, UserRound, X],
  template: `
    <div class="page-heading">
      <div>
        <div class="eyebrow">DIRECTORIO <span class="demo-inline">· Clínica local de demostración</span></div>
        <h1>Propietarios</h1>
        <p>Las personas que están detrás de cada paciente.</p>
      </div>
      <button type="button" class="button button-primary" (click)="formOpen.set(true)">
        <svg lucidePlus [size]="17"></svg> Nuevo propietario
      </button>
    </div>

    <section class="panel directory-panel">
      <div class="directory-toolbar">
        <div>
          <h2>{{filtered().length}} propietarios</h2>
          <p>Registros persistidos en la base local</p>
        </div>
        <label class="search-box">
          <svg lucideSearch [size]="17"></svg>
          <input aria-label="Buscar propietario" placeholder="Buscar por nombre, correo o teléfono…" [ngModel]="query()" (ngModelChange)="query.set($event)">
        </label>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>PROPIETARIO</th><th>CONTACTO</th><th>MASCOTAS</th><th>CLIENTE DESDE</th><th></th></tr></thead>
          <tbody *ngIf="!loading() && !loadError()">
            <tr *ngFor="let o of filtered()" tabindex="0" [attr.aria-label]="'Ver ficha de '+o.name" (click)="selected.set(o)" (keydown.enter)="selected.set(o)" (keydown.space)="selected.set(o); $event.preventDefault()">
              <td data-label="Propietario"><div class="table-person"><span class="avatar owner-avatar">{{initials(o.name)}}</span><b>{{o.name}}</b></div></td>
              <td data-label="Contacto"><span class="contact-text">{{o.email || 'Sin correo'}}</span><small class="contact-phone">{{o.phone}}</small></td>
              <td data-label="Mascotas"><span class="pet-count"><svg lucidePawPrint [size]="14"></svg> {{o.pets}}</span></td>
              <td data-label="Cliente desde">{{o.since}}</td>
              <td data-label="Acciones"><button class="row-action" aria-label="Ver detalle">•••</button></td>
            </tr>
          </tbody>
        </table>
        <div *ngIf="loading()" class="empty-state"><b>Cargando propietarios…</b></div>
        <div *ngIf="loadError()" class="empty-state"><b>No se pudo conectar con la base local</b><span>{{loadError()}}</span><button class="button button-outline" (click)="refresh()">Reintentar</button></div>
        <div *ngIf="!loading() && !loadError() && filtered().length===0" class="empty-state">
          <svg lucideUserRound [size]="24"></svg><b>Aún no hay propietarios</b><span>Registra el primero para comenzar.</span>
        </div>
      </div>
    </section>

    <div class="detail-backdrop" *ngIf="selected()" (click)="selected.set(null)">
      <aside class="detail-drawer" (click)="$event.stopPropagation()">
        <div class="drawer-top"><span class="eyebrow">FICHA DE PROPIETARIO</span><button class="icon-button" aria-label="Cerrar" (click)="selected.set(null)"><svg lucideX [size]="18"></svg></button></div>
        <div class="owner-profile"><span class="avatar owner-avatar large-avatar">{{initials(selected()!.name)}}</span><h2>{{selected()!.name}}</h2><span>Cliente desde {{selected()!.since}}</span></div>
        <div class="detail-block"><small>CORREO ELECTRÓNICO</small><b><svg lucideMail [size]="15"></svg> {{selected()!.email || 'No registrado'}}</b></div>
        <div class="detail-block"><small>TELÉFONO</small><b><svg lucidePhone [size]="15"></svg> {{selected()!.phone}}</b></div>
        <div class="detail-block"><small>MASCOTAS REGISTRADAS</small><b><svg lucidePawPrint [size]="15"></svg> {{selected()!.pets}} pacientes</b></div>
        <p class="detail-demo">Clínica local de demostración.</p>
        <button class="button button-primary full-width" (click)="selected.set(null)">Listo</button>
      </aside>
    </div>

    <div class="modal-backdrop" *ngIf="formOpen()" (click)="formOpen.set(false)">
      <section class="modal-card" (click)="$event.stopPropagation()">
        <button class="modal-close icon-button" aria-label="Cerrar" (click)="formOpen.set(false)"><svg lucideX [size]="18"></svg></button>
        <span class="eyebrow">NUEVO REGISTRO</span><h2>Registrar propietario</h2>
        <p class="muted">Se guardará en la base local de demostración.</p>
        <form [formGroup]="form" (ngSubmit)="save()">
          <label>Nombre completo<input formControlName="name" placeholder="Ej. Daniela López"><small class="field-error" *ngIf="form.controls.name.touched && form.controls.name.invalid">Ingresa al menos 3 caracteres.</small></label>
          <label>Correo electrónico <span class="muted">(opcional)</span><input type="email" formControlName="email" placeholder="nombre@correo.com"><small class="field-error" *ngIf="form.controls.email.touched && form.controls.email.invalid">Revisa el formato del correo.</small></label>
          <label>Teléfono<input formControlName="phone" placeholder="+593 99 000 0000"><small class="field-error" *ngIf="form.controls.phone.touched && form.controls.phone.invalid">Ingresa un teléfono de al menos 7 dígitos.</small></label>
          <div class="form-actions"><button type="button" class="button button-outline" (click)="formOpen.set(false)">Cancelar</button><button class="button button-primary" [disabled]="form.invalid || saving()">{{saving() ? 'Guardando…' : 'Guardar propietario'}}</button></div>
        </form>
      </section>
    </div>
    <div class="toast" *ngIf="notice()">{{notice()}} <button (click)="notice.set('')">×</button></div>
  `
})
export class OwnersComponent {
  private readonly data = inject(OwnersApiService);
  private readonly localClinics = inject(LocalClinicsService);
  private loadedClinicId: number | null = null;
  readonly query = signal('');
  readonly selected = signal<Owner | null>(null);
  readonly formOpen = signal(false);
  readonly notice = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly owners = this.data.owners;
  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.owners().filter(owner => `${owner.name} ${owner.email} ${owner.phone}`.toLowerCase().includes(q));
  });

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(3)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email] }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[+\d\s()-]{7,}$/)] })
  });

  constructor() {
    effect(() => {
      const clinicId = this.localClinics.activeClinicId();
      if (clinicId === null || clinicId === this.loadedClinicId) return;
      this.loadedClinicId = clinicId;
      this.selected.set(null);
      this.refresh();
    });
  }

  refresh(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.data.load().subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Comprueba que el backend esté iniciado y vuelve a intentar.');
      }
    });
  }

  initials(name: string): string {
    return name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase();
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.data.create({ fullName: value.name.trim(), phone: value.phone.trim(), email: value.email.trim() || null }).subscribe({
      next: () => {
        this.form.reset();
        this.formOpen.set(false);
        this.notice.set('Propietario guardado en la base local.');
        this.saving.set(false);
      },
      error: () => {
        this.notice.set('No se pudo guardar. Revisa los datos y que el backend siga activo.');
        this.saving.set(false);
      }
    });
  }
}
