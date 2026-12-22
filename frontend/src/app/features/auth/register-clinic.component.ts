import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideArrowRight as ArrowRight } from '@lucide/angular';
import { BRAND_ASSETS } from '../../core/brand-assets';
import { AuthApiService } from '../../core/auth-api.service';

const passwordByteLimit: ValidatorFn = control => new TextEncoder().encode(control.value).length > 72
  ? { passwordByteLimit: true }
  : null;

@Component({
  selector: 'lv-register-clinic',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, ArrowRight],
  template: `
    <main class="login-page register-clinic-page">
      <section class="login-visual">
        <a class="brand login-brand" routerLink="/"><img [src]="branding.fullLogo" alt="LUNA Vet"></a>
        <div class="visual-content">
          <span class="eyebrow light-eyebrow">TU CLÍNICA, EN ORDEN</span>
          <h1>Todo el cuidado<br>en un solo <em>lugar.</em></h1>
          <p>Crea el espacio de trabajo de tu clínica y empieza a organizar pacientes y propietarios.</p>
          <div class="visual-note"><span>✳</span> Un espacio independiente para cada clínica.</div>
        </div>
        <span class="visual-deco deco-one"></span><span class="visual-deco deco-two"></span>
        <span class="login-caption">LUNA VET · PLATAFORMA DE GESTIÓN VETERINARIA</span>
      </section>
      <section class="login-form-side register-clinic-side">
        <div class="login-card register-clinic-card">
          <div class="mobile-login-brand"><img [src]="branding.fullLogo" alt="LUNA Vet"></div>
          <span class="demo-chip login-demo"><i></i> Crear clínica</span>
          <h2>Comienza tu espacio</h2>
          <p class="muted">La primera persona quedará como administradora.</p>
          <form [formGroup]="form" (ngSubmit)="submit()">
            <label>Nombre de la clínica
              <input formControlName="clinicName" placeholder="Ej. Veterinaria Huellitas" autocomplete="organization">
              <small class="field-error" *ngIf="form.controls.clinicName.touched && form.controls.clinicName.invalid">Ingresa el nombre de la clínica.</small>
            </label>
            <label>Tu nombre completo
              <input formControlName="administratorName" placeholder="Nombre y apellido" autocomplete="name">
              <small class="field-error" *ngIf="form.controls.administratorName.touched && form.controls.administratorName.invalid">Ingresa tu nombre.</small>
            </label>
            <label>Correo electrónico
              <input type="email" formControlName="email" placeholder="tu@clinica.com" autocomplete="email">
              <small class="field-error" *ngIf="form.controls.email.touched && form.controls.email.invalid">Ingresa un correo válido.</small>
            </label>
            <label>Contraseña
              <input type="password" formControlName="password" autocomplete="new-password" [attr.aria-invalid]="passwordError ? 'true' : null" [attr.aria-describedby]="passwordError ? 'clinic-password-help clinic-password-error' : 'clinic-password-help'">
              <small id="clinic-password-help">Usa de 10 a 72 caracteres.</small>
              <small id="clinic-password-error" class="field-error" *ngIf="passwordError">{{passwordError}}</small>
            </label>
            <p class="clinic-demo-disclaimer">Esta cuenta se guardará en la base local de pruebas. Aún no se envía correo de verificación.</p>
            <button type="submit" class="button button-primary login-submit" [disabled]="form.invalid || loading()">
              {{loading() ? 'Creando espacio…' : 'Crear clínica'}} <svg lucideArrowRight [size]="17"></svg>
            </button>
            <div class="login-error" *ngIf="error()" role="alert">
              {{error()}}
              <a *ngIf="duplicateEmail()" class="text-button" routerLink="/login">Iniciar sesión</a>
            </div>
          </form>
          <div class="login-footer">¿Ya tienes cuenta? <a routerLink="/login">Iniciar sesión <svg lucideArrowRight [size]="14"></svg></a></div>
        </div>
        <span class="copyright">© 2026 LUNA Vet · Entorno local de pruebas</span>
      </section>
    </main>
  `
})
export class RegisterClinicComponent {
  readonly branding = BRAND_ASSETS;
  readonly loading = signal(false);
  readonly error = signal('');
  readonly duplicateEmail = signal(false);
  private readonly auth = inject(AuthApiService);
  private readonly router = inject(Router);

  readonly form = new FormGroup({
    clinicName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    administratorName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(180)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10), Validators.maxLength(72), passwordByteLimit] })
  });

  get passwordError(): string {
    const password = this.form.controls.password;
    if (!password.touched && !password.dirty) return '';
    if (password.hasError('required') || password.hasError('minlength')) return 'Usa al menos 10 caracteres.';
    if (password.hasError('maxlength')) return 'Usa como máximo 72 caracteres.';
    if (password.hasError('passwordByteLimit')) return 'La contraseña es demasiado larga para estos caracteres. Acórtala e inténtalo de nuevo.';
    return '';
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.duplicateEmail.set(false);
    const value = this.form.getRawValue();
    this.auth.registerClinic(value).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl('/');
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.duplicateEmail.set(error.status === 409);
        this.error.set(error.status === 409
          ? 'Ya existe una cuenta con ese correo.'
          : error.status === 0
            ? 'No se pudo conectar con el backend local. Comprueba que esté iniciado.'
            : 'No se pudo crear la clínica. Revisa los datos e inténtalo otra vez.');
      }
    });
  }
}
