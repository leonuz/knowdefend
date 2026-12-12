# Entra OIDC Production Record

Last verified: 2026-12-12

## Production status

- Portal: `https://www.knowdefend.com/portal/`
- Admin dashboard: `https://www.knowdefend.com/admin/`
- Azure Static Web App: `test/knowdefend`
- SKU: `Free`
- OIDC implementation commit: `93c6828`
- Production documentation commit: `9f44151`
- Deployment workflow runs: `48951154165`, `48951429574`

## Entra tenant and applications

Tenant:

- tenant ID: `0ff944de-8f67-453e-83c9-6aaa2b8bcf46`
- custom domain: `knowdefend.com`

Portal application:

- display name: `knowdefend-portal`
- client ID: `432551d9-bc40-4fe3-8174-1dbf500c1ef2`
- application object ID: `066b4f1b-55f9-4aa9-a345-0b7bf1478ee3`
- service principal object ID: `d41daa3c-2551-4fe3-98f0-c32e829203fa`
- account audience: this organizational directory only
- client credential rotation deadline: `2029-12-11`

Automation application:

- display name: `knowdefend-oidc-automation`
- client ID: `a6708c23-d4e7-4080-9827-b560e4003302`
- application object ID: `b57ca88b-bee1-4784-bd14-1092292975a1`
- service principal object ID: `2c67ab10-0a1d-45b9-a94a-07f8225c796f`
- certificate expiration: `2029-12-11T06:32:21Z`

## Registered URIs

Authorization callbacks:

- `https://www.knowdefend.com/api/oidc-callback`
- `https://sniperhack.uzc/api/oidc-callback`

Post-logout returns:

- `https://www.knowdefend.com/portal/`
- `https://sniperhack.uzc/portal/`

## Permissions

- Microsoft Graph application permission: `Application.ReadWrite.OwnedBy`
- Azure RBAC role: `Contributor`
- Azure RBAC scope: only the Static Web App resource `test/knowdefend`

Do not widen the Azure role to the resource group or subscription. Automation must not change the `Free` SKU.

## Production settings

The Static Web App backend has these OIDC settings:

- `APP_BASE_URL=https://www.knowdefend.com`
- `ENTRA_TENANT_ID`
- `ENTRA_PORTAL_CLIENT_ID`
- `ENTRA_PORTAL_CLIENT_SECRET`
- `OIDC_STATE_COOKIE_NAME=knowdefend_oidc_state`
- `OIDC_STATE_TTL_MINUTES=10`

The obsolete `MAGIC_LINK_TTL_MINUTES` and `MAGIC_LINK_THROTTLE_SECONDS` settings were removed. Secret values are never stored in Git.

## Access flow

1. Entra authenticates a user from the KnowDefend tenant.
2. The first valid sign-in creates or updates a Cosmos user with status `pending`.
3. An operator reviews the user in `/admin/` and selects `approved` or `disabled`.
4. Only an approved user receives the `knowdefend_session` cookie.
5. Logout deletes the Cosmos session, expires the cookie, and invokes the Entra logout endpoint.

## Verification completed

- production portal contains the Entra interface and no magic-link form
- `/api/oidc-login` returns `302` to the expected tenant, client, and production callback
- `/api/portal-users` returns `401` without the admin token and `200` with it
- `/api/logout` returns the tenant logout URL and production portal return URI
- `/api/request-magic-link` and `/api/verify-magic-link` return `404`
- automated API tests pass
- production resource remains on the `Free` SKU

## Secret and recovery boundaries

- local secret material is under the ignored `.secrets/` directory with mode `600`
- local Functions settings are in ignored `api/local.settings.json`
- the pre-change production app-settings backup is stored locally under `.secrets/`
- tenant/application identifiers and certificate metadata are also recorded in Keeper
- never commit client secrets, private keys, admin tokens, Cosmos keys, or production app-settings backups

See also:

- [Architecture](./architecture.md)
- [Azure setup](./azure-setup.md)
- [Security checklist](./security.md)
