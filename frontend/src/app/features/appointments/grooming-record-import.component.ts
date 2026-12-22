import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Injector, OnDestroy, afterNextRender, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideAlertCircle as AlertCircle,
  LucideCheck as Check,
  LucideFileImage as FileImage,
  LucidePlus as Plus,
  LucideSparkles as Sparkles,
  LucideTrash2 as Trash,
  LucideUpload as Upload,
  LucideX as X,
} from '@lucide/angular';
import { GroomingAiExtractionRow, GroomingImportApiService, GroomingImportRow, GroomingImportSummary } from '../../core/grooming-import-api.service';
import { LocalClinicsService } from '../../core/local-clinics.service';
import { normalizeCsvHeader, parseCsv } from '../../core/csv.utils';
import { firstValueFrom } from 'rxjs';

interface GroomingDraftRow {
  sourceClinic: string;
  date: string;
  turn: string;
  petName: string;
  species: string;
  breed: string;
  ownerName: string;
  phone: string;
  email: string;
  appointmentTime: string;
  bath: boolean;
  grooming: boolean;
  serviceName: string;
  price: string;
  observations: string;
  reviewFlags: string[];
  sourceLabel: string;
}

interface ImagePreview {
  file: File;
  url: string;
}

type GroomingFieldKey = keyof Pick<GroomingDraftRow,
  'sourceClinic' | 'date' | 'turn' | 'petName' | 'species' | 'breed' | 'ownerName' | 'phone' | 'email'
  | 'appointmentTime' | 'serviceName' | 'price' | 'observations'>;

