export type AppointmentStatus = 'Pendiente' | 'Confirmada' | 'En consulta' | 'Completada' | 'Cancelada';
export interface Appointment {
  id: number;
  petId: number;
  date: string;
  time: string | null;
  sourceTurn: number | null;
  pet: string;
  species: string;
  breed: string;
  owner: string;
  ownerPhone: string;
  service: string;
  status: AppointmentStatus;
  price: number | null;
  observations: string | null;
  color: string;
}
export interface Owner { id: number; name: string; email: string; phone: string; pets: number; since: string }
export interface Pet { id: number; name: string; species: string; breed: string; age: string; owner: string; initials: string; color: string }
export interface Clinic { id: string; name: string; timezone: string }
export interface Veterinarian { id: string; name: string; specialty: string }
export interface Service { id: string; name: string; durationMinutes: number; price: number }
export interface AvailabilitySlot { date: string; startTime: string; veterinarianId: string }
export interface User { id: string; name: string; email: string; role: 'SUPERADMIN' | 'CLINIC_ADMIN' | 'VETERINARIAN' | 'RECEPTIONIST' | 'OWNER'; clinicId?: string }
