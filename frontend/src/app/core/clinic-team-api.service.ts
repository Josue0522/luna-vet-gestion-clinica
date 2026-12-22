import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { switchMap } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { AuthApiService } from './auth-api.service';
import { ClinicRole } from './clinic-role';

export interface TeamMember {
  userId: number;
  name: string;
  email: string;
  role: ClinicRole;
}

export interface PendingInvitation {
  id: number;
  email: string;
  role: ClinicRole;
  expiresAt: string;
}

export interface ClinicTeam {
  currentUserId: number;
  members: TeamMember[];
  invitations: PendingInvitation[];
}

export interface InvitationPreview {
  clinicName: string;
  email: string;
  role: ClinicRole;
  state: 'NEW_ACCOUNT' | 'SIGN_IN' | 'SWITCH_ACCOUNT' | 'ACCEPT';
}

@Injectable({ providedIn: 'root' })
export class ClinicTeamApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthApiService);
  private readonly teamUrl = `${API_BASE_URL}/local/team`;
  private readonly invitationUrl = `${API_BASE_URL}/auth/invitations`;

  load() {
    return this.http.get<ClinicTeam>(this.teamUrl);
  }

  invite(email: string, role: ClinicRole) {
    return this.http.post<PendingInvitation & { token: string }>(`${this.teamUrl}/invitations`, { email, role });
  }

  revoke(id: number) {
    return this.http.delete<void>(`${this.teamUrl}/invitations/${id}`);
  }

  changeRole(userId: number, role: ClinicRole) {
    return this.http.patch<void>(`${this.teamUrl}/members/${userId}`, { role });
  }

  removeMember(userId: number) {
    return this.http.delete<void>(`${this.teamUrl}/members/${userId}`);
  }

  preview(token: string) {
    return this.auth.refreshCsrf().pipe(switchMap(() =>
      this.http.post<InvitationPreview>(`${this.invitationUrl}/preview`, { token })
    ));
  }

  accept(token: string, details?: { name: string; password: string }) {
    return this.auth.refreshCsrf().pipe(switchMap(() =>
      this.http.post<{ clinicId: number }>(`${this.invitationUrl}/accept`, { token, ...details })
    ));
  }
}
