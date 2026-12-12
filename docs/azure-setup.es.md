# Guía de configuración de Azure

Este documento define los recursos Azure usados por el stack actual de KnowDefend y la configuración esperada para operarlo de forma segura.

## Stack objetivo

- Azure Static Web Apps
- Azure Functions
- Azure Cosmos DB
- Azure Storage Account
- Azure Key Vault
- Azure Monitor / Application Insights
- Microsoft Entra ID
- Resend

## Estado conocido del despliegue actual

- el sitio público y el portal están desplegados por Azure Static Web Apps
- la SWA productiva actual es `knowdefend`
- la SWA vive en el resource group heredado `test`
- los recursos de soporte más nuevos viven en `rg-knowdefend-dev`
- el flujo de contacto con Cosmos funciona de extremo a extremo
- el OIDC de Entra limitado al tenant está implementado localmente y su app registration está configurada
- el OIDC de Entra está desplegado y validado en `https://www.knowdefend.com/portal/`
- la Static Web App productiva continúa con SKU `Free`

## Orden recomendado de creación

1. Resource Group
2. Storage Account
3. Cuenta de Cosmos DB
4. Key Vault
5. Static Web App
6. Application Insights / integración con Monitor
7. App registration de Microsoft Entra
8. DNS y configuración del remitente en Resend

## Checklist de recursos

### 1. Resource Group

Nombres sugeridos:

- `rg-knowdefend-prod`
- `rg-knowdefend-dev`

### 2. Storage Account

Úsalo para:

- dependencia de almacenamiento de Azure Functions
- contenedores Blob para documentos

Contenedores sugeridos:

- `public-assets`
- `private-docs`

Valores requeridos:

- `AzureWebJobsStorage`

### 3. Cosmos DB

Cuenta dev actual:

- `cosmos-knowdefend-dev`

Usa una sola base de datos para v1:

- `knowdefend`

Contenedores:

- `users`
- `auth`
- `leads`
- `documents`

Valores requeridos:

- `COSMOS_DB_ENDPOINT`
- `COSMOS_DB_KEY`
- `COSMOS_DB_DATABASE`
- `COSMOS_DB_CONTAINER_USERS`
- `COSMOS_DB_CONTAINER_AUTH`
- `COSMOS_DB_CONTAINER_LEADS`
- `COSMOS_DB_CONTAINER_DOCUMENTS`

### 4. Key Vault

Vault dev actual:

- `kv-knowdefend-dev`

Guardar:

- `RESEND_API_KEY`
- la clave de Cosmos DB
- el connection string de Storage si quieres centralizarlo

Enfoque recomendado:

- mantener Key Vault como fuente de verdad para secretos
- por simplicidad operativa, algunos valores todavía pueden cargarse directamente en las environment variables de SWA

### 5. Azure Static Web App

SWA productiva actual:

- `knowdefend`

Estructura del repositorio:

- app location: `app`
- api location: `api`

Salida esperada:

- sitio público en `/`
- portal en `/portal/`
- dashboard administrativo en `/admin/`
- endpoints serverless en `/api/*`

### 6. Application Insights / Monitor

Recurso dev actual:

- `appi-knowdefend-dev`

Registrar:

- fallos de contacto
- intentos OIDC rechazados o fallidos
- fallos de verificación de auth
- excepciones no controladas de Functions

### 7. Microsoft Entra ID

Registro del portal:

- display name: `knowdefend-portal`
- tenant ID: `0ff944de-8f67-453e-83c9-6aaa2b8bcf46`
- client ID: `432551d9-bc40-4fe3-8174-1dbf500c1ef2`
- application object ID: `066b4f1b-55f9-4aa9-a345-0b7bf1478ee3`
- service principal object ID: `d41daa3c-2551-4fe3-98f0-c32e829203fa`
- tipo de cuenta: solo este directorio organizacional

Redirect URIs:

- `https://www.knowdefend.com/api/oidc-callback`
- `https://sniperhack.uzc/api/oidc-callback`

URIs registradas para volver después del logout:

- `https://www.knowdefend.com/portal/`
- `https://sniperhack.uzc/portal/`

El client secret queda excluido de Git. Su fuente local es `.secrets/knowdefend-portal.env`; producción debe recibirlo mediante application settings de Static Web Apps o una referencia a Key Vault. Debe rotarse antes de `2029-12-11`.

Identidad de automatización:

- display name: `knowdefend-oidc-automation`
- client ID: `a6708c23-d4e7-4080-9827-b560e4003302`
- service principal object ID: `2c67ab10-0a1d-45b9-a94a-07f8225c796f`
- Microsoft Graph: `Application.ReadWrite.OwnedBy`
- Azure RBAC: `Contributor`, limitado solamente al recurso Static Web App `test/knowdefend`

No ampliar el rol Azure al resource group ni a la suscripción. El rol sobre el recurso se usa únicamente para application settings productivos; la automatización no debe cambiar el SKU `Free`.

### 8. Resend

Valores requeridos:

- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `CONTACT_TO_EMAIL`

Notas:

