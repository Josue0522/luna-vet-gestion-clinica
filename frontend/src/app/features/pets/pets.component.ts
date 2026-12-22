import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucidePawPrint as PawPrint, LucidePlus as Plus, LucideSearch as Search, LucideUpload as Upload, LucideX as X } from '@lucide/angular';
import { OwnersApiService } from '../../core/owners-api.service';
import { PatientImportRow, PatientImportSummary, PetsApiService } from '../../core/pets-api.service';
import { Pet } from '../../core/models';
import { LocalClinicsService } from '../../core/local-clinics.service';
import { normalizeCsvHeader, parseCsv } from '../../core/csv.utils';
import { DetailDialogDirective } from '../../core/detail-dialog.directive';

interface CsvPatientPreviewRow extends PatientImportRow {
  rowNumber: number;
  errors: string[];
}

@Component({
  selector: 'lv-pets',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, PawPrint, Plus, Search, Upload, X, DetailDialogDirective],
  template: `
    <div class="page-heading">
      <div><div class="eyebrow">Clínica local de demostración</div><h1>Mascotas</h1></div>
      <div class="page-heading-actions">
        <button *ngIf="localClinics.isAdmin()" type="button" class="button button-outline" (click)="openImport()"><svg lucideUpload [size]="16"></svg> Importar CSV</button>
        <button *ngIf="localClinics.canManageAgenda()" type="button" class="button button-primary" (click)="openForm()"><svg lucidePlus [size]="17"></svg> Nueva mascota</button>
      </div>
    </div>

    <section class="panel directory-panel">
      <div class="directory-toolbar">
        <div><h2>{{filtered().length}} {{filtered().length === 1 ? 'paciente' : 'pacientes'}}</h2></div>
        <label class="search-box"><svg lucideSearch [size]="17"></svg><input #petSearch aria-label="Buscar mascota" placeholder="Mascota, especie o propietario" [ngModel]="query()" (ngModelChange)="query.set($event)"></label>
      </div>
      <div class="pet-list" aria-label="Directorio de mascotas">
        <div class="pet-list-head" aria-hidden="true"><span>Mascota y propietario</span><span>Especie</span><span>Raza</span><span>Edad</span><span></span></div>
        <button #petRow type="button" class="pet-row" *ngFor="let pet of filtered()" aria-haspopup="dialog" (click)="openDetails(pet, petRow)" [attr.aria-label]="'Abrir ficha de '+pet.name">
          <span class="pet-row-identity"><span class="pet-portrait" [class]="'pet-portrait '+pet.color">{{pet.initials}}</span><span><strong>{{pet.name}}</strong><small>{{pet.owner}}</small></span></span>
          <span class="pet-row-species">{{pet.species}}</span><span class="pet-row-breed">{{pet.breed}}</span><span class="pet-row-age">{{pet.age}}</span><span class="pet-row-open">Ver ficha</span>
        </button>
        <div *ngIf="loading()" class="empty-state"><b>Cargando mascotas…</b></div>
        <div *ngIf="loadError()" class="empty-state"><b>No se pudo conectar con la base local</b><span>{{loadError()}}</span><button class="button button-outline" (click)="refresh()">Reintentar</button></div>
        <div *ngIf="!loading() && !loadError() && filtered().length===0" class="empty-state"><svg lucidePawPrint [size]="24"></svg><b>Aún no hay mascotas</b><span *ngIf="localClinics.canManageAgenda()">Registra un propietario y luego su paciente.</span></div>
      </div>
    </section>

    <dialog class="detail-drawer detail-record-dialog" aria-labelledby="pet-detail-title" [lvDetailDialog]="selected() !== null" [focusFallback]="petSearch" (dismiss)="selected.set(null)">
      <ng-container *ngIf="selected() as pet">
        <div class="drawer-top"><span class="eyebrow">FICHA DE PACIENTE</span><button type="button" class="icon-button" autofocus aria-label="Cerrar" (click)="selected.set(null)"><svg lucideX [size]="18"></svg></button></div>
        <div class="pet-profile"><span class="pet-portrait large-portrait" [class]="'pet-portrait large-portrait '+pet.color">{{pet.initials}}</span><span class="species-tag">{{pet.species}}</span><h2 id="pet-detail-title">{{pet.name}}</h2><p>{{pet.breed}} · {{pet.age}}</p></div>
        <div class="detail-block"><small>PROPIETARIO</small><b>{{pet.owner}}</b></div>
        <div class="detail-block"><small>ESPECIE Y RAZA</small><b>{{pet.species}} · {{pet.breed}}</b></div>
        <div class="detail-block"><small>EDAD</small><b>{{pet.age}}</b></div>
        <p class="detail-demo">Clínica local de demostración. El historial clínico se implementará en otro módulo.</p>
        <button type="button" class="button button-primary full-width" (click)="selected.set(null)">Cerrar ficha</button>
      </ng-container>
    </dialog>

    <div class="modal-backdrop" *ngIf="formOpen() && localClinics.canManageAgenda()" (click)="formOpen.set(false)">
      <section class="modal-card" (click)="$event.stopPropagation()">
        <button class="modal-close icon-button" aria-label="Cerrar" (click)="formOpen.set(false)"><svg lucideX [size]="18"></svg></button>
        <span class="eyebrow">NUEVO PACIENTE</span><h2>Registrar mascota</h2><p class="muted">Se guardará en la base local de demostración.</p>
        <form [formGroup]="form" (ngSubmit)="save()">
          <label>Nombre<input formControlName="name" placeholder="Ej. Copito"><small class="field-error" *ngIf="form.controls.name.touched && form.controls.name.invalid">El nombre es obligatorio.</small></label>
          <div class="form-two">
            <label>Especie <span class="muted">(opcional)</span><select formControlName="species"><option value="">No especificada</option><option>Perro</option><option>Gato</option><option>Ave</option><option>Otro</option></select></label>
            <label>Raza<input formControlName="breed" placeholder="Mestizo"><small class="field-error" *ngIf="form.controls.breed.touched && form.controls.breed.invalid">Si no se conoce, escribe Mestizo.</small></label>
          </div>
          <label>Propietario<select formControlName="ownerId"><option [ngValue]="null">Seleccionar propietario</option><option *ngFor="let owner of owners()" [ngValue]="owner.id">{{owner.name}}</option></select><small class="field-error" *ngIf="form.controls.ownerId.touched && form.controls.ownerId.invalid">Selecciona primero un propietario registrado.</small></label>
          <div class="form-actions"><button type="button" class="button button-outline" (click)="formOpen.set(false)">Cancelar</button><button class="button button-primary" [disabled]="form.invalid || saving()">{{saving() ? 'Guardando…' : 'Guardar mascota'}}</button></div>
        </form>
      </section>
    </div>
    <div class="modal-backdrop" *ngIf="importOpen() && localClinics.isAdmin()" (click)="closeImport()">
      <section class="modal-card import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title" (click)="$event.stopPropagation()">
        <button type="button" class="modal-close icon-button" aria-label="Cerrar" (click)="closeImport()"><svg lucideX [size]="18"></svg></button>
        <span class="eyebrow">IMPORTACIÓN DE DEMOSTRACIÓN</span>
        <h2 id="import-title">Importar propietarios y mascotas</h2>
        <p class="muted">Sube un CSV con una fila por mascota. Los propietarios repetidos se agrupan por nombre y teléfono.</p>
        <div class="import-toolbar">
          <button type="button" class="button button-outline" (click)="csvInput.click()"><svg lucideUpload [size]="16"></svg> Seleccionar archivo CSV</button>
          <input #csvInput class="sr-only" type="file" accept=".csv,text/csv" (change)="readCsv($event)">
          <a class="import-template-link" href="/assets/templates/luna-vet-pacientes.csv" download>Descargar plantilla</a>
        </div>
        <p class="import-filename" *ngIf="importFilename()">Archivo: <b>{{importFilename()}}</b></p>
        <p class="field-error" *ngIf="importError()" role="alert">{{importError()}}</p>
        <div class="import-warning" *ngIf="ignoredAppointmentFields().length">
          El archivo también contiene {{ignoredAppointmentFields().join(' y ')}}. Esta importación guarda propietarios y mascotas; esas columnas no se importarán como citas.
        </div>
        <p class="import-summary" *ngIf="importRows().length" role="status">
          {{validImportRows().length}} {{validImportRows().length === 1 ? 'fila lista' : 'filas listas'}} · {{invalidImportCount()}} por corregir.
        </p>
        <p class="import-warning" *ngIf="invalidImportCount()">Las filas con errores se omitirán. Corrige el CSV y vuelve a seleccionarlo si quieres incluirlas.</p>
        <button *ngIf="invalidImportCount() && validImportRows().length" type="button" class="text-button csv-review-toggle" (click)="showAllImportRows.set(!showAllImportRows())">
          {{showAllImportRows() ? 'Mostrar solo las filas por revisar' : 'Mostrar todas las filas'}}
        </button>
        <div class="import-preview" *ngIf="importRows().length" aria-label="Vista previa del archivo">
          <article class="import-preview-row" *ngFor="let row of visibleImportRows()" [class.import-row-invalid]="row.errors.length > 0">
            <div class="import-preview-owner"><b>{{row.ownerName || 'Propietario sin nombre'}}</b><small>{{row.phone || 'Sin teléfono'}} <span *ngIf="row.email">· {{row.email}}</span></small></div>
            <div class="import-preview-pet"><b>{{row.petName || 'Mascota sin nombre'}}</b><small>{{row.species || 'Especie no especificada'}} · {{row.breed || 'Mestizo'}}</small></div>
            <small class="import-row-error" *ngIf="row.errors.length">Fila {{row.rowNumber}}: {{row.errors.join(' ')}}</small>
          </article>
        </div>
        <p class="clinic-demo-disclaimer">Destino: {{localClinics.activeClinic()?.name || 'clínica activa'}}. Si falta la raza, se usará «Mestizo».</p>
        <div class="form-actions">
          <button type="button" class="button button-outline" [disabled]="importing()" (click)="closeImport()">Cerrar</button>
          <button type="button" class="button button-primary" [disabled]="validImportRows().length === 0 || importing()" (click)="confirmImport()">
            {{importing() ? 'Importando…' : 'Importar ' + validImportRows().length + (validImportRows().length === 1 ? ' fila válida' : ' filas válidas')}}
          </button>
        </div>
      </section>
    </div>
    <div class="toast" *ngIf="notice()">{{notice()}} <button (click)="notice.set('')">×</button></div>
  `
})
export class PetsComponent {
  private readonly petData = inject(PetsApiService);
  private readonly ownerData = inject(OwnersApiService);
  readonly localClinics = inject(LocalClinicsService);
  private loadedClinicId: number | null = null;
  readonly query = signal('');
  readonly selected = signal<Pet | null>(null);
  readonly formOpen = signal(false);
  readonly importOpen = signal(false);
  readonly importFilename = signal('');
  readonly importError = signal('');
  readonly importRows = signal<CsvPatientPreviewRow[]>([]);
  readonly showAllImportRows = signal(false);
  readonly ignoredAppointmentFields = signal<string[]>([]);
  readonly importing = signal(false);
  readonly notice = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly owners = this.ownerData.owners;
  readonly pets = this.petData.pets;
  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.pets().filter(pet => `${pet.name} ${pet.species} ${pet.breed} ${pet.owner}`.toLowerCase().includes(q));
  });
  readonly validImportRows = computed(() => this.importRows().filter(row => row.errors.length === 0));
  readonly invalidImportCount = computed(() => this.importRows().filter(row => row.errors.length > 0).length);
  readonly visibleImportRows = computed(() => {
    const rows = this.importRows();
    return this.invalidImportCount() && !this.showAllImportRows() ? rows.filter(row => row.errors.length) : rows;
  });

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2)] }),
    species: new FormControl('', { nonNullable: true }),
    breed: new FormControl('Mestizo', { nonNullable: true, validators: [Validators.required] }),
    ownerId: new FormControl<number | null>(null, { validators: [Validators.required] })
  });

  constructor() {
    effect(() => {
      const clinicId = this.localClinics.activeClinicId();
      if (clinicId === null || clinicId === this.loadedClinicId) return;
      this.loadedClinicId = clinicId;
      this.selected.set(null);
      this.formOpen.set(false);
      this.importOpen.set(false);
      this.refresh();
      this.ownerData.load().subscribe({
        error: () => this.loadError.set('No se pudieron cargar los propietarios para el formulario.')
      });
    });
  }

  openDetails(pet: Pet, trigger: HTMLElement): void {
    trigger.focus();
    this.selected.set(pet);
  }

  refresh(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.petData.load().subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Comprueba que el backend esté iniciado y vuelve a intentar.');
      }
    });
  }

  openForm(): void {
    this.formOpen.set(true);
    if (this.owners().length === 0) {
      this.ownerData.load().subscribe({ error: () => this.notice.set('No se pudieron cargar los propietarios.') });
    }
  }

  openImport(): void {
    this.showAllImportRows.set(false);
    this.importFilename.set('');
    this.importError.set('');
    this.importRows.set([]);
    this.ignoredAppointmentFields.set([]);
    this.importOpen.set(true);
  }

  closeImport(): void {
    if (this.importing()) return;
    this.importOpen.set(false);
  }

  readCsv(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.showAllImportRows.set(false);

    this.importFilename.set(file.name);
    this.importError.set('');
    this.importRows.set([]);
    this.ignoredAppointmentFields.set([]);
    if (file.size > 5 * 1024 * 1024) {
      this.importError.set('El archivo supera el límite local de 5 MB. Guarda solo las columnas necesarias como CSV.');
      input.value = '';
      return;
    }
    file.text().then(text => this.prepareCsvPreview(text)).catch(() => {
      this.importError.set('No se pudo leer el archivo. Guarda la hoja como CSV UTF-8 e inténtalo otra vez.');
    });
    input.value = '';
  }

  confirmImport(): void {
    const rows = this.validImportRows().map(({ ownerName, phone, email, petName, species, breed }) => ({
      ownerName,
      phone,
      email,
      petName,
      species,
      breed
    }));
    if (rows.length === 0 || this.importing()) return;

    this.importing.set(true);
    this.petData.importPatients(rows).subscribe({
      next: (summary: PatientImportSummary) => {
        this.importing.set(false);
        this.importOpen.set(false);
        this.refresh();
        this.ownerData.load().subscribe({ error: () => undefined });
        this.notice.set(`Importación lista: ${summary.ownersCreated} propietarios y ${summary.petsCreated} mascotas. ${summary.duplicatesSkipped} duplicados omitidos.`);
      },
      error: () => {
        this.importing.set(false);
        this.importError.set('No se completó la importación. Revisa que la clínica de prueba y el backend sigan activos.');
      }
    });
  }

  private prepareCsvPreview(content: string): void {
    const records = parseCsv(content);
    if (records.length < 2) {
      this.importError.set('El CSV debe incluir una fila de encabezados y al menos una fila de datos.');
      return;
    }

    const headers = records[0].map(normalizeCsvHeader);
    const column = (aliases: string[]) => headers.findIndex(header => aliases.includes(header));
    const columns = {
      ownerName: column(['propietario', 'nombrepropietario', 'nombredelpropietario', 'tutor', 'nombretutor', 'dueno', 'nombredeldueno', 'owner', 'ownername']),
      phone: column(['telefono', 'numerodetelefono', 'telefonocontacto', 'celular', 'phone', 'tel']),
      email: column(['correo', 'correoelectronico', 'correoelectronicodelpropietario', 'email']),
      petName: column(['mascota', 'nombremascota', 'nombredelamascota', 'paciente', 'pet', 'petname']),
      species: column(['especie', 'species']),
      breed: column(['raza', 'breed']),
      date: headers.findIndex(header => ['fecha', 'fechacita', 'date', 'appointmentdate'].includes(header) || header.startsWith('fecha')),
      time: headers.findIndex(header => ['hora', 'horacita', 'time', 'appointmenttime'].includes(header) || header.startsWith('hora'))
    };

    const missing = [
      columns.ownerName < 0 ? 'propietario' : '',
      columns.phone < 0 ? 'teléfono' : '',
      columns.petName < 0 ? 'mascota' : ''
    ].filter(Boolean);
    if (missing.length) {
      this.importError.set(`Faltan columnas obligatorias: ${missing.join(', ')}. Descarga la plantilla para ver el formato.`);
      return;
    }

    const ignored = [columns.date >= 0 ? 'fecha' : '', columns.time >= 0 ? 'hora' : ''].filter(Boolean);
    this.ignoredAppointmentFields.set(ignored);

    const previews: CsvPatientPreviewRow[] = records.slice(1)
      .map((cells, index) => {
        const value = (columnIndex: number) => columnIndex < 0 ? '' : (cells[columnIndex] ?? '').trim();
        const ownerName = value(columns.ownerName);
        const phone = value(columns.phone);
        const email = value(columns.email);
        const petName = value(columns.petName);
        const species = value(columns.species);
        const breed = value(columns.breed) || 'Mestizo';
        const errors: string[] = [];
        if (!ownerName) errors.push('Falta el propietario.');
        else if (ownerName.length > 180) errors.push('El propietario supera 180 caracteres.');
        if (!phone) errors.push('Falta el teléfono.');
        else if (!/^[+\d\s()-]{7,}$/.test(phone)) errors.push('Revisa el formato del teléfono.');
        else if (phone.length > 40) errors.push('El teléfono supera 40 caracteres.');
        if (!petName) errors.push('Falta la mascota.');
        else if (petName.length > 120) errors.push('El nombre de la mascota supera 120 caracteres.');
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Revisa el correo.');
        if (email.length > 254) errors.push('El correo supera 254 caracteres.');
        if (species.length > 50) errors.push('La especie supera 50 caracteres.');
        if (breed.length > 100) errors.push('La raza supera 100 caracteres.');
        return { rowNumber: index + 2, ownerName, phone, email: email || null, petName, species: species || null, breed, errors };
      })
      .filter(row => row.ownerName || row.phone || row.petName || row.email || row.species || row.breed !== 'Mestizo');

    if (previews.length === 0) {
      this.importError.set('No se encontraron filas con datos para importar.');
      return;
    }
    if (previews.length > 1000) {
      this.importError.set('Por ahora se pueden importar hasta 1000 filas por archivo. Divide el CSV en partes más pequeñas.');
      return;
    }
    this.importRows.set(previews);
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    const value = this.form.getRawValue();
    if (value.ownerId === null) return;
    this.saving.set(true);
    this.petData.create({
      name: value.name.trim(),
      species: value.species.trim() || null,
      breed: value.breed.trim() || 'Mestizo',
      birthDate: null,
      ownerId: value.ownerId
    }).subscribe({
      next: () => {
        this.form.reset({ name: '', species: '', breed: 'Mestizo', ownerId: null });
        this.formOpen.set(false);
        this.notice.set('Mascota guardada en la base local.');
        this.saving.set(false);
      },
      error: () => {
        this.notice.set('No se pudo guardar. Revisa que el propietario siga registrado y el backend activo.');
        this.saving.set(false);
      }
    });
  }
}

