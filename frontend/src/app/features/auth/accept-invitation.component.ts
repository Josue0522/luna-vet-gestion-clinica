import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, finalize, of, switchMap } from 'rxjs';
import { AuthApiService } from '../../core/auth-api.service';
import { BRAND_ASSETS } from '../../core/brand-assets';
import { clinicRoleLabels, isInvitationToken } from '../../core/clinic-role';
import { ClinicTeamApiService, InvitationPreview } from '../../core/clinic-team-api.service';
import { LocalClinicsService } from '../../core/local-clinics.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="invitation-page">
      <section class="panel invitation-panel">
        <img [src]="branding.fullLogo" alt="LUNA Vet">
        <h1>Invitación a una clínica</h1>
        <p *ngIf="loading()" role="status">Comprobando invitación…</p>
        <p *ngIf="error()" class="field-error" role="alert">{{error()}}</p>
        <ng-container *ngIf="preview() as invitation">
          <p><strong>{{invitation.clinicName}}</strong> · {{labels[invitation.role]}}</p>
          <p class="muted">{{invitation.email}}</p>
          <form *ngIf="invitation.state === 'NEW_ACCOUNT'" #accountForm="ngForm" (ngSubmit)="accept()">
            <label>Nombre completo
              <input name="name" autocomplete="name" required minlength="2" maxlength="180" [(ngModel)]="name">
            </label>
            <label>Contraseña
              <input name="password" type="password" autocomplete="new-password" required minlength="10" maxlength="72" [(ngModel)]="password">
            </label>
            <p class="muted">Usa al menos 10 caracteres.</p>
            <button type="submit" class="button button-primary" [disabled]="accountForm.invalid || busy()">Crear cuenta y aceptar</button>
          </form>
          <button *ngIf="invitation.state === 'ACCEPT'" type="button" class="button button-primary" [disabled]="busy()" (click)="accept()">Aceptar invitación</button>
          <a *ngIf="invitation.state === 'SIGN_IN'" class="button button-primary" routerLink="/login" [fragment]="token">Iniciar sesión con esta cuenta</a>
          <ng-container *ngIf="invitation.state === 'SWITCH_ACCOUNT'">
            <p>La sesión abierta corresponde a otro correo.</p>
            <button type="button" class="button button-outline" [disabled]="busy()" (click)="switchAccount()">Cerrar sesión para continuar</button>
          </ng-container>
        </ng-container>
        <a *ngIf="!preview() && !loading()" routerLink="/login">Ir a iniciar sesión</a>
      </section>
    </main>
  `,
})
export class AcceptInvitationComponent {
  readonly branding = BRAND_ASSETS;
  readonly labels = clinicRoleLabels;
  readonly token = inject(ActivatedRoute).snapshot.fragment ?? '';
  readonly preview = signal<InvitationPreview | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  private readonly api = inject(ClinicTeamApiService);
  private readonly auth = inject(AuthApiService);
  private readonly clinics = inject(LocalClinicsService);
  private readonly router = inject(Router);
  name = '';
  password = '';

  constructor() {
    this.load();
  }

  accept(): void {
    const invitation = this.preview();
    if (!invitation || this.busy()) return;
    const newAccount = invitation.state === 'NEW_ACCOUNT';
    if (!newAccount && invitation.state !== 'ACCEPT') return;
    if (newAccount && (this.name.trim().length < 2 || this.password.length < 10
        || new TextEncoder().encode(this.password).length > 72)) {
      this.error.set('Revisa tu nombre y usa una contraseña de al menos 10 caracteres que no supere 72 bytes.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    let accepted = false;
    this.api.accept(this.token, newAccount ? { name: this.name.trim(), password: this.password } : undefined).pipe(
      switchMap(result => {
        accepted = true;
        const session: Observable<unknown> = newAccount ? this.auth.login(invitation.email, this.password) : of(null);
        return session.pipe(switchMap(() => this.clinics.select(result.clinicId)));
      }),
      finalize(() => this.busy.set(false))
    ).subscribe({
      next: () => void this.router.navigateByUrl('/', { replaceUrl: true }),
      error: (error: HttpErrorResponse) => {
        if (accepted) {
          this.preview.set(null);
          this.error.set('La invitación quedó aceptada. Inicia sesión para abrir la clínica.');
        } else if (error.status === 409) {
          this.preview.set({ ...invitation, state: 'SIGN_IN' });
          this.error.set('La cuenta ya existe. Inicia sesión para aceptar la invitación.');
        } else {
          this.error.set(error.error?.detail || 'No se pudo aceptar la invitación. Inténtalo de nuevo.');
        }
      }
    });
  }

  switchAccount(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.auth.logout().pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => this.load(),
      error: () => this.error.set('No se pudo cerrar la sesión. Inténtalo de nuevo.'),
    });
  }

  private load(): void {
    if (!isInvitationToken(this.token)) {
      this.loading.set(false);
      this.error.set('El enlace de invitación no es válido.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    this.api.preview(this.token).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: invitation => this.preview.set(invitation),
      error: (error: HttpErrorResponse) => {
        this.preview.set(null);
        this.error.set(error.error?.detail || 'No se pudo comprobar la invitación.');
      },
    });
  }
}
