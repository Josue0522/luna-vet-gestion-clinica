import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, finalize } from 'rxjs';
import { ClinicRole, clinicRoleLabels, clinicRoles } from '../../core/clinic-role';
import { ClinicTeam, ClinicTeamApiService, TeamMember } from '../../core/clinic-team-api.service';
import { LocalClinicsService } from '../../core/local-clinics.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <header class="page-heading">
      <div><div class="eyebrow">Clínica local de demostración</div><h1>Equipo</h1><p>{{clinics.activeClinic()?.name}}</p></div>
    </header>
    <p class="panel" *ngIf="!clinics.activeClinic()" role="status">Cargando clínica…</p>
    <p class="panel" *ngIf="clinics.activeClinic() && !clinics.isAdmin()">Solo las personas administradoras gestionan el equipo.</p>
    <div *ngIf="clinics.isAdmin()" class="clinic-team">
      <section class="panel clinic-team-panel" aria-labelledby="invite-title">
        <h2 id="invite-title">Invitar al equipo</h2>
        <form #inviteForm="ngForm" (ngSubmit)="invite()" class="clinic-team-form">
          <label>Correo de la persona<input type="email" email required maxlength="254" name="email" [(ngModel)]="email"></label>
          <label>Rol<select name="inviteRole" [(ngModel)]="inviteRole">
            <option *ngFor="let role of roles" [ngValue]="role">{{labels[role]}}</option>
          </select></label>
          <button type="submit" class="button button-primary" [disabled]="inviteForm.invalid || busy()">Generar enlace</button>
        </form>
        <p class="muted">Comparte el enlace con la persona invitada. Es de un solo uso y vence en 48 horas.</p>
        <div *ngIf="inviteLink()" class="clinic-invite-link">
          <label>Enlace de invitación<input #shareLink [value]="inviteLink()" readonly (focus)="shareLink.select()"></label>
          <button type="button" class="button button-outline" (click)="copyLink(shareLink)">Copiar enlace</button>
        </div>
        <p *ngIf="notice()" role="status">{{notice()}}</p>
        <p *ngIf="error()" class="field-error" role="alert">{{error()}}
          <button *ngIf="!team()" type="button" class="text-button" (click)="load()">Reintentar</button>
        </p>
      </section>
      <p *ngIf="loading()" role="status">Cargando equipo…</p>
      <ng-container *ngIf="team() as data">
        <section class="panel clinic-team-panel" aria-labelledby="members-title">
          <h2 id="members-title">Integrantes</h2>
          <article class="clinic-team-row" *ngFor="let member of data.members">
            <div><strong>{{member.name}}</strong><span>{{member.email}}</span></div>
            <span *ngIf="member.userId === data.currentUserId; else memberControls">{{labels[member.role]}} · Tú</span>
            <ng-template #memberControls>
              <div class="clinic-team-actions">
                <select [attr.aria-label]="'Rol de ' + member.name" [ngModel]="roleDrafts()[member.userId] ?? member.role"
                  (ngModelChange)="setRoleDraft(member.userId, $event)" [disabled]="busy()">
                  <option *ngFor="let role of roles" [ngValue]="role">{{labels[role]}}</option>
                </select>
                <button type="button" class="button button-outline" [disabled]="busy() || !roleChanged(member)" (click)="saveRole(member)">Guardar rol</button>
                <button type="button" class="text-button" [disabled]="busy()" (click)="removing.set(member.userId)">Quitar acceso</button>
              </div>
              <div class="clinic-team-confirm" *ngIf="removing() === member.userId">
                <span>{{member.name}} perderá acceso a esta clínica.</span>
                <button type="button" class="button button-outline" [disabled]="busy()" (click)="removeMember(member)">Confirmar baja</button>
                <button type="button" class="text-button" (click)="removing.set(null)">Cancelar</button>
              </div>
            </ng-template>
          </article>
        </section>
        <section class="panel clinic-team-panel" aria-labelledby="pending-title">
          <h2 id="pending-title">Invitaciones pendientes</h2>
          <p *ngIf="!data.invitations.length" class="muted">No hay invitaciones pendientes.</p>
          <article class="clinic-team-row" *ngFor="let pending of data.invitations">
            <div><strong>{{pending.email}}</strong><span>{{labels[pending.role]}} · Vence el {{pending.expiresAt | date:'dd/MM/yyyy HH:mm'}}</span></div>
            <button type="button" class="button button-outline" [disabled]="busy()" (click)="revoke(pending.id)">Revocar</button>
          </article>
        </section>
      </ng-container>
    </div>
  `,
})
export class ClinicTeamComponent {
  readonly clinics = inject(LocalClinicsService);
  private readonly api = inject(ClinicTeamApiService);
  private readonly router = inject(Router);
  readonly labels = clinicRoleLabels;
  readonly roles = clinicRoles;
  readonly team = signal<ClinicTeam | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly inviteLink = signal('');
  readonly roleDrafts = signal<Record<number, ClinicRole>>({});
  readonly removing = signal<number | null>(null);
  private sharedInvitationId: number | null = null;
  email = '';
  inviteRole: ClinicRole = 'RECEPTIONIST';

  constructor() {
    effect(onCleanup => {
      const isAdmin = this.clinics.isAdmin();
      this.clinics.activeClinicId();
      this.team.set(null);
      this.inviteLink.set('');
      this.sharedInvitationId = null;
      this.roleDrafts.set({});
      this.removing.set(null);
      this.notice.set('');
      this.error.set('');
      this.loading.set(false);
      this.busy.set(false);
      this.email = '';
      this.inviteRole = 'RECEPTIONIST';
      if (isAdmin) {
        const request = this.load();
        onCleanup(() => request?.unsubscribe());
      }
    });
  }

  load() {
    if (!this.clinics.isAdmin()) return;
    const revision = this.clinics.clinicRevision;
    this.loading.set(true);
    this.error.set('');
    return this.api.load().pipe(finalize(() => {
      if (revision === this.clinics.clinicRevision) this.loading.set(false);
    })).subscribe({
      next: team => { if (revision === this.clinics.clinicRevision) this.team.set(team); },
      error: error => {
        if (revision === this.clinics.clinicRevision) this.error.set(this.errorMessage(error));
      }
    });
  }

  invite(): void {
    if (!this.email.trim() || this.busy()) return;
    this.run(this.api.invite(this.email.trim(), this.inviteRole), invitation => {
      const route = this.router.createUrlTree(['/aceptar-invitacion'], { fragment: invitation.token });
      this.inviteLink.set(new URL(this.router.serializeUrl(route), window.location.origin).href);
      this.sharedInvitationId = invitation.id;
      this.email = '';
      this.notice.set('Enlace listo para compartir.');
    });
  }

  revoke(id: number): void {
    this.run(this.api.revoke(id), () => {
      if (this.sharedInvitationId === id) {
        this.inviteLink.set('');
        this.sharedInvitationId = null;
      }
      this.notice.set('Invitación revocada.');
    });
  }

  setRoleDraft(userId: number, role: ClinicRole): void {
    this.roleDrafts.update(drafts => ({ ...drafts, [userId]: role }));
  }

  roleChanged(member: TeamMember): boolean {
    const draft = this.roleDrafts()[member.userId];
    return Boolean(draft && draft !== member.role);
  }

  saveRole(member: TeamMember): void {
    if (!this.roleChanged(member)) return;
    this.run(this.api.changeRole(member.userId, this.roleDrafts()[member.userId]), () => this.notice.set('Rol actualizado.'));
  }

  removeMember(member: TeamMember): void {
    this.run(this.api.removeMember(member.userId), () => {
      this.removing.set(null);
      this.notice.set('Acceso retirado.');
    });
  }

  async copyLink(input: HTMLInputElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(input.value);
      this.notice.set('Enlace copiado.');
    } catch {
      input.focus();
      input.select();
      this.notice.set('Copia el enlace seleccionado.');
    }
  }

  private run<T>(request: Observable<T>, onSuccess: (value: T) => void): void {
    if (!this.clinics.isAdmin() || this.busy()) return;
    const revision = this.clinics.clinicRevision;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    request.pipe(finalize(() => {
      if (revision === this.clinics.clinicRevision) this.busy.set(false);
    })).subscribe({
      next: value => {
        if (revision !== this.clinics.clinicRevision) return;
        onSuccess(value);
        this.load();
      },
      error: error => {
        if (revision === this.clinics.clinicRevision) this.error.set(this.errorMessage(error));
      }
    });
  }

  private errorMessage(error: HttpErrorResponse): string {
    return error.error?.detail || 'No se pudo completar la operación. Comprueba la clínica activa e inténtalo de nuevo.';
  }
}
