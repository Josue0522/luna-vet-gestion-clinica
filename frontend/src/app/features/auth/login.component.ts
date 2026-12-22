import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideArrowRight as ArrowRight, LucideEye as Eye, LucideEyeOff as EyeOff } from '@lucide/angular';
import { BRAND_ASSETS } from '../../core/brand-assets';
import { AuthApiService } from '../../core/auth-api.service';
import { isInvitationToken } from '../../core/clinic-role';

@Component({
  selector: 'lv-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, ArrowRight, Eye, EyeOff],
  template: `
    <main class="login-page">
      <section class="login-visual">
        <a class="brand login-brand" routerLink="/"><img [src]="branding.fullLogo" alt="LUNA Vet"></a>
        <div class="visual-content">
          <span class="eyebrow light-eyebrow">TECNOLOGÍA CON CUIDADO</span>
          <h1>Una mejor vida<br>para cada <em>patita.</em></h1>
          <p>La tranquilidad de saber que cada paciente recibe el cuidado que merece.</p>
          <div class="visual-note"><span>✳</span> Hecho para quienes cuidan.</div>
        </div>
        <span class="visual-deco deco-one"></span><span class="visual-deco deco-two"></span>
        <span class="login-caption">LUNA VET · PLATAFORMA DE GESTIÓN VETERINARIA</span>
      </section>
      <section class="login-form-side">
        <div class="login-card">
          <div class="mobile-login-brand"><img [src]="branding.fullLogo" alt="LUNA Vet"></div>
          <span class="demo-chip login-demo"><i></i> Acceso de clínica</span>
          <h2>Qué gusto verte</h2>
          <p class="muted">Ingresa a tu espacio de trabajo.</p>
          <form [formGroup]="form" (ngSubmit)="submit()">
            <label>Correo electrónico
              <input type="email" formControlName="email" placeholder="tu@clinica.com" autocomplete="username">
              <small class="field-error" *ngIf="form.controls.email.touched && form.controls.email.invalid">Ingresa un correo válido.</small>
            </label>
            <label>Contraseña
              <div class="password-field">
                <input [type]="showPassword() ? 'text' : 'password'" formControlName="password" placeholder="Tu contraseña" autocomplete="current-password">
                <button type="button" class="password-toggle" [attr.aria-label]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'" (click)="showPassword.update(value => !value)">
                  <svg lucideEyeOff *ngIf="showPassword()" [size]="17"></svg><svg lucideEye *ngIf="!showPassword()" [size]="17"></svg>
                </button>
              </div>
              <small class="field-error" *ngIf="form.controls.password.touched && form.controls.password.invalid">Ingresa tu contraseña.</small>
            </label>
            <button type="submit" class="button button-primary login-submit" [disabled]="form.invalid || loading()">
              {{loading() ? 'Verificando…' : 'Entrar al panel'}} <svg lucideArrowRight [size]="17"></svg>
            </button>
            <div class="login-error" *ngIf="error()" role="alert">{{error()}}</div>
          </form>
          <div class="login-footer">¿Tu clínica aún no tiene cuenta? <a routerLink="/crear-clinica">Crear clínica <svg lucideArrowRight [size]="14"></svg></a></div>
        </div>
        <span class="copyright">© 2026 LUNA Vet · Entorno local de pruebas</span>
      </section>
    </main>
  `
})
export class LoginComponent {
  readonly branding = BRAND_ASSETS;
  readonly showPassword = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  private readonly auth = inject(AuthApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] })
  });

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => {
        this.loading.set(false);
        const invitation = this.route.snapshot.fragment || '';
        if (isInvitationToken(invitation)) {
          void this.router.navigate(['/aceptar-invitacion'], { fragment: invitation, replaceUrl: true });
          return;
        }
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const destination = returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/';
        void this.router.navigateByUrl(destination);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('No se pudo iniciar sesión. Revisa el correo y la contraseña, o comprueba que el backend esté activo.');
      }
    });
  }
}
