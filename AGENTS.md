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

- **Registro y acceso.** `/crear-clinica` crea la clínica y la primera cuenta administradora en PostgreSQL. Si el correo ya existe, se muestra un mensaje específico con enlace para iniciar sesión. Las cuentas de la aplicación son independientes de las credenciales locales de PostgreSQL.
- **Cambio de clínica y aislamiento.** El selector lista las clínicas autorizadas para la sesión. La API fija la clínica durante cada solicitud y comprueba la pertenencia. El frontend descarta resultados de cargas anteriores al cambiar de clínica. En las operaciones con `X-LunaVet-Clinic`, la API devuelve `409` si la selección de una pestaña quedó desactualizada.
- **Agenda y reserva.** La agenda interna guarda citas y valida disponibilidad y horario al reservar o reagendar. El usuario comprobó que el reagendamiento se guardó y se reflejó en pantalla. La reserva pública usa la fecha local actual, impide elegir fechas pasadas y limpia la hora al cambiar la fecha. El recorrido público sigue siendo una demostración y no crea citas.
- **Teclado y diseño.** El diálogo de nueva cita y las fichas de propietarios y mascotas gestionan el foco al abrir, mantienen `Tab` y `Shift+Tab` dentro del diálogo y lo devuelven al control de origen al cerrar. Se puede cerrar con `Escape`. Se aumentó ligeramente el texto en esas vistas y se ajustaron espacios y textos repetidos con el diseño general existente.
- **Inicio y Reportes.** Los errores de citas y mascotas aparecen en sus propias secciones con `Reintentar`. La interfaz distingue un error de una lista vacía. Reportes muestra `1 cita` y usa el plural según el conteo.
- **Importaciones.** El importador de mascotas acepta CSV. En la importación de citas se priorizan las filas que requieren revisión, con opción de ver todas y editar cada una. Para varios archivos, la columna `clinica` identifica el origen. Se elige el destino por grupo y solo se ofrecen clínicas donde la cuenta es administradora. En fichas de peluquería, `Hora retiro` se usa como hora de cita y `Turno` queda aparte. La extracción por fotos con Ollama genera un borrador para revisión humana antes de guardar.
- Consultar `docs/arquitectura.md`, `docs/api-contract.md` y `docs/diseno-ui.md` antes de cambiar arquitectura, contratos o diseño.
- Según el usuario, la interfaz se presentó y obtuvo 20/20. Esto no equivale a una certificación técnica o de producción.

### Equipo e invitaciones por clínica

