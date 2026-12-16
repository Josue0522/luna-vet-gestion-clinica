# LUNA Vet

Prototipo académico de una plataforma web para la gestión veterinaria. El repositorio contiene una interfaz Angular y una API Java para desarrollo local. No está listo para operar con clínicas reales ni para exponerse a internet.

## Requisitos

- Node.js `^20.19.0 || ^22.12.0 || ^24.0.0` (requerido por Angular 21).
- pnpm 10 u 11.

## Iniciar el frontend

```powershell
cd frontend
pnpm install
pnpm start
```

Abre `http://localhost:4200`. Para compilar: `pnpm build`.

## Iniciar el backend local

El backend usa Java 21, Spring Boot y PostgreSQL. Los requisitos y pasos están en [backend/api/README.md](backend/api/README.md). El servicio escucha en `127.0.0.1:8080` con el perfil local. No lo expongas a internet.

## Funciones y límites actuales

El repositorio incluye agenda, configuración de horarios, reserva pública de demostración, reportes, propietarios, mascotas e importaciones. El backend local persiste registros en PostgreSQL y valida disponibilidad de citas. El flujo de fichas de peluquería tiene extracción visual local con Ollama que debe revisarse por una persona.

Las llamadas de prueba de Twilio no están integradas en la aplicación. WhatsApp Cloud API tampoco está configurada. La autenticación y el perfil de backend disponibles son locales y no reemplazan una configuración de producción.

## Estructura

- `frontend/`: aplicación Angular y funcionalidades independientes.
- `backend/api/`: API Spring Boot local y migraciones de base de datos.
- `docs/`: arquitectura, diseño e interfaces REST.

Para el contexto de equipo, avances y tareas pendientes, revisar [AGENTS.md](AGENTS.md). También consultar [docs/arquitectura.md](docs/arquitectura.md), [docs/diseno-ui.md](docs/diseno-ui.md) y [docs/api-contract.md](docs/api-contract.md).

No subir `outputs/`, `tmp/` ni documentos o CSV con datos de clínicas. Usa datos ficticios para probar y compartir el código.
