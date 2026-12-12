# KnowDefend

KnowDefend es la plataforma web de Defense Security LLC.

El proyecto usa una solución limpia basada en Azure con:

- un sitio público de presentación
- un portal seguro para clientes
- Azure Functions para los flujos de backend
- Cosmos DB para usuarios, sesiones y leads
- Azure Blob Storage para documentos públicos y privados en el futuro
- Resend para correo transaccional

## Objetivos del proyecto

- presentar una marca de ciberseguridad más sólida y confiable
- mantener el frontend simple y fácil de sostener
- agregar flujos seguros de contacto y autenticación
- preparar una estructura que pueda crecer hacia un portal para clientes
- validar controles de seguridad antes del despliegue a producción

## Arquitectura actual

### Frontend

- `app/` es la raíz del frontend para Azure Static Web Apps
- `app/index.html` es la página pública principal
- `app/portal/index.html` es el punto de entrada del portal

### Backend

- `api/contact` procesa solicitudes de contacto
- `api/oidc-login` inicia el login de Microsoft Entra con Authorization Code + PKCE
- `api/oidc-callback` valida la identidad Entra, registra solicitudes y crea sesiones aprobadas
- `api/me` devuelve el estado actual de sesión
- `api/logout` cierra sesiones
- `api/admin-users` gestiona el estado de usuarios del portal detrás de un token administrativo

### Servicios de apoyo

- Azure Static Web Apps para hosting
- Azure Functions para endpoints backend
- Azure Cosmos DB para datos de aplicación
- Azure Blob Storage para almacenamiento futuro de documentos
- Azure Key Vault para secretos
- Azure Monitor / Application Insights para telemetría
- Resend para envío de correos

## Estructura del repositorio

```text
app/      Sitio público y frontend del portal
api/      Backend con Azure Functions
concepts/ Exploración de diseño y prototipos
docs/     Notas de arquitectura y seguridad
```

## Desarrollo local

### Vista previa del frontend

Desde la raíz del repositorio:

```bash
python3 -m http.server 4173 --directory /home/codex/knowdefend
```

Rutas útiles:

- `/app/`
- `/app/portal/`
- `/concepts/`

### Backend

Instalar dependencias:

```bash
cd api
npm install
```

Ejecutar pruebas:

```bash
npm test
```

Levantar Azure Functions localmente:

```bash
npx func start --port 7172
```

Necesitarás un `local.settings.json` real basado en `api/local.settings.example.json` para probar el flujo completo del backend.

Para el flujo local más parecido a producción, levanta el proxy HTTPS del frontend y el host de Functions juntos:

```bash
./scripts/start-local-services.sh
```

Ese script inicia la API en `7172` y sirve la app por HTTPS a través de `scripts/dev-https-server.js`, incluyendo el proxy de `/api/*`.

### Control de acceso al portal

El acceso al portal queda cerrado por defecto. Entra autentica cuentas del tenant KnowDefend; la primera validación de identidad registra al usuario como `pending` en Cosmos DB. Solo los usuarios con `status: "approved"` reciben una sesión del portal.

Aprobar o deshabilitar un usuario desde `api/`:

```bash
npm run user:status -- cliente@example.com approved "Nombre Cliente" "Empresa Cliente"
npm run user:status -- cliente@example.com disabled
```

También puedes usar el dashboard administrativo en `/admin/`. Configura `ADMIN_API_TOKEN` como un application setting largo y aleatorio en Azure Static Web Apps, y luego pega ese token en el dashboard para listar usuarios pendientes y cambiar su estado.

El flujo administrativo usa token y no sesión:

- el token se escribe una sola vez por sesión del navegador
- el navegador lo envía solo como `X-Admin-Token`
- el backend lo valida contra `ADMIN_API_TOKEN`
- los cambios de estado actualizan el container `users`, que controla quién puede recibir una sesión del portal

## Estado de seguridad

El proyecto ya incluye:

- validación del lado cliente y servidor
- campos honeypot para rechazar bots básicos
- throttling para solicitudes de contacto
- OIDC de Microsoft Entra limitado al tenant, con Authorization Code, PKCE, state y nonce
- control explícito de usuarios aprobados después de la autenticación Entra
- dashboard administrativo protegido por token para gestionar acceso al portal
- tokens de sesión hasheados y transacciones OIDC de corta duración
- cookies seguras
- headers de seguridad restrictivos
- hooks de telemetría estructurada para contacto, auth, admin, sesión, logout y documentos
- pruebas automáticas de validación

Ver:

- [docs/architecture.md](./docs/architecture.md)
- [docs/architecture.es.md](./docs/architecture.es.md)
- [docs/entra-oidc-production.es.md](./docs/entra-oidc-production.es.md)
- [docs/security.md](./docs/security.md)
- [docs/azure-setup.es.md](./docs/azure-setup.es.md)

## Dirección de despliegue

El objetivo actual de despliegue es Azure Static Web Apps con Azure Functions integradas.

El workflow de GitHub está configurado en:

- `.github/workflows/azure-static-web-apps-zealous-bush-0668be510.yml`

## Estado

El sitio reconstruido ya está desplegado y sirviendo tráfico en producción.

- sitio público: `https://www.knowdefend.com/`
- portal: `https://www.knowdefend.com/portal/`
- dashboard admin: `https://www.knowdefend.com/admin/`
- flujo de contacto: funcionando
- flujo OIDC con Entra: desplegado y validado en producción
- flujo de administración de usuarios: funcionando

La limpieza de infraestructura y los smoke checks ampliados todavía están pendientes.
