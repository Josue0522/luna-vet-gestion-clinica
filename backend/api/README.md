# Backend local de LUNA Vet

API inicial con Java 21, Spring Boot 4.2 y PostgreSQL. El perfil local incluye registro de la primera administradora y clínica, login de sesión y CRUD de propietarios/mascotas con ámbito por pertenencia de clínica.

## Requisitos

- Java 21.
- PostgreSQL local con la base `luna_vet` en el puerto `5432`.
- PowerShell.

Maven no necesita instalarse por separado: `mvnw.cmd` descarga el wrapper y Maven la primera vez que se ejecuta.

## Ejecutar

Desde la raíz del repositorio, abre PowerShell y ejecuta:

```powershell
powershell -ExecutionPolicy Bypass -File .\backend\api\run-local.ps1
```

Escribe en la consola la contraseña local del usuario PostgreSQL `postgres`. La entrada queda oculta y el script solo mantiene la contraseña en el entorno del proceso mientras la API está activa; no la escribe en archivos.

El perfil local escucha solo en `127.0.0.1:8080`. Para comprobar la conexión, abre:

```text
http://127.0.0.1:8080/api/v1/health/database
```

Si la conexión y la consulta a PostgreSQL funcionan, responde `{"status":"UP","database":"UP"}`.

## Cuenta de clínica en desarrollo local

Desde **Equipo**, una persona administradora puede generar un enlace de invitación con correo y rol, revocarlo y cambiar o retirar el acceso de otros integrantes de su clínica. Comparte el enlace solo con la persona invitada. Vence a las 48 horas y los enlaces se generan en la aplicación para compartirlos manualmente. [Matriz de permisos](../../docs/api-contract.md#equipo-e-invitaciones-locales)

La prueba `node backend/api/tests/clinic-team.integration.mjs http://127.0.0.1:8182` se ejecuta desde la raíz con Node 22 o posterior y una API local conectada a una **base PostgreSQL temporal**. Crea clínicas, cuentas y citas ficticias para comprobar los permisos.

En `/crear-clinica`, la primera persona registra el nombre de la clínica, su nombre, correo y contraseña; queda como `CLINIC_ADMIN`. El correo identifica la cuenta y la contraseña se almacena usando BCrypt. El login crea una sesión HTTP; el navegador mantiene un cookie de sesión HttpOnly y envía un token CSRF para operaciones que cambian datos. La sesión dura 8 horas en el perfil local.

La misma administradora puede agregar otra clínica de prueba desde el selector superior. Solo se listan clínicas asociadas a su cuenta; el cambio activo se guarda en la sesión y el servidor valida cada pertenencia. Los endpoints `GET/POST /api/v1/owners`, `GET/PUT/DELETE /api/v1/owners/{id}`, y las mismas operaciones bajo `/api/v1/pets` filtran los registros por la clínica activa autorizada. El teléfono y el nombre son obligatorios para propietarios; el correo es opcional. En mascotas, nombre y propietario son obligatorios, especie y fecha de nacimiento opcionales, y la raza se guarda como `Mestizo` si no se indica.

En la página de mascotas se puede descargar una plantilla CSV o seleccionar un archivo UTF-8 para importar hasta 1000 filas. Cada fila representa una mascota y contiene propietario, teléfono, mascota; correo, especie y raza son opcionales. Los propietarios del mismo nombre y teléfono se agrupan, y las mascotas ya existentes se omiten. Si el archivo trae fecha u hora, la vista previa informa que esas columnas no se guardarán como citas.

El flujo no verifica correos ni tiene recuperación de contraseña, invitaciones o límites de intentos todavía. El perfil `local` es para pruebas y no debe exponerse a internet.

Estos endpoints sirven para desarrollar y persistir registros en la base local. No deben exponerse a internet ni usarse para clínicas reales hasta añadir autenticación y autorización por clínica.

## Migraciones

El esquema inicial está en `src/main/resources/db/migration/V1__core_schema.sql`. Flyway reconoce como versión 1 la base local que ya fue creada manualmente. En una base local vacía, ejecuta la migración V1. Las migraciones nuevas deben agregarse con versiones crecientes, por ejemplo `V2__owners_contact_fields.sql`; no se debe editar una migración que ya llegó a un entorno compartido.

El perfil `local` configura el baseline para el entorno de desarrollo. La configuración de producción deberá usar una base administrada y un usuario de aplicación con permisos limitados; no se debe reutilizar el usuario `postgres`.
