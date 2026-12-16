# Luna Vet — instrucciones del proyecto

- Frontend: Angular 21 standalone, TypeScript, Router, formularios reactivos, Tailwind CSS, Lucide y pnpm.
- Backend: Java 21, Spring Boot, JDBC, Flyway y PostgreSQL. No simular endpoints ni autenticación real.
- Organizar frontend por funcionalidades; mantener modelos y servicios tipados en `core/`.
- Los datos locales deben identificarse siempre como demostración y no representar una clínica real.
- Usar la paleta Luna Vet (ver `docs/diseno-ui.md`), priorizar agenda, accesibilidad y diseño adaptable.
- No añadir secretos, dependencias de Firebase ni commits sin petición expresa.

## Contexto para continuar el proyecto

### Objetivo

Construir LUNA Vet, una plataforma web para que clínicas veterinarias gestionen agenda, horarios, propietarios, mascotas, importación de registros y reportes. La versión actual es un prototipo de desarrollo y demostración; no está lista para desplegarse con clínicas reales.

### Producto y avances en el repositorio

- `frontend/`: aplicación Angular 21 standalone. Incluye acceso y registro local de clínica, panel, agenda, configuración de horarios, reserva pública de demostración, reportes, propietarios, mascotas e importación de archivos.
- `backend/api/`: API Spring Boot con perfil `local`, persistencia PostgreSQL y migraciones Flyway. Incluye sesiones locales, clínicas, propietarios, mascotas, disponibilidad, reservas, cambio de estado y reagendamiento de citas.
- La agenda valida los horarios disponibles de la clínica. El usuario probó el reagendamiento y confirmó que se guardó y actualizó la agenda.
- El importador de mascotas acepta CSV. Hay además un flujo de importación de fichas de peluquería con servicio de extracción visual local mediante Ollama; sus resultados requieren revisión humana antes de guardarse.
- `docs/arquitectura.md`, `docs/api-contract.md` y `docs/diseno-ui.md` describen arquitectura, API y diseño. Consultarlos antes de cambiar contratos o flujos.
- Según el usuario, la interfaz se presentó y obtuvo 20/20. Esto no equivale a una certificación técnica o de producción.

### Estado de integraciones y trabajos relacionados

- El backend opera en modo local y de demostración; no exponerlo a internet ni usarlo con datos reales.
- Se hicieron llamadas de prueba desde la consola de Twilio y aparecieron como completadas. LUNA Vet todavía no está integrada con Twilio ni tiene un agente de voz conversacional.
- WhatsApp Cloud API de Meta no está configurada ni conectada.
- Se preparó un prompt para una herramienta académica separada que revise y proteja CSV localmente en el navegador. Esa herramienta todavía no está implementada en este repositorio; no confundirla con el importador actual de LUNA Vet.
- Los CSV históricos están en `outputs/` y los archivos temporales en `tmp/`. No agregarlos al repositorio: incluyen datos de clínicas, artefactos de prueba y un perfil temporal del navegador. No subir fotos de fichas, teléfonos, nombres, credenciales ni claves API.

### Pendiente

1. Instalar dependencias y comprobar la compilación del frontend; iniciar PostgreSQL y la API local y verificar juntos login, clínicas, propietarios, mascotas, agenda, disponibilidad, reserva y reagendamiento.
2. Revisar y estandarizar las importaciones de las dos clínicas. Separar datos observados de valores añadidos para la demostración, verificar duplicados y faltantes, y mantener una bitácora sin presentar imputaciones como observaciones reales.
3. Implementar y documentar la herramienta académica de revisión de CSV con una base totalmente ficticia, si el grupo confirma que forma parte de la entrega actual.
4. Definir permisos, seguridad y despliegue antes de cualquier prueba con datos reales.
5. Diseñar las integraciones de WhatsApp y voz solo después de contar con cuentas, permisos y endpoints públicos seguros. La comunicación de situaciones sensibles debe incluir transferencia a una persona; no está implementada.
6. Completar aspectos previos a producción: recuperación y verificación de cuenta, gestión de personal/roles, límites de intentos, configuración segura de sesiones, copias de respaldo y monitoreo.

### Producto final esperado

Una plataforma desplegable para varias clínicas, con datos aislados por clínica, autenticación y permisos seguros, agenda y reservas que respeten disponibilidad, expedientes de propietarios y mascotas, importación revisable, reportes verificables y documentación de operación. Las notificaciones de WhatsApp y las llamadas con IA son integraciones futuras, no capacidades actuales. Para la actividad académica puede entregarse aparte una herramienta local de revisión de CSV con código, instrucciones, datos ficticios, diccionario, bitácora y pruebas documentadas.

### Reglas de colaboración

- Antes de empezar, revisar este archivo y las secciones pertinentes de `docs/` y `backend/api/README.md`.
- Trabajar en ramas por tarea y describir los cambios en los commits. No subir datos de clínica, documentos de trabajo, fotos, volcados de base de datos, secretos ni perfiles de navegador.
- No llamar “producción”, “anónimo” o “integrado” a un flujo que solo funcione localmente o en una consola externa.
- Si un comportamiento no está confirmado, dejarlo documentado como pendiente y no simularlo con endpoints falsos.
