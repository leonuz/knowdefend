# Registro productivo de Entra OIDC

Última verificación: 2026-12-12

## Estado productivo

- Portal: `https://www.knowdefend.com/portal/`
- Dashboard admin: `https://www.knowdefend.com/admin/`
- Azure Static Web App: `test/knowdefend`
- SKU: `Free`
- Commit de implementación OIDC: `93c6828`
- Commit de documentación productiva: `9f44151`
- Workflows de despliegue: `48951154165`, `48951429574`

## Tenant y aplicaciones Entra

Tenant:

- tenant ID: `0ff944de-8f67-453e-83c9-6aaa2b8bcf46`
- dominio personalizado: `knowdefend.com`

Aplicación del portal:

- display name: `knowdefend-portal`
- client ID: `432551d9-bc40-4fe3-8174-1dbf500c1ef2`
- application object ID: `066b4f1b-55f9-4aa9-a345-0b7bf1478ee3`
- service principal object ID: `d41daa3c-2551-4fe3-98f0-c32e829203fa`
- audiencia: solo este directorio organizacional
- fecha límite de rotación del client secret: `2029-12-11`

Aplicación de automatización:

- display name: `knowdefend-oidc-automation`
- client ID: `a6708c23-d4e7-4080-9827-b560e4003302`
- application object ID: `b57ca88b-bee1-4784-bd14-1092292975a1`
- service principal object ID: `2c67ab10-0a1d-45b9-a94a-07f8225c796f`
- expiración del certificado: `2029-12-11T06:32:21Z`

## URIs registradas

Callbacks de autorización:

- `https://www.knowdefend.com/api/oidc-callback`
- `https://sniperhack.uzc/api/oidc-callback`

Retornos después de logout:

- `https://www.knowdefend.com/portal/`
- `https://sniperhack.uzc/portal/`

## Permisos

- Permiso de aplicación Microsoft Graph: `Application.ReadWrite.OwnedBy`
- Rol Azure RBAC: `Contributor`
- Alcance Azure RBAC: solamente el recurso Static Web App `test/knowdefend`

No ampliar el rol Azure al resource group ni a la suscripción. La automatización no debe cambiar el SKU `Free`.

## Settings productivos

El backend de la Static Web App tiene estos settings OIDC:

- `APP_BASE_URL=https://www.knowdefend.com`
- `ENTRA_TENANT_ID`
- `ENTRA_PORTAL_CLIENT_ID`
- `ENTRA_PORTAL_CLIENT_SECRET`
- `OIDC_STATE_COOKIE_NAME=knowdefend_oidc_state`
- `OIDC_STATE_TTL_MINUTES=10`

Se eliminaron los settings obsoletos `MAGIC_LINK_TTL_MINUTES` y `MAGIC_LINK_THROTTLE_SECONDS`. Los secretos nunca se guardan en Git.

## Flujo de acceso

1. Entra autentica un usuario del tenant KnowDefend.
2. El primer login válido crea o actualiza un usuario Cosmos con estado `pending`.
3. Un operador revisa al usuario en `/admin/` y selecciona `approved` o `disabled`.
4. Solo un usuario aprobado recibe la cookie `knowdefend_session`.
5. Logout elimina la sesión Cosmos, expira la cookie e invoca el logout de Entra.

## Verificaciones completadas

- el portal productivo muestra Entra y no contiene formulario de magic link
- `/api/oidc-login` devuelve `302` al tenant, client y callback productivos correctos
- `/api/portal-users` devuelve `401` sin token admin y `200` con el token
- `/api/logout` devuelve el logout del tenant y el retorno al portal productivo
- `/api/request-magic-link` y `/api/verify-magic-link` devuelven `404`
- pasan las pruebas automáticas del API
- el recurso productivo continúa con SKU `Free`

## Límites de secretos y recuperación

- el material secreto local está en `.secrets/`, ignorado por Git y con modo `600`
- los settings locales de Functions están en `api/local.settings.json`, ignorado por Git
- el backup previo de app settings productivos está guardado localmente bajo `.secrets/`
- los identificadores del tenant/aplicaciones y metadata del certificado también están registrados en Keeper
- nunca commitear client secrets, private keys, tokens admin, claves Cosmos ni backups de app settings

Ver también:

- [Arquitectura](./architecture.es.md)
- [Setup de Azure](./azure-setup.es.md)
- [Checklist de seguridad](./security.md)