@Component({
  selector: 'lv-grooming-record-import',
  standalone: true,
  imports: [CommonModule, FormsModule, AlertCircle, Check, FileImage, Plus, Sparkles, Trash, Upload, X],
  template: `
    <div class="modal-backdrop record-import-backdrop" (click)="close()">
      <section class="modal-card record-import-modal" role="dialog" aria-modal="true" aria-labelledby="record-import-title" (click)="$event.stopPropagation()">
        <button type="button" class="modal-close icon-button" aria-label="Cerrar importación" (click)="close()"><svg lucideX [size]="18"></svg></button>
        <div class="record-import-heading">
          <span class="record-import-icon"><svg lucideFileImage [size]="20"></svg></span>
          <div>
            <h2 id="record-import-title">Importar citas</h2>
          </div>
        </div>

        <div class="record-import-demo-note">
          <svg lucideAlertCircle [size]="17"></svg>
          <span>Usa solo datos ficticios o anonimizados.</span>
        </div>

        <div class="record-import-body">
          <section class="record-csv-section">
            <div class="record-section-heading">
              <h3>Importar desde CSV</h3>
              <div class="record-csv-actions">
                <label class="button button-outline record-upload-button">
                  <svg lucideUpload [size]="15"></svg> Seleccionar CSV
                  <input class="sr-only" type="file" accept=".csv,text/csv" multiple (change)="selectCsv($event)">
                </label>
                <a class="button button-outline record-template-link" href="/assets/templates/luna-vet-citas.csv" download>Descargar plantilla</a>
              </div>
            </div>
            <p class="record-csv-filename" *ngIf="csvFileName()">Archivo(s): <b>{{csvFileName()}}</b></p>
            <p class="record-csv-hint" *ngIf="!csvFileName()">Si seleccionas varios archivos, cada uno debe incluir la columna <code>clinica</code>.</p>
            <details class="record-csv-hint">
              <summary>Cómo se leen la hora y el turno</summary>
              <p>En las fichas de peluquería, «Hora retiro» se guarda como hora de la cita. El turno se guarda por separado.</p>
            </details>
            <p class="record-ocr-error field-error" *ngIf="csvError()" role="alert">{{csvError()}}</p>
            <div class="record-clinic-routing" *ngIf="sourceClinicNames().length">
              <div class="record-clinic-routing-heading">
                <b>Clínica de destino</b>
              </div>
              <label class="record-clinic-route" *ngFor="let source of sourceClinicNames(); let index = index">
                <span><b>{{source}}</b><small>{{rowsForSource(source)}} cita(s)</small></span>
                <select [ngModel]="targetClinicId(source)" (ngModelChange)="setTargetClinic(source, $event)" [attr.data-import-route]="index" [name]="'clinic-target-' + index">
                  <option [ngValue]="null">Selecciona destino…</option>
                  <option *ngFor="let clinic of clinicOptions()" [ngValue]="clinic.id">{{clinic.name}}</option>
                </select>
              </label>
              <p class="record-clinic-route-error" *ngFor="let issue of routingIssues()">{{issue}}</p>
            </div>
          </section>

          <details class="record-photo-section">
            <summary>Leer fotos con IA local</summary>
            <div class="record-section-heading">
              <p>Para fichas de peluquería. Revisa el borrador antes de guardarlo.</p>
              <label class="button button-outline record-upload-button">
                <svg lucideUpload [size]="15"></svg> Seleccionar fotos
                <input class="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple (change)="selectImages($event)">
              </label>
            </div>
            <div class="record-photo-list" *ngIf="images().length">
              <div class="record-photo-item" *ngFor="let image of images(); let index = index" [class.record-photo-item-active]="selectedImageIndex() === index">
                <button type="button" class="record-photo-select" [attr.aria-pressed]="selectedImageIndex() === index" (click)="selectImage(index)">
                  <img [src]="image.url" [alt]="'Vista previa de ficha ' + (index + 1)">
                  <span>{{image.file.name}}</span>
                </button>
                <button type="button" class="icon-button record-photo-remove" [attr.aria-label]="'Quitar ' + image.file.name" (click)="removeImage(index)"><svg lucideX [size]="15"></svg></button>
              </div>
            </div>
            <div class="record-photo-view" *ngIf="images().length">
              <img [src]="images()[selectedImageIndex()]?.url" [alt]="'Ficha seleccionada: ' + (images()[selectedImageIndex()]?.file?.name || '')">
            </div>
            <div class="record-ai-privacy-note">
              Las fotos se procesan con Ollama y el modelo Qwen3-VL instalado localmente; no se envían a OpenAI, Google ni a un proveedor externo. La descarga inicial del modelo ocupa unos 6,2 GB y el análisis depende del equipo. Esta pantalla sigue en modo local de demostración; no importes datos reales hasta completar y validar el despliegue de producción.
            </div>
            <label class="record-import-confirm record-ai-consent"><input type="checkbox" [(ngModel)]="aiConsent" name="aiConsent"> Confirmo que quiero analizar estas fotos con el modelo local de Ollama.</label>
            <div class="record-ai-actions">
              <button type="button" class="button button-primary" [disabled]="!images().length || !aiConsent || reading()" (click)="analyzeWithAi()">
                <svg lucideSparkles [size]="16"></svg> {{reading() ? 'Analizando con Qwen3-VL…' : 'Analizar con IA'}}
              </button>
            </div>
            <div class="record-ocr-error field-error" *ngIf="aiError()" role="alert">{{aiError()}}</div>
          </details>

          <section class="record-rows-section">
            <div class="record-section-heading">
              <div><h3>Revisar filas</h3><p *ngIf="csvFileName(); else manualReview" role="status">{{rows().length}} {{rows().length === 1 ? 'fila' : 'filas'}} · {{reviewCount()}} por revisar</p>
                <ng-template #manualReview><p>{{rows().length}} {{rows().length === 1 ? 'fila' : 'filas'}} para revisar</p></ng-template>
              </div>
              <button type="button" class="button button-outline record-add-row" [disabled]="rows().length >= 1000" (click)="addRow()"><svg lucidePlus [size]="15"></svg> Añadir fila</button>
            </div>
            <button type="button" *ngIf="csvFileName() && reviewCount() && reviewCount() < rows().length"
              class="text-button csv-review-toggle" (click)="showAllRows.set(!showAllRows())">
              {{showAllRows() ? 'Mostrar solo las filas por revisar' : 'Mostrar todas las filas'}}
            </button>
            <div class="record-row-list">
              <article class="record-row-card" *ngFor="let entry of visibleReviewRows(); trackBy: trackReviewRow">
                @let row = entry.row;
                @let index = entry.index;
                <div class="record-row-title">
                  <b>{{row.sourceLabel || ('Registro ' + (entry.index + 1))}}</b>
                  <span>{{row.date || 'Fecha pendiente'}}<ng-container *ngIf="row.appointmentTime"> · {{row.appointmentTime}}</ng-container><ng-container *ngIf="row.petName"> · {{row.petName}}</ng-container></span>
                  <button *ngIf="csvFileName()" type="button" class="text-button" [attr.aria-expanded]="expandedRow() === entry.index" [attr.aria-label]="'Editar fila ' + (entry.index + 1)" (click)="toggleRow(entry.index)">{{expandedRow() === entry.index ? 'Ocultar campos' : 'Editar fila'}}</button>
                  <button type="button" class="icon-button record-remove-row" [disabled]="rows().length === 1" [attr.aria-label]="'Eliminar registro ' + (entry.index + 1)" (click)="removeRow(entry.index)"><svg lucideTrash2 [size]="16"></svg></button>
                </div>
                <div class="record-ai-row-note" *ngIf="row.reviewFlags.length"><b>Campos que requieren revisión:</b> {{row.reviewFlags.join(', ')}}</div>
                <ng-container *ngIf="!csvFileName() || expandedRow() === entry.index">
                <div class="record-field-grid">
                  <label>Clínica de origen<input [ngModel]="row.sourceClinic" (ngModelChange)="setRowSource(index, $event)" (blur)="onFieldBlur(index, 'sourceClinic')" [attr.data-import-field]="index + ':sourceClinic'" [name]="'source-clinic-' + index" maxlength="160" required></label>
                  <label>Fecha<input type="date" [(ngModel)]="row.date" (blur)="onFieldBlur(index, 'date')" [attr.data-import-field]="index + ':date'" [name]="'date-' + index" required></label>
                  <label>Turno<input type="number" min="1" step="1" [ngModel]="row.turn" (ngModelChange)="setNumberField(row, 'turn', $event)" (blur)="onFieldBlur(index, 'turn')" [attr.data-import-field]="index + ':turn'" [name]="'turn-' + index" placeholder="N.º de turno"></label>
                  <label>Hora de la cita<input type="time" [(ngModel)]="row.appointmentTime" (blur)="onFieldBlur(index, 'appointmentTime')" [attr.data-import-field]="index + ':appointmentTime'" [name]="'time-' + index"></label>
                  <label>Mascota<input type="text" maxlength="120" [(ngModel)]="row.petName" (blur)="onFieldBlur(index, 'petName')" [attr.data-import-field]="index + ':petName'" [name]="'pet-' + index" required></label>
                  <label>Especie<input type="text" maxlength="50" [(ngModel)]="row.species" (blur)="onFieldBlur(index, 'species')" [attr.data-import-field]="index + ':species'" [name]="'species-' + index" placeholder="Perro, gato… si consta"></label>
                  <label>Raza<input type="text" maxlength="100" [(ngModel)]="row.breed" (blur)="onFieldBlur(index, 'breed')" [attr.data-import-field]="index + ':breed'" [name]="'breed-' + index" placeholder="Si consta en la ficha"></label>
                  <label>Propietario<input type="text" maxlength="180" [(ngModel)]="row.ownerName" (blur)="onFieldBlur(index, 'ownerName')" [attr.data-import-field]="index + ':ownerName'" [name]="'owner-' + index" required></label>
                  <label>Teléfono<input type="tel" maxlength="40" [(ngModel)]="row.phone" (blur)="onFieldBlur(index, 'phone')" [attr.data-import-field]="index + ':phone'" [name]="'phone-' + index" required></label>
                  <label>Correo (opcional)<input type="email" maxlength="254" [(ngModel)]="row.email" (blur)="onFieldBlur(index, 'email')" [attr.data-import-field]="index + ':email'" [name]="'email-' + index"></label>
                  <div class="record-service-fields">
                    <span>Servicios</span>
                    <label class="record-check"><input type="checkbox" [(ngModel)]="row.bath" [name]="'bath-' + index"> Baño</label>
                    <label class="record-check"><input type="checkbox" [(ngModel)]="row.grooming" [name]="'grooming-' + index"> Peluquería</label>
                  </div>
                  <label>Motivo o servicio<input type="text" maxlength="160" [(ngModel)]="row.serviceName" (blur)="onFieldBlur(index, 'serviceName')" [attr.data-import-field]="index + ':serviceName'" [name]="'service-' + index" placeholder="Consulta general, corte…"></label>
                  <label>Valor (USD)<input type="number" min="0" step="0.01" [ngModel]="row.price" (ngModelChange)="setNumberField(row, 'price', $event)" (blur)="onFieldBlur(index, 'price')" [attr.data-import-field]="index + ':price'" [name]="'price-' + index" placeholder="0.00"></label>
                  <label class="record-observations">Observaciones<textarea rows="2" maxlength="2000" [(ngModel)]="row.observations" (blur)="onFieldBlur(index, 'observations')" [attr.data-import-field]="index + ':observations'" [name]="'observations-' + index"></textarea></label>
                </div>
                </ng-container>
                <p class="record-csv-row-issues" *ngIf="entry.issues.length">{{entry.issues.join(' ')}}</p>
              </article>
            </div>
          </section>

          <label class="record-import-confirm"><input type="checkbox" [(ngModel)]="demoConfirmed" (ngModelChange)="onConfirmationChange()" data-import-confirm="demo" name="demoConfirmed"> Confirmo que son datos ficticios o anonimizados para una prueba local.</label>
          <label class="record-import-confirm"><input type="checkbox" [(ngModel)]="reviewConfirmed" (ngModelChange)="onConfirmationChange()" data-import-confirm="review" name="reviewConfirmed"> Confirmo que revisé y corregí las filas antes de importarlas.</label>
          <p class="field-error" *ngIf="saveError()" role="alert">{{saveError()}}</p>
          <div class="record-import-summary" [class.record-import-summary-partial]="partialImport()" *ngIf="summary()" role="status">
            <svg *ngIf="!partialImport()" lucideCheck [size]="17"></svg>
            <svg *ngIf="partialImport()" lucideAlertCircle [size]="17"></svg>
            <span *ngIf="!partialImport()">Importación completada: {{summary()?.appointmentsCreated}} cita(s), {{summary()?.petsCreated}} mascota(s) y {{summary()?.ownersCreated}} propietario(s) nuevos. {{summary()?.duplicatesSkipped}} duplicado(s) omitido(s).</span>
            <span *ngIf="partialImport()">Importación parcial: {{summary()?.appointmentsCreated}} cita(s), {{summary()?.petsCreated}} mascota(s) y {{summary()?.ownersCreated}} propietario(s) nuevos. Revisa el mensaje antes de volver a intentarlo.</span>
          </div>
        </div>

        <div class="record-import-footer">
          <span>Las citas pasadas quedarán completadas; las de hoy y futuras, pendientes.</span>
          <div>
            <button type="button" class="button button-outline" [disabled]="saving()" (click)="close()">Cancelar</button>
            <button type="button" class="button button-primary" [disabled]="saving() || importFinished()" (click)="save()">{{saving() ? 'Guardando…' : importFinished() ? 'Importación guardada' : 'Revisar e importar'}}</button>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class GroomingRecordImportComponent implements OnDestroy {
  private readonly importer = inject(GroomingImportApiService);
  private readonly clinics = inject(LocalClinicsService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private guidedCorrection = false;
  private guidedField: { rowIndex: number; key: GroomingFieldKey } | null = null;
  private guidedRouteIndex: number | null = null;

  readonly closed = output<void>();
  readonly imported = output<GroomingImportSummary>();
  readonly clinicName = () => this.clinics.activeClinic()?.name ?? 'la clínica activa';
  readonly clinicOptions = computed(() => this.clinics.clinics().filter(clinic => clinic.role === 'CLINIC_ADMIN'));
  readonly images = signal<ImagePreview[]>([]);
  readonly selectedImageIndex = signal(0);
  readonly rows = signal<GroomingDraftRow[]>([emptyRow()]);
  readonly showAllRows = signal(false);
  readonly expandedRow = signal<number | null>(null);
  private readonly reviewVersion = signal(0);
  private readonly reviewRows = computed(() => {
    this.reviewVersion();
    return this.rows().map((row, index) => ({ row, index, issues: this.rowIssues(row) }));
  });
  readonly reviewCount = computed(() => this.reviewRows().filter(entry => entry.issues.length || entry.row.reviewFlags.length).length);
  readonly visibleReviewRows = computed(() => {
    const rows = this.reviewRows();
    if (!this.csvFileName() || !this.reviewCount() || this.showAllRows()) return rows;
    return rows.filter(entry => entry.index === this.expandedRow() || entry.issues.length || entry.row.reviewFlags.length);
  });
  readonly trackReviewRow = (_: number, entry: { index: number }) => entry.index;
  readonly sourceClinicNames = computed(() => {
    const sources = new Map<string, string>();
    for (const row of this.rows()) {
      const source = row.sourceClinic.trim().replace(/\s+/g, ' ');
      if (source && !sources.has(clinicKey(source))) sources.set(clinicKey(source), source);
    }
    return [...sources.values()].sort((left, right) => left.localeCompare(right, 'es-EC'));
  });
  readonly clinicRoutes = signal<Record<string, number | null>>({});
  readonly routingIssues = computed(() => {
    const sources = this.sourceClinicNames();
    const issues: string[] = [];
    if (sources.length && !this.clinicOptions().length) issues.push('No hay clínicas disponibles para asignar destinos.');
    const missing = sources.filter(source => this.targetClinicId(source) === null);
    if (missing.length) issues.push(`Asigna un destino a: ${missing.join(', ')}.`);
    const unavailable = sources.filter(source => {
      const id = this.targetClinicId(source);
      return id !== null && !this.clinicOptions().some(clinic => clinic.id === id);
    });
    if (unavailable.length) issues.push(`El destino ya no está disponible para: ${unavailable.join(', ')}.`);
    const targetIds = sources.map(source => this.targetClinicId(source)).filter((id): id is number => id !== null);
    if (new Set(targetIds).size !== targetIds.length) issues.push('Cada clínica de origen debe tener un destino distinto para mantener separados sus datos.');
    return issues;
  });
  readonly reading = signal(false);
  readonly aiError = signal('');
  readonly saveError = signal('');
  readonly saving = signal(false);
  readonly summary = signal<GroomingImportSummary | null>(null);
  readonly importFinished = signal(false);
  readonly csvFileName = signal('');
  readonly csvError = signal('');
  readonly partialImport = signal(false);
  aiConsent = false;
  reviewConfirmed = false;
  demoConfirmed = false;

  selectImages(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const remaining = Math.max(0, 10 - this.images().length);
    const currentSize = this.images().reduce((total, image) => total + image.file.size, 0);
    const accepted: File[] = [];
    let acceptedSize = 0;
    for (const file of files) {
      if (accepted.length >= remaining) break;
      const validType = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
      const validSize = file.size <= 10 * 1024 * 1024 && currentSize + acceptedSize + file.size <= 12 * 1024 * 1024;
      if (validType && validSize) {
        accepted.push(file);
        acceptedSize += file.size;
      }
    }
    if (accepted.length !== files.length) {
      this.aiError.set('Selecciona hasta 10 imágenes JPG, PNG o WebP: máximo 10 MB por foto y 12 MB en total.');
    } else {
      this.aiError.set('');
    }
    this.images.update(current => [...current, ...accepted.map(file => ({ file, url: URL.createObjectURL(file) }))]);
    if (accepted.length) this.selectedImageIndex.set(this.images().length - 1);
    if (accepted.length) {
      this.aiConsent = false;
    }
  }

  selectImage(index: number): void {
    this.selectedImageIndex.set(index);
  }

  removeImage(index: number): void {
    const image = this.images()[index];
    if (image) URL.revokeObjectURL(image.url);
    const nextImages = this.images().filter((_, itemIndex) => itemIndex !== index);
    this.images.set(nextImages);
    this.selectedImageIndex.set(Math.max(0, Math.min(this.selectedImageIndex() > index ? this.selectedImageIndex() - 1 : this.selectedImageIndex(), nextImages.length - 1)));
    this.aiConsent = false;
  }

  addRow(): void {
    if (this.rows().length >= 1000) return;
    this.expandedRow.set(this.rows().length);
    this.rows.update(items => [...items, emptyRow(this.clinicName())]);
    this.refreshClinicRoutes();
    this.saveError.set('');
  }

  removeRow(index: number): void {
    this.expandedRow.set(null);
    this.rows.update(items => items.filter((_, itemIndex) => itemIndex !== index));
    this.refreshClinicRoutes();
    this.saveError.set('');
  }

  targetClinicId(source: string): number | null {
    const key = clinicKey(source);
    const routes = this.clinicRoutes();
    if (Object.prototype.hasOwnProperty.call(routes, key)) return routes[key] ?? null;
    return this.clinicOptions().find(clinic => clinicKey(clinic.name) === key)?.id ?? null;
  }

  setTargetClinic(source: string, value: number | string | null): void {
    const targetId = value === null || value === '' ? null : Number(value);
    this.clinicRoutes.update(routes => ({ ...routes, [clinicKey(source)]: targetId !== null && Number.isFinite(targetId) ? targetId : null }));
    this.reviewConfirmed = false;
    this.importFinished.set(false);
    this.saveError.set('');
    if (this.guidedCorrection && targetId !== null && this.guidedRouteIndex !== null) {
      queueMicrotask(() => this.focusNextGuidedField());
    }
  }

  setRowSource(index: number, source: string): void {
    this.rows.update(rows => rows.map((row, rowIndex) => rowIndex === index ? { ...row, sourceClinic: source } : row));
    this.refreshClinicRoutes();
    this.reviewConfirmed = false;
    this.importFinished.set(false);
  }

  setNumberField(row: GroomingDraftRow, key: 'turn' | 'price', value: number | null): void {
    row[key] = value === null ? '' : String(value);
  }

  onFieldBlur(rowIndex: number, key: GroomingFieldKey): void {
    this.reviewVersion.update(version => version + 1);
    if (!this.guidedCorrection || this.guidedField?.rowIndex !== rowIndex || this.guidedField.key !== key) return;
    const row = this.rows()[rowIndex];
    this.guidedField = null;
    if (!row || this.rowFieldIssues(row).some(issue => issue.key === key)) return;
    this.saveError.set('');
    queueMicrotask(() => this.focusNextGuidedField());
  }

  onConfirmationChange(): void {
    if (this.guidedCorrection) queueMicrotask(() => this.focusNextGuidedField());
  }

  targetClinicName(source: string): string {
    const id = this.targetClinicId(source);
    return this.clinicOptions().find(clinic => clinic.id === id)?.name ?? '';
  }

  rowsForSource(source: string): number {
    const key = clinicKey(source);
    return this.rows().filter(row => clinicKey(row.sourceClinic) === key && hasData(row)).length;
  }

  private refreshClinicRoutes(): void {
    const current = this.clinicRoutes();
    const next: Record<string, number | null> = {};
    for (const source of this.sourceClinicNames()) {
      const key = clinicKey(source);
      const existing = current[key];
      const exactMatch = this.clinicOptions().find(clinic => clinicKey(clinic.name) === key)?.id ?? null;
      next[key] = existing !== undefined ? existing : exactMatch;
    }
    this.clinicRoutes.set(next);
  }

  selectCsv(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.showAllRows.set(false);
    this.expandedRow.set(null);
    this.csvFileName.set(files.map(file => file.name).join(', '));
    this.csvError.set('');
    this.rows.set([]);
    this.clinicRoutes.set({});
    this.summary.set(null);
    this.partialImport.set(false);
    this.importFinished.set(false);
    if (files.some(file => file.size > 5 * 1024 * 1024) || files.reduce((size, file) => size + file.size, 0) > 10 * 1024 * 1024) {
      this.csvError.set('Cada CSV puede ocupar hasta 5 MB y el conjunto hasta 10 MB.');
      return;
    }
    Promise.all(files.map(async file => this.parseCsvRows(await file.text(), file.name, files.length > 1)))
      .then(fileRows => {
        const importedRows = fileRows.flat();
        if (importedRows.length > 1000) throw new Error('El límite es de 1000 citas por selección. Divide la importación en varios lotes.');
        if (!importedRows.length) throw new Error('No se encontraron filas con datos para importar.');
        this.rows.set(importedRows);
        this.refreshClinicRoutes();
        this.reviewConfirmed = false;
        this.demoConfirmed = false;
        this.summary.set(null);
        this.partialImport.set(false);
        this.importFinished.set(false);
        this.saveError.set('');
        this.aiError.set('');
      })
      .catch(error => {
        this.rows.set([]);
        this.clinicRoutes.set({});
        this.csvError.set(error instanceof Error ? error.message : 'No se pudieron leer los CSV. Guárdalos como UTF-8 e inténtalo otra vez.');
      });
  }

  private parseCsvRows(content: string, fileName: string, requireClinicColumn: boolean): GroomingDraftRow[] {
    let records: string[][];
    try {
      records = parseCsv(content);
    } catch (error) {
      throw new Error(error instanceof Error ? `${fileName}: ${error.message}` : `${fileName}: el formato CSV no es válido.`);
    }
    if (records.length < 2) {
      throw new Error(`${fileName}: el CSV debe tener encabezados y al menos una fila de datos.`);
    }

    const headers = records[0].map(normalizeCsvHeader);
    const findColumn = (aliases: string[]) => headers.findIndex(header => aliases.includes(header));
    const columns = {
      clinic: findColumn(['clinica', 'veterinaria', 'clinic', 'clinicname']),
      date: findColumn(['fecha', 'fechacita', 'date', 'appointmentdate']),
      turn: findColumn(['turno', 'nroturno', 'numeroturno', 'turn']),
      pet: findColumn(['mascota', 'nmascota', 'nombremascota', 'nombredemascota', 'paciente', 'nombrepaciente', 'nombredelpaciente', 'pet', 'petname']),
      species: findColumn(['especie', 'species']),
      canine: findColumn(['canino', 'perro', 'dog']),
      feline: findColumn(['felino', 'gato', 'cat']),
      breed: findColumn(['raza', 'breed']),
      owner: findColumn(['propietario', 'nombrepropietario', 'nombredelpropietario', 'tutor', 'nombretutor', 'dueno', 'nombredeldueno', 'owner', 'ownername']),
      phone: findColumn(['telefono', 'numerodetelefono', 'telefonocontacto', 'celular', 'phone', 'tel']),
      email: findColumn(['correo', 'correoelectronico', 'correoelectronicodelpropietario', 'email']),
      time: findColumn(['hora', 'horacita', 'horaretiro', 'horaappointment', 'time', 'appointmenttime']),
      bath: findColumn(['banio', 'bano', 'bath']),
      grooming: findColumn(['pelu', 'peluqueria', 'grooming']),
      reason: findColumn(['motivo', 'razon', 'servicio', 'reason', 'service']),
      price: findColumn(['valor', 'precio', 'price', 'cost']),
      observations: findColumn(['observaciones', 'observacion', 'nota', 'notes', 'observations']),
    };
    if (requireClinicColumn && columns.clinic < 0) {
      throw new Error(`${fileName}: para combinar varias clínicas, incluye la columna «clinica» en cada CSV.`);
    }
    const missing = [
      columns.date < 0 ? 'fecha' : '',
      columns.pet < 0 ? 'mascota o paciente' : '',
      columns.phone < 0 ? 'teléfono' : '',
    ].filter(Boolean);
    if (missing.length) {
      throw new Error(`${fileName}: faltan encabezados necesarios (${missing.join(', ')}). Usa la plantilla o los encabezados de las fichas.`);
    }

    let carriedDate = '';
    return records.slice(1).map((cells, index) => {
      const value = (column: number) => column < 0 ? '' : (cells[column] ?? '').trim();
      const flags: string[] = [];
      const sourceClinic = columns.clinic < 0
        ? this.clinicName()
        : value(columns.clinic).replace(/\s+/g, ' ');
      if (!sourceClinic) flags.push('falta la clínica de origen');
      const rawDate = value(columns.date);
      let date = rawDate ? normalizeDate(rawDate) : '';
      if (rawDate && date) carriedDate = date;
      else if (!rawDate && carriedDate) {
        date = carriedDate;
        flags.push('fecha tomada de la fila anterior; confirma que corresponde');
      } else if (rawDate && !date) {
        flags.push('fecha ilegible o con formato no reconocido');
      }

      const rawContact = value(columns.phone);
      const contact = splitContact(rawContact);
      const ownerName = value(columns.owner) || contact.name;
      const rawSpecies = value(columns.species);
      const canine = parseCheck(value(columns.canine));
      const feline = parseCheck(value(columns.feline));
      let species = normalizeSpecies(rawSpecies);
      if (!species && (columns.canine >= 0 || columns.feline >= 0)) {
        if (canine.value && feline.value) flags.push('especie: canino y felino marcados');
        else if (canine.value) species = 'Perro';
        else if (feline.value) species = 'Gato';
        else if (canine.uncertain || feline.uncertain) flags.push('especie no clara');
      }

      const rawTime = value(columns.time);
      // The standardized CSV column `hora_cita` uses 24-hour HH:mm values.
      const time = normalizeTime(rawTime, true);
      if (time.uncertain) flags.push('hora sin AM/PM; confirma la hora de la cita');
      if (time.invalid) flags.push('hora con formato no reconocido');
      const bath = parseCheck(value(columns.bath));
      const grooming = parseCheck(value(columns.grooming));
      if (bath.uncertain) flags.push('baño no claro');
      if (grooming.uncertain) flags.push('peluquería no clara');

      const turnText = value(columns.turn);
      const turn = turnText && /^\d+$/.test(turnText) ? turnText : '';
      if (turnText && !turn) flags.push('turno no numérico');
      const amountText = value(columns.price);
      const price = parseAmount(amountText);
      if (amountText && price === '') flags.push('valor con formato no reconocido');

      return {
        sourceClinic,
        date,
        turn,
        petName: value(columns.pet),
        species,
        breed: value(columns.breed),
        ownerName,
        phone: contact.phone,
        email: value(columns.email),
        appointmentTime: time.value,
        bath: bath.value,
        grooming: grooming.value,
        serviceName: value(columns.reason),
        price,
        observations: value(columns.observations),
        reviewFlags: flags,
        sourceLabel: `${fileName} · fila ${index + 2}`,
      } satisfies GroomingDraftRow;
    }).filter(row => Boolean(row.date || row.petName || row.ownerName || row.phone || row.appointmentTime || row.serviceName));
  }

  rowIssues(row: GroomingDraftRow): string[] {
    return this.rowFieldIssues(row).map(issue => issue.message);
  }

  private rowFieldIssues(row: GroomingDraftRow): Array<{ key: GroomingFieldKey; message: string }> {
    const issues: Array<{ key: GroomingFieldKey; message: string }> = [];
    if (!row.sourceClinic.trim()) issues.push({ key: 'sourceClinic', message: 'falta la clínica de origen.' });
    if (!row.date || !isValidIsoDate(row.date)) issues.push({ key: 'date', message: 'falta una fecha válida.' });
    if (!row.petName.trim()) issues.push({ key: 'petName', message: 'falta el nombre de la mascota.' });
    if (row.petName.trim().length > 120) issues.push({ key: 'petName', message: 'el nombre de mascota supera 120 caracteres.' });
    if (!row.ownerName.trim()) issues.push({ key: 'ownerName', message: 'falta el propietario.' });
    if (row.ownerName.trim().length > 180) issues.push({ key: 'ownerName', message: 'el propietario supera 180 caracteres.' });
    const phoneDigits = row.phone.replace(/\D/g, '').length;
    if (!row.phone.trim() || !/^[+\d\s()-]{7,40}$/.test(row.phone.trim()) || phoneDigits < 7 || phoneDigits > 20) issues.push({ key: 'phone', message: 'revisa el teléfono (de 7 a 20 dígitos).' });
    if (row.species.trim().length > 50) issues.push({ key: 'species', message: 'la especie supera 50 caracteres.' });
    if (row.breed.trim().length > 100) issues.push({ key: 'breed', message: 'la raza supera 100 caracteres.' });
    if (row.appointmentTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.appointmentTime)) issues.push({ key: 'appointmentTime', message: 'revisa la hora.' });
    if (row.turn.trim() && (!/^\d+$/.test(row.turn.trim()) || Number(row.turn) < 1 || Number(row.turn) > 2147483647)) issues.push({ key: 'turn', message: 'revisa el turno.' });
    if (row.price.trim() && (!Number.isFinite(Number(row.price)) || Number(row.price) < 0 || Number(row.price) > 99999999.99 || !/^\d{1,8}(\.\d{1,2})?$/.test(row.price.trim()))) issues.push({ key: 'price', message: 'revisa el valor (máximo dos decimales).' });
    if (row.email.trim() && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()) || row.email.trim().length > 254)) issues.push({ key: 'email', message: 'revisa el correo.' });
    if (row.serviceName.trim().length > 160) issues.push({ key: 'serviceName', message: 'el motivo o servicio supera 160 caracteres.' });
    if (row.observations.trim().length > 2000) issues.push({ key: 'observations', message: 'las observaciones superan 2000 caracteres.' });
    return issues;
  }

  private focusNextGuidedField(): boolean {
    this.guidedField = null;
    this.guidedRouteIndex = null;
    for (const [rowIndex, row] of this.rows().entries()) {
      const firstIssue = this.rowFieldIssues(row)[0];
      if (!firstIssue) continue;
      this.guidedField = { rowIndex, key: firstIssue.key };
      const selector = `[data-import-field="${rowIndex}:${firstIssue.key}"]`;
      if (this.csvFileName() && this.expandedRow() !== rowIndex) {
        this.expandedRow.set(rowIndex);
        afterNextRender(() => this.focusImportControl(selector), { injector: this.injector });
        return true;
      }
      return this.focusImportControl(selector);
    }

    const sources = this.sourceClinicNames();
    let routeIndex = sources.findIndex(source => {
      const clinicId = this.targetClinicId(source);
      return clinicId === null || !this.clinicOptions().some(clinic => clinic.id === clinicId);
    });
    if (routeIndex < 0) {
      const used = new Set<number>();
      routeIndex = sources.findIndex(source => {
        const clinicId = this.targetClinicId(source);
        if (clinicId === null || !used.has(clinicId)) {
          if (clinicId !== null) used.add(clinicId);
          return false;
        }
        return true;
      });
    }
    if (routeIndex >= 0) {
      this.guidedRouteIndex = routeIndex;
      return this.focusImportControl(`[data-import-route="${routeIndex}"]`);
    }
    if (!this.demoConfirmed) return this.focusImportControl('[data-import-confirm="demo"]');
    if (!this.reviewConfirmed) return this.focusImportControl('[data-import-confirm="review"]');
    this.guidedCorrection = false;
    return false;
  }

  toggleRow(index: number): void {
    this.expandedRow.set(this.expandedRow() === index ? null : index);
  }

  private focusImportControl(selector: string): boolean {
    const element = this.host.nativeElement.querySelector(selector) as HTMLElement | null;
    if (!element) return false;
    element.focus();
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }

  analyzeWithAi(): void {
    if (!this.images().length || !this.aiConsent || this.reading()) return;
    this.reading.set(true);
    this.aiError.set('');
    this.importer.extractRows(this.images().map(image => image.file)).subscribe({
      next: response => {
        this.reading.set(false);
        const extracted = (response.rows ?? []).map(row => toDraftRow(row, this.clinicName()));
        if (!extracted.length) {
          this.aiError.set('Qwen3-VL no encontró filas en estas fotos. Prueba con una imagen más nítida y encuadrada.');
          return;
        }
        const existing = this.rows().filter(hasData);
        this.rows.set([...existing, ...extracted]);
        this.refreshClinicRoutes();
        this.reviewConfirmed = false;
        this.demoConfirmed = false;
        this.importFinished.set(false);
        if (existing.length) this.aiError.set('Se conservaron tus filas anteriores y se añadieron las nuevas detectadas. Revisa posibles repetidas.');
      },
      error: error => {
        this.reading.set(false);
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        this.aiError.set(status === 503
          ? 'Ollama no responde. Instálalo y descarga qwen3-vl:8b antes de analizar las fotos.'
          : 'No se pudo leer la ficha con Qwen3-VL. Revisa que Ollama esté activo y que el modelo esté instalado; no se guardó ningún dato.');
      },
    });
  }

  isReadyToImport(): boolean {
    return this.demoConfirmed && this.reviewConfirmed && !this.routingIssues().length && this.rows().length > 0
      && this.rows().every(row => this.rowIssues(row).length === 0);
  }

  async save(): Promise<void> {
    if (this.saving() || this.importFinished()) return;
    if (!this.isReadyToImport()) {
      this.guidedCorrection = true;
      const firstRowIssue = this.rows().flatMap((row, index) => this.rowFieldIssues(row).map(issue => ({ index, ...issue })))[0];
      const routing = this.routingIssues();
      this.saveError.set(firstRowIssue
        ? `Revisa el primer campo pendiente: ${firstRowIssue.message}`
        : routing.length
          ? routing.join(' ')
          : !this.demoConfirmed
            ? 'Confirma que los datos sean de demostración o estén anonimizados.'
            : 'Confirma que revisaste las filas antes de importar.');
      this.focusNextGuidedField();
      return;
    }
    this.guidedCorrection = false;

    const originalClinicId = this.clinics.activeClinicId();
    if (originalClinicId === null) {
      this.saveError.set('No hay una clínica local activa. Selecciona una clínica e inténtalo de nuevo.');
      return;
    }

    const batches = this.sourceClinicNames().map(source => ({
      source,
      clinicId: this.targetClinicId(source),
      rows: this.rows().filter(row => clinicKey(row.sourceClinic) === clinicKey(source)),
    }));
    if (!batches.length || batches.some(batch => batch.clinicId === null || !batch.rows.length)) {
      this.saveError.set('Asigna cada clínica de origen a un destino local válido antes de importar.');
      return;
    }

    this.saving.set(true);
    this.saveError.set('');
    this.summary.set(null);
    this.partialImport.set(false);
    const aggregate: GroomingImportSummary = {
      rowsReceived: 0,
      ownersCreated: 0,
      petsCreated: 0,
      appointmentsCreated: 0,
      duplicatesSkipped: 0,
    };
    let completedBatches = 0;
    let currentSource = '';
    let failure = '';
    let phase: 'select-clinic' | 'import-rows' = 'select-clinic';

    try {
      for (const batch of batches) {
        currentSource = batch.source;
        const clinicId = batch.clinicId as number;
        if (this.clinics.activeClinicId() !== clinicId) {
          phase = 'select-clinic';
          await firstValueFrom(this.clinics.select(clinicId));
        }
        phase = 'import-rows';
        const result = await firstValueFrom(this.importer.importRows(batch.rows.map(toApiRow)));
        addImportSummary(aggregate, result);
        completedBatches++;
      }
    } catch (error) {
      const reason = phase === 'select-clinic'
        ? `no se pudo activar el destino local (${this.describeImportFailure(error)})`
        : this.describeImportFailure(error);
      failure = `Falló la importación de «${currentSource || 'la clínica seleccionada'}»: ${reason}.`;
    }

    let restoreError = '';
    if (this.clinics.activeClinicId() !== originalClinicId) {
      try {
        await firstValueFrom(this.clinics.select(originalClinicId));
      } catch {
        restoreError = ` No se pudo restaurar «${this.clinics.clinics().find(clinic => clinic.id === originalClinicId)?.name ?? 'la clínica anterior'}» como clínica activa.`;
      }
    }
    this.saving.set(false);

    if (failure) {
      if (completedBatches) {
        this.summary.set(aggregate);
        this.partialImport.set(true);
        const completedNames = batches.slice(0, completedBatches).map(batch => batch.source).join(', ');
        this.saveError.set(`${failure} Ya se importaron estos grupos: ${completedNames}. Si vuelves a intentarlo, el sistema omitirá los duplicados detectados.${restoreError}`);
      } else {
        this.saveError.set(`${failure} No se importó ningún grupo.${restoreError}`);
      }
      return;
    }

    this.summary.set(aggregate);
    if (restoreError) {
      this.importFinished.set(true);
      this.saveError.set(`Los grupos de todas las clínicas se importaron correctamente.${restoreError} Cierra esta ventana y selecciona la clínica que quieras consultar.`);
      return;
    }
    this.imported.emit(aggregate);
  }

  private describeImportFailure(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'ocurrió un error inesperado en la solicitud';
    if (error.status === 0) return 'no hay conexión con el backend local';
    if (error.status === 400) {
      const detail = this.safeValidationDetail(error.error);
      return detail
        ? `el backend rechazó los datos (HTTP 400): ${detail}`
        : 'el backend rechazó los datos (HTTP 400); revisa fechas, correo, turno, teléfono y valores numéricos';
    }
    if (error.status === 401 || error.status === 403) return `la sesión no tiene acceso al destino (HTTP ${error.status})`;
    if (error.status === 404) return 'el endpoint local no está disponible (HTTP 404); reinicia el backend con el proyecto actualizado';
    if (error.status === 409) return 'el backend detectó un conflicto de datos (HTTP 409)';
    if (error.status >= 500) return `el backend falló al guardar (HTTP ${error.status}); revisa la consola del backend para ver la causa`;
    return `el backend respondió con HTTP ${error.status}`;
  }

  private safeValidationDetail(body: unknown): string {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return '';
    const record = body as Record<string, unknown>;
    for (const key of ['detail', 'message', 'title']) {
      const value = record[key];
      if (typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 220
        && !/(exception|stack|select\s|insert\s|update\s|delete\s|sqlstate|org\.spring)/i.test(value)) {
        return value.trim();
      }
    }
    return '';
  }

  close(): void {
    this.closed.emit();
  }

  ngOnDestroy(): void {
    for (const image of this.images()) URL.revokeObjectURL(image.url);
  }
}

function emptyRow(sourceClinic = ''): GroomingDraftRow {
  return {
    sourceClinic, date: '', turn: '', petName: '', species: '', breed: '', ownerName: '', phone: '', email: '',
    appointmentTime: '', bath: false, grooming: false, serviceName: '', price: '', observations: '', reviewFlags: [], sourceLabel: '',
  };
}

function toDraftRow(row: GroomingAiExtractionRow, sourceClinic: string): GroomingDraftRow {
  const date = row.date?.trim() ?? '';
  const normalizedTime = normalizeTime(row.appointmentTime ?? '');
  const time = normalizedTime.value;
  const rawTurn = row.turn?.trim() ?? '';
  const turn = /^\d+$/.test(rawTurn) ? rawTurn : '';
  const price = parseAmount(row.price ?? '');
  const reviewFlags = Array.isArray(row.reviewFlags) ? [...row.reviewFlags] : [];
  if (date && !isValidIsoDate(date)) reviewFlags.push('date');
  if (rawTurn && !turn) reviewFlags.push('turn');
  if (row.appointmentTime?.trim() && !time) reviewFlags.push('appointmentTime');
  if (normalizedTime.uncertain) reviewFlags.push('appointmentTime sin AM/PM');
  if (row.price?.trim() && price === '') reviewFlags.push('price');
  if (isUncertain(row.bath)) reviewFlags.push('bath');
  if (isUncertain(row.grooming)) reviewFlags.push('grooming');
  return {
    sourceClinic,
    date: isValidIsoDate(date) ? date : '',
    turn,
    petName: row.petName?.trim() ?? '',
    species: '',
    breed: row.breed?.trim() ?? '',
    ownerName: row.ownerName?.trim() ?? '',
    phone: row.phone?.trim() ?? '',
    email: '',
    appointmentTime: time,
    bath: isYes(row.bath),
    grooming: isYes(row.grooming),
    serviceName: '',
    price,
    observations: row.observations?.trim() ?? '',
    reviewFlags: [...new Set(reviewFlags)],
    sourceLabel: 'IA local · borrador',
  };
}

function toApiRow(row: GroomingDraftRow): GroomingImportRow {
  return {
    date: row.date,
    turn: row.turn.trim() ? Number(row.turn) : null,
    petName: row.petName.trim(),
    species: row.species.trim() || null,
    breed: row.breed.trim() || null,
    ownerName: row.ownerName.trim(),
    phone: row.phone.trim(),
    email: row.email.trim() || null,
    appointmentTime: row.appointmentTime || null,
    bath: row.bath,
    grooming: row.grooming,
    serviceName: row.serviceName.trim() || null,
    price: row.price.trim() ? Number(row.price) : null,
    observations: row.observations.trim() || null,
  };
}

function addImportSummary(total: GroomingImportSummary, current: GroomingImportSummary): void {
  total.rowsReceived += current.rowsReceived;
  total.ownersCreated += current.ownersCreated;
  total.petsCreated += current.petsCreated;
  total.appointmentsCreated += current.appointmentsCreated;
  total.duplicatesSkipped += current.duplicatesSkipped;
}

function clinicKey(value: string): string {
  return normalizeCsvHeader(value).trim();
}

function isYes(value: string | null | undefined): boolean {
  return ['si', 'sí', 'yes', 'x', 'true'].includes((value ?? '').trim().toLocaleLowerCase('es-EC'));
}

function isUncertain(value: string | null | undefined): boolean {
  return ['incierto', 'dudoso', 'unknown', '?'].includes((value ?? '').trim().toLocaleLowerCase('es-EC'));
}

function hasData(row: GroomingDraftRow): boolean {
  return Boolean(row.date || row.turn || row.petName || row.species || row.breed || row.ownerName || row.phone
    || row.email || row.appointmentTime || row.bath || row.grooming || row.serviceName || row.price || row.observations);
}

function normalizeDate(value: string): string {
  const text = value.trim();
  let year = 0;
  let month = 0;
  let day = 0;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const local = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(text);
  if (iso) {
    year = Number(iso[1]); month = Number(iso[2]); day = Number(iso[3]);
  } else if (local) {
    day = Number(local[1]); month = Number(local[2]);
    year = Number(local[3]);
    if (local[3].length === 2) year += 2000;
  } else {
    return '';
  }
  if (!isValidCalendarDate(year, month, day)) return '';
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return Boolean(match && isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3])));
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function normalizeTime(value: string, assume24Hour = false): { value: string; uncertain: boolean; invalid: boolean } {
  const text = value.trim().toLocaleLowerCase('es-EC').replace(/\./g, '').replace(/\s+/g, ' ');
  if (!text) return { value: '', uncertain: false, invalid: false };
  const withPeriod = /^(\d{1,2}):(\d{2})\s*(a|p)m$/.exec(text);
  if (withPeriod) {
    let hour = Number(withPeriod[1]);
    const minute = Number(withPeriod[2]);
    if (hour < 1 || hour > 12 || minute > 59) return { value: '', uncertain: false, invalid: true };
    if (withPeriod[3] === 'a' && hour === 12) hour = 0;
    if (withPeriod[3] === 'p' && hour !== 12) hour += 12;
    return { value: `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`, uncertain: false, invalid: false };
  }
  const twentyFour = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!twentyFour) return { value: '', uncertain: false, invalid: true };
  const hour = Number(twentyFour[1]);
  const minute = Number(twentyFour[2]);
  if (hour > 23 || minute > 59) return { value: '', uncertain: false, invalid: true };
  return {
    value: `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`,
    uncertain: !assume24Hour && hour > 0 && hour < 12,
    invalid: false,
  };
}

function parseCheck(value: string): { value: boolean; uncertain: boolean } {
  const text = value.trim().toLocaleLowerCase('es-EC');
  if (!text || ['no', 'n', 'false', '0', '-', '—', '–'].includes(text)) return { value: false, uncertain: false };
  if (['x', '✓', '✔', '☑', '☒', 'si', 'sí', 'yes', 'true', '1', 's'].includes(text)) return { value: true, uncertain: false };
  return { value: false, uncertain: true };
}

function normalizeSpecies(value: string): string {
  const text = value.trim();
  const normalized = normalizeCsvHeader(text);
  if (['perro', 'canino', 'canina', 'dog'].includes(normalized)) return 'Perro';
  if (['gato', 'felino', 'felina', 'cat'].includes(normalized)) return 'Gato';
  if (normalized === 'ave') return 'Ave';
  if (!text) return '';
  return text;
}

function splitContact(value: string): { name: string; phone: string } {
  const text = value.trim();
  const match = /\+?\d[\d\s().-]{5,}\d/.exec(text);
  if (!match || match[0].replace(/\D/g, '').length < 7) return { name: '', phone: text };
  const phone = match[0].trim().replace(/^[^+\d]+|[^\d]+$/g, '');
  const name = text.replace(match[0], ' ').replace(/\b(tel[eé]fono|tel|celular)\s*:?[\s]*/i, ' ').replace(/[;|,\-]+/g, ' ').trim();
  return { name: /[a-záéíóúñü]/i.test(name) ? name : '', phone };
}

function parseAmount(value: string): string {
  let text = value.trim().replace(/^USD\s*/i, '').replace(/[$€\s]/g, '');
  if (!text || !/^-?\d[\d,.]*$/.test(text)) return '';
  const comma = text.lastIndexOf(',');
  const dot = text.lastIndexOf('.');
  const decimalIndex = Math.max(comma, dot);
  if (comma >= 0 && dot >= 0) {
    const decimal = decimalIndex === comma ? ',' : '.';
    const grouping = decimal === ',' ? '.' : ',';
    text = text.split(grouping).join('');
    text = text.replace(decimal, '.');
  } else if (decimalIndex >= 0) {
    const digitsAfter = text.length - decimalIndex - 1;
    const separator = text[decimalIndex];
    if (digitsAfter > 0 && digitsAfter <= 2) text = text.replace(separator, '.');
    else text = text.split(separator).join('');
  }
  const amount = Number(text);
  return Number.isFinite(amount) ? amount.toString() : '';
}