- nunca expongas la API key en el frontend
- verifica el dominio remitente en Resend antes de usarlo en producción

## Variables requeridas en producción

Estas variables deben existir en el entorno Production de la Static Web App:

- `APP_BASE_URL=https://www.knowdefend.com`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `CONTACT_TO_EMAIL`
- `COSMOS_DB_ENDPOINT`
- `COSMOS_DB_KEY`
- `COSMOS_DB_DATABASE=knowdefend`
- `COSMOS_DB_CONTAINER_USERS=users`
- `COSMOS_DB_CONTAINER_AUTH=auth`
- `COSMOS_DB_CONTAINER_LEADS=leads`
- `COSMOS_DB_CONTAINER_DOCUMENTS=documents`
- `BLOB_STORAGE_CONNECTION_STRING`
- `BLOB_CONTAINER_PRIVATE_DOCS=private-docs`
- `APPLICATIONINSIGHTS_CONNECTION_STRING`
- `ADMIN_API_TOKEN`
- `SESSION_COOKIE_NAME=knowdefend_session`
- `SESSION_TTL_HOURS=24`
- `ENTRA_TENANT_ID=0ff944de-8f67-453e-83c9-6aaa2b8bcf46`
- `ENTRA_PORTAL_CLIENT_ID=432551d9-bc40-4fe3-8174-1dbf500c1ef2`
- `ENTRA_PORTAL_CLIENT_SECRET`
- `OIDC_STATE_COOKIE_NAME=knowdefend_oidc_state`
- `OIDC_STATE_TTL_MINUTES=10`
- `CONTACT_THROTTLE_SECONDS=60`

## Flujo de configuración local

1. Copia o actualiza `api/local.settings.json`
2. Reemplaza todos los valores de ejemplo
3. Ejecuta:

```bash
cd api
npm run config:check
```

4. Inicia Functions:

```bash
npx func start --port 7172
```

Si quieres el flujo de navegador más parecido a producción, también inicia el proxy HTTPS local del frontend:

```bash
./scripts/start-local-services.sh
```

## Checklist de configuración productiva

- establecer `APP_BASE_URL` como `https://www.knowdefend.com`
- usar el connection string real de Storage
- usar el endpoint y key reales de Cosmos
- reemplazar el remitente de correo de ejemplo
- verificar despliegue solo sobre HTTPS
- confirmar que las cookies sean seguras en producción
- confirmar que los contenedores Blob tengan el nivel de acceso correcto

## Validación posterior al despliegue

- confirmar que `https://www.knowdefend.com/` responde con el sitio nuevo
- confirmar que `https://www.knowdefend.com/portal/` responde
- confirmar que contacto funciona y crea registros en `leads`
- confirmar que Entra rechaza cuentas fuera del tenant KnowDefend
- confirmar que el primer login del tenant aparece como `pending` en `/admin/`
- aprobar el usuario y confirmar que el siguiente login Entra crea sesión
- confirmar que logout elimina la sesión
- confirmar que `/admin/` solo carga después de ingresar `ADMIN_API_TOKEN`
- confirmar que el dashboard admin puede listar y actualizar usuarios del portal
- confirmar que las respuestas incluyen CSP y otros headers de seguridad

## Sincronización de documentos privados

Cuando `BLOB_STORAGE_CONNECTION_STRING` y `BLOB_CONTAINER_PRIVATE_DOCS` estén configurados, la documentación interna puede cargarse al Blob privado y registrarse en Cosmos con:

```bash
cd api
npm run docs:sync-private
```

Ese script sube los documentos internos actuales y crea registros privados de metadata en Cosmos `documents`.

## Setup de Application Insights

La app actual de Functions ya quedó preparada para usar la integración nativa entre Azure Functions y Application Insights.

Setting requerido en producción:

- `APPLICATIONINSIGHTS_CONNECTION_STRING`

Cambios ya aplicados en código:

- `api/host.json` habilita logging y sampling para Application Insights
- los flujos de contacto, auth, admin, sesión, logout, listado de documentos y descarga de documentos emiten logs estructurados usando `context.log`
- esas trazas deberían aparecer en Application Insights en cuanto el connection string quede configurado en la Static Web App

## Próximas tareas inmediatas

- decidir si se consolidan los recursos productivos en un solo resource group
- agregar smoke checks para despliegues productivos

## Flujo del dashboard admin

El dashboard administrativo permite aprobar o deshabilitar usuarios después de que Entra valida su identidad del tenant.

Flujo:

1. abrir `/admin/`
2. pegar `ADMIN_API_TOKEN`
3. el navegador guarda el token solo en session storage
4. el frontend envía `X-Admin-Token` a `GET /api/portal-users`
5. `POST` o `PATCH` actualiza el container `users` en Cosmos DB
6. los usuarios aprobados pueden recibir sesión del portal en su siguiente login Entra

Notas operativas:

- no reutilizar el token admin como token de sesión de usuario
- rotar `ADMIN_API_TOKEN` si queda expuesto fuera de operadores confiables
- mantener el dashboard detrás de HTTPS en producción y en pruebas locales
