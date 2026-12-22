# Preparación de LUNA Vet para clínicas reales

LUNA Vet está en desarrollo local. Los flujos de registro, cambio de clínica, agenda e importación se han probado con datos de demostración. Antes de un piloto con información real hace falta comprobar los siguientes controles.

| Bloque | Estado y condición para el piloto |
| --- | --- |
| Aislamiento entre clínicas | La API comprueba la pertenencia antes de seleccionar una clínica y acota las consultas mediante su identificador. La clínica resuelta permanece fija durante cada solicitud. Falta verificar sistemáticamente el aislamiento en lecturas, cambios, exportaciones y sesiones abiertas en varias pestañas. |
| Accesos del personal | Hay invitaciones, cambios de rol y bajas por clínica, con permisos comprobados en la API. Antes del piloto, completar la entrega segura de invitaciones, verificación de correo, recuperación de cuenta y límites de intentos. |
| Despliegue | Configurar un entorno de pruebas parecido al de producción, HTTPS, gestión de secretos, cookies seguras y un usuario de base de datos con permisos limitados. Mantener la configuración de demostración en el entorno local. |
| Recuperación y monitoreo | Programar respaldos, probar una restauración y acordar cuánto tiempo de interrupción y pérdida de datos se puede tolerar. Registrar cambios relevantes por clínica y preparar alertas de fallos, sin incluir contraseñas ni datos personales innecesarios en los registros. |
| Datos personales | Definir dónde operará el producto, qué datos se recogen, quién puede acceder y cómo funcionan la exportación, la retención y el borrado. Revisar los requisitos aplicables antes de recibir datos reales. |
| Control de calidad | Automatizar pruebas de aislamiento, permisos y del ciclo de vida de citas. Ejecutar esas pruebas y las compilaciones en cada cambio antes de publicar una versión. |

Para un lanzamiento comercial, definir además el alta y la baja de clínicas, el alcance del soporte y el modelo de cobro. Las notificaciones por WhatsApp quedan para una etapa posterior, con preferencias de contacto y reglas para cancelaciones, reagendamientos y reintentos.

Para la revisión en GitHub, incluir código, migraciones, documentación y plantillas vacías. Mantener fuera los CSV históricos, evidencias, archivos de entorno, respaldos y datos de prueba locales.

[OWASP ASVS](https://asvs.owasp.org/) · [OWASP Multi Tenant Security](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)
