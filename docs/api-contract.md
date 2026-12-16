# Contrato REST

Prefijo `/api/v1`. Respuestas JSON; fechas ISO-8601. Los endpoints de operación actuales requieren sesión del perfil `local` y ámbito de clínica validado por el servidor. Este perfil es solo para desarrollo y demostración local; no se debe exponer a internet.

## Agenda local implementada

| Método / ruta | Uso |
|---|---|
| `GET /local/scheduling` | Leer horario, intervalo y catálogo de servicios de la clínica activa. |
| `PUT /local/scheduling` | Guardar horario y duraciones; requiere rol `CLINIC_ADMIN`. |
| `GET /availability?date=&serviceName=&excludingAppointmentId=` | Consultar espacios libres; `excludingAppointmentId` es opcional y permite reagendar sin bloquear la cita que se mueve. |
| `POST /appointments/book` | Reservar un espacio disponible y confirmar la cita. |
| `PATCH /appointments/{id}/schedule` | Reagendar una cita pendiente o confirmada tras volver a validar el espacio. |

La reserva y el reagendamiento solo se habilitan para clínicas con configuración guardada. La configuración incluye intervalos de atención por día, intervalo entre horas ofrecidas, duración predeterminada y duración por servicio.

## Contrato propuesto para futuras integraciones

| Recurso | Métodos / ruta | Uso |
|---|---|---|
| Sesión | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` | JWT y renovación |
| Clínicas | `GET/POST /clinics`, `GET/PATCH /clinics/{id}` | Administración y configuración |
| Usuarios | `GET/POST /users`, `GET/PATCH /users/{id}` | Personal y roles |
| Veterinarios | `GET/POST /veterinarians`, `GET/PATCH /veterinarians/{id}` | Profesionales y horarios |
| Propietarios | `GET/POST /owners`, `GET/PATCH /owners/{id}` | Búsqueda y ficha |
| Mascotas | `GET/POST /pets`, `GET/PATCH /pets/{id}` | Fichas vinculadas al propietario |
| Servicios | `GET/POST /services`, `PATCH /services/{id}` | Catálogo clínico |
| Disponibilidad de veterinario | `GET /availability?serviceId=&veterinarianId=&date=` | Horarios reservables con asignación profesional |
| Citas y canales | Endpoints de telefonía/WhatsApp y herramientas internas del agente | Identificación del propietario, consentimiento, recordatorios y operaciones autenticadas de voz |

Las consultas y mutaciones administrativas se acotan a la clínica del usuario autenticado. La reserva pública debe usar un flujo limitado y validado por servidor, con protección contra doble reserva.
