import { Routes } from '@angular/router';
import { ShellComponent } from './layouts/shell.component';
import { authGuard } from './core/auth.guard';
export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
  { path: 'crear-clinica', loadComponent: () => import('./features/auth/register-clinic.component').then(m => m.RegisterClinicComponent) },
  { path: 'reservar', loadComponent: () => import('./features/booking/booking.component').then(m => m.BookingComponent) },
  { path: '', component: ShellComponent, canActivate: [authGuard], canActivateChild: [authGuard], children: [
    { path: '', loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
    { path: 'agenda', loadComponent: () => import('./features/appointments/agenda.component').then(m => m.AgendaComponent) },
    { path: 'configuracion-citas', loadComponent: () => import('./features/appointments/schedule-settings.component').then(m => m.ScheduleSettingsComponent) },
    { path: 'reportes', loadComponent: () => import('./features/reports/reports.component').then(m => m.ReportsComponent) },
    { path: 'propietarios', loadComponent: () => import('./features/owners/owners.component').then(m => m.OwnersComponent) },
    { path: 'mascotas', loadComponent: () => import('./features/pets/pets.component').then(m => m.PetsComponent) }
  ] }, { path: '**', redirectTo: '' }
];
