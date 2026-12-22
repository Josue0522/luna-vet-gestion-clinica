export const clinicRoleLabels = {
  CLINIC_ADMIN: 'Administrador',
  RECEPTIONIST: 'Recepción',
  VETERINARIAN: 'Veterinario',
} as const;

export type ClinicRole = keyof typeof clinicRoleLabels;

export const clinicRoles = Object.keys(clinicRoleLabels) as ClinicRole[];

export function isInvitationToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}