- Cada persona inicia sesión con su propia cuenta. El rol pertenece a la relación entre la cuenta y la clínica. Una cuenta puede ser administradora en una clínica y tener otro rol en otra.
- **Administrador** (`CLINIC_ADMIN`) gestiona el equipo, configura horarios, importa lotes y puede eliminar fichas. También puede usar las funciones de recepción y veterinaria.
- **Recepción** (`RECEPTIONIST`) crea o edita fichas de propietarios y mascotas, reserva y reagenda citas, confirma las pendientes y cancela las pendientes o confirmadas.
- **Veterinario** (`VETERINARIAN`) puede iniciar consultas pendientes o confirmadas y completar las que estén en consulta. Los tres roles pueden consultar la agenda, las fichas, los reportes y los horarios de su clínica. Falta asignar citas o pacientes a profesionales específicos.
- En `/equipo`, una persona administradora genera un enlace para un correo y un rol, revoca invitaciones y cambia roles o retira acceso de otros integrantes. Los enlaces se comparten manualmente, duran 48 horas y solo se usan una vez. Volver a generar el enlace invalida el anterior. En `/aceptar-invitacion`, una persona nueva crea su cuenta y una persona con cuenta existente inicia sesión con el correo invitado. Retirar una pertenencia conserva la cuenta y sus accesos a otras clínicas.
- La API comprueba los permisos aunque se llame fuera de la interfaz. La migración `V4__clinic_invitations.sql` crea las invitaciones. La matriz y los endpoints están en [Contrato REST](docs/api-contract.md#equipo-e-invitaciones-locales).

### Ejecutar en VS Code

- Requisitos de este entorno: Java 21, PostgreSQL y PowerShell para el backend. Para el frontend, Node compatible con Angular según `frontend/package.json` y pnpm. La prueba de integración usa Node 22 o posterior.
- El PostgreSQL de la instalación original usa `5433`. Si tu instalación usa otro puerto, ajusta la variable en la terminal según corresponda. `5433` es el puerto de PostgreSQL y `8080` el de la API.
- Con PostgreSQL en ejecución y una base local `luna_vet`, abre una terminal en la raíz del repositorio. El script solicita la contraseña local sin mostrarla ni guardarla en un archivo. Flyway aplica las migraciones al arrancar, incluida V4. Reinicia la API si estaba abierta antes de incorporar los cambios.

  ```powershell
  $env:LUNAVET_DB_URL = 'jdbc:postgresql://127.0.0.1:5433/luna_vet'
  powershell -ExecutionPolicy Bypass -File .\backend\api\run-local.ps1
  ```

- Comprueba la conexión en `http://127.0.0.1:8080/api/v1/health/database`. En otra terminal, desde la raíz, ejecuta lo siguiente y abre `http://localhost:4200`. El proxy de Angular reenvía `/api/v1` a `127.0.0.1:8080`.

  ```powershell
  cd frontend
  pnpm install
  pnpm start
  ```

- Cada instalación crea sus propias cuentas y datos en PostgreSQL. Para comenzar, registra una clínica de demostración y crea o importa registros ficticios. Las plantillas en `frontend/src/assets/templates/` contienen solo encabezados.

### Validación y publicación

- Compilar con `pnpm build` en `frontend/` y `.\mvnw.cmd -B -ntp package` en `backend/api/`. Ambas compilaciones pasaron con los cambios de equipo y permisos.
- Ejecutar `node backend/api/tests/clinic-team.integration.mjs http://127.0.0.1:8182` desde la raíz con una API local en ese puerto y una base PostgreSQL desechable. La prueba pasó con dos clínicas ficticias. Cubre consumo, renovación y revocación de invitaciones, cambios de rol, retirada de acceso, permisos sobre citas e importación y separación de datos entre clínicas, incluso tras cambiar la clínica activa.
- En navegador se comprobó registrar una clínica, generar una invitación desde Equipo, aceptarla con una cuenta de recepción y verificar que esa cuenta veía su agenda y propietarios y que el acceso a Equipo quedaba reservado a administradores. Para repetir la revisión de interfaz en móvil y escritorio, recorrer registro, cambio de clínica, nueva cita, fichas, reintentos de Inicio, importación y conteos de Reportes.
- Los cambios se prepararon en `feat/roles-invitaciones-clinica` para incorporarlos a `main` mediante un commit local. Antes de publicar, revisar el contenido exacto del commit y avisar al usuario.
- Incluir solo código, migraciones, pruebas, documentación y plantillas vacías. Los CSV de las clínicas en `evidencias/`, los archivos de `outputs/` y `tmp/` y los `.env` se excluyen por `.gitignore`. En la revisión del árbol y del historial local solo aparecieron las dos plantillas vacías como CSV rastreados y no se encontraron credenciales reales en los archivos candidatos.

### Estado de integraciones y trabajos relacionados

- El backend opera en modo local y de demostración; no exponerlo a internet ni usarlo con datos reales.
- Se hicieron llamadas de prueba desde la consola de Twilio y aparecieron como completadas. LUNA Vet todavía no está integrada con Twilio ni tiene un agente de voz conversacional.
- WhatsApp Cloud API de Meta no está configurada ni conectada.
- Se preparó un prompt para una herramienta académica separada que revise y proteja CSV localmente en el navegador. Esa herramienta todavía no está implementada en este repositorio; no confundirla con el importador actual de LUNA Vet.
- Los archivos locales de evidencia y de trabajo pueden contener datos de clínicas, fotos de fichas, datos de contacto o perfiles del navegador. Deben mantenerse fuera del repositorio.

### Pendiente

1. Antes de un piloto con datos reales, completar verificación de correo, recuperación de cuenta, entrega segura de invitaciones y límites de intentos. Configurar HTTPS, sesiones seguras, gestión de secretos y un usuario de base de datos con permisos limitados.
2. Probar copias de seguridad y restauración, preparar monitoreo y auditoría y definir retención y manejo de datos personales. Ver [preparación para clínicas reales](docs/preparacion-saas.md).
3. Si el grupo continúa el trabajo académico de importación, separar datos observados de valores añadidos para la demostración, revisar duplicados y faltantes y mantener una bitácora. La herramienta académica separada debe usar una base totalmente ficticia si se implementa.
4. Mantener WhatsApp y voz fuera de la entrega actual. Retomar esas integraciones después de contar con cuentas, permisos y endpoints públicos seguros. La comunicación de situaciones sensibles deberá permitir transferir la atención a una persona.

### Producto final esperado

Una plataforma desplegable para varias clínicas, con datos aislados por clínica, autenticación y permisos seguros, agenda y reservas que respeten disponibilidad, expedientes de propietarios y mascotas, importación revisable, reportes verificables y documentación de operación. Las notificaciones de WhatsApp y las llamadas con IA son integraciones futuras, no capacidades actuales. Para la actividad académica puede entregarse aparte una herramienta local de revisión de CSV con código, instrucciones, datos ficticios, diccionario, bitácora y pruebas documentadas.

### Reglas de colaboración

- Antes de empezar, revisar este archivo y las secciones pertinentes de `docs/` y `backend/api/README.md`.
- Trabajar en ramas por tarea y describir los cambios en los commits. No subir datos de clínica, documentos de trabajo, fotos, volcados de base de datos, secretos ni perfiles de navegador.
- No llamar “producción”, “anónimo” o “integrado” a un flujo que solo funcione localmente o en una consola externa.
- Si un comportamiento no está confirmado, dejarlo documentado como pendiente y no simularlo con endpoints falsos.
