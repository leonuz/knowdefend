# Azure Setup Guide

This document defines the Azure resources used by the current KnowDefend stack and the expected configuration for operating it safely.

## Target stack

- Azure Static Web Apps
- Azure Functions
- Azure Cosmos DB
- Azure Storage Account
- Azure Key Vault
- Azure Monitor / Application Insights
- Microsoft Entra ID
- Resend

## Current known deployment state

- public site and portal are deployed through Azure Static Web Apps
- the current production-facing SWA resource is `knowdefend`
- the SWA resource lives in the legacy resource group `test`
- newer backend-supporting resources live in `rg-knowdefend-dev`
- the Cosmos-backed contact flow is working end to end
- tenant-specific Entra OIDC is implemented locally and its app registration is configured
- Entra OIDC is deployed and validated at `https://www.knowdefend.com/portal/`
- the production Static Web App remains on the `Free` SKU

## Recommended creation order

1. Resource Group
2. Storage Account
3. Cosmos DB Account
4. Key Vault
5. Static Web App
6. Application Insights / Monitor connection
7. Microsoft Entra app registration
8. DNS and email sender setup for Resend

## Resource checklist

### 1. Resource Group

Suggested names:

- `rg-knowdefend-prod`
- `rg-knowdefend-dev`

### 2. Storage Account

Use for:

- Azure Functions storage dependency
- Blob containers for documents

Suggested containers:

- `public-assets`
- `private-docs`

Required values:

- `AzureWebJobsStorage`

### 3. Cosmos DB

Current dev account:

- `cosmos-knowdefend-dev`

Use a single database for v1:

- `knowdefend`

Containers:

- `users`
- `auth`
- `leads`
- `documents`

Required values:

- `COSMOS_DB_ENDPOINT`
- `COSMOS_DB_KEY`
- `COSMOS_DB_DATABASE`
- `COSMOS_DB_CONTAINER_USERS`
- `COSMOS_DB_CONTAINER_AUTH`
- `COSMOS_DB_CONTAINER_LEADS`
- `COSMOS_DB_CONTAINER_DOCUMENTS`

### 4. Key Vault

Current dev vault:

- `kv-knowdefend-dev`

Store:

- `RESEND_API_KEY`
- Cosmos DB key
- storage connection string if you want to centralize it

Recommended app setting approach:

- keep Key Vault as the source of record for secrets
- for this stack, some values may still be entered directly into SWA environment variables for compatibility and operational simplicity

### 5. Azure Static Web App

Current production-facing SWA:

- `knowdefend`

Repository layout:

- app location: `app`
- api location: `api`

Expected output:

- public site under `/`
- portal under `/portal/`
- admin dashboard under `/admin/`
- serverless endpoints under `/api/*`

### 6. Application Insights / Monitor

Current dev resource:

- `appi-knowdefend-dev`

Track:

- failed contact requests
- rejected or failed OIDC authentication attempts
- auth verification failures
- unhandled Function exceptions

### 7. Microsoft Entra ID

Portal registration:

- display name: `knowdefend-portal`
- tenant ID: `0ff944de-8f67-453e-83c9-6aaa2b8bcf46`
- client ID: `432551d9-bc40-4fe3-8174-1dbf500c1ef2`
- application object ID: `066b4f1b-55f9-4aa9-a345-0b7bf1478ee3`
- service principal object ID: `d41daa3c-2551-4fe3-98f0-c32e829203fa`
- supported accounts: this organizational directory only

Redirect URIs:

- `https://www.knowdefend.com/api/oidc-callback`
- `https://sniperhack.uzc/api/oidc-callback`

Registered post-logout return URIs:

- `https://www.knowdefend.com/portal/`
- `https://sniperhack.uzc/portal/`

The client secret is excluded from Git. Its local source is `.secrets/knowdefend-portal.env`; production must receive it through Static Web App application settings or a Key Vault reference. Rotate it before `2029-12-11`.

Automation identity:

- display name: `knowdefend-oidc-automation`
- client ID: `a6708c23-d4e7-4080-9827-b560e4003302`
- service principal object ID: `2c67ab10-0a1d-45b9-a94a-07f8225c796f`
- Microsoft Graph: `Application.ReadWrite.OwnedBy`
- Azure RBAC: `Contributor`, scoped only to the Static Web App resource `test/knowdefend`

Do not widen the Azure role to the resource group or subscription. The resource-level role is used for production app settings only; automation must not change the `Free` SKU.

### 8. Resend

Required values:

- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `CONTACT_TO_EMAIL`

Notes:

- never expose the API key in the frontend
- verify the sender domain in Resend before production use

## Required production environment variables

Set these in the Static Web App production environment:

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

## Local configuration flow

1. Copy or update `api/local.settings.json`
2. Replace all placeholder values
3. Run:

```bash
cd api
npm run config:check
```

4. Start Functions:

```bash
npx func start --port 7172
```

If you want the closest production-like browser flow, also start the local HTTPS frontend proxy:

```bash
./scripts/start-local-services.sh
```

## Production configuration checklist

- set `APP_BASE_URL` to `https://www.knowdefend.com`
- use real storage connection string
- use real Cosmos endpoint and key
- replace placeholder email sender
- verify HTTPS-only deployment
- confirm cookies are secure in production
- confirm Blob containers have the correct access level

## Post-deploy validation

- confirm `https://www.knowdefend.com/` responds with the rebuilt site
- confirm `https://www.knowdefend.com/portal/` responds
- confirm contact submissions succeed and create `leads` records
- confirm Entra rejects accounts outside the KnowDefend tenant
- confirm a first tenant login appears as `pending` in `/admin/`
- approve the user and confirm the next Entra login creates a portal session
- confirm logout clears the session
- confirm `/admin/` loads only after entering `ADMIN_API_TOKEN`
- confirm the admin dashboard can list and update portal users
- confirm response headers include CSP, frame protection, and referrer policy

## Private docs sync

Once `BLOB_STORAGE_CONNECTION_STRING` and `BLOB_CONTAINER_PRIVATE_DOCS` are configured, internal documentation can be uploaded to the private Blob container and registered in Cosmos with:

```bash
cd api
npm run docs:sync-private
```

That script uploads the current internal docs and creates private metadata records in Cosmos `documents`.

## Application Insights setup

The current Functions app is prepared to use the native Azure Functions to Application Insights integration.

Required production setting:

- `APPLICATIONINSIGHTS_CONNECTION_STRING`

Current code changes already in place:

- `api/host.json` enables Application Insights logging and sampling settings
- the contact, auth, admin, session, logout, document list, and document download flows emit structured logs through `context.log`
- these traces should appear in Application Insights once the connection string is configured in the Static Web App environment

## Immediate next tasks

- decide whether to consolidate production resources into one resource group
- add smoke checks for production deploys

## Admin dashboard flow

The admin dashboard is an operator-only path for approving or disabling portal users after Entra validates their tenant identity.

Flow:

1. open `/admin/`
2. paste `ADMIN_API_TOKEN`
3. the browser stores the token only in session storage
4. the frontend sends `X-Admin-Token` to `GET /api/portal-users`
5. `POST` or `PATCH` updates the `users` container in Cosmos DB
6. approved users become eligible for a portal session on their next Entra sign-in

Operational notes:

- do not reuse the admin token as a user session token
- rotate `ADMIN_API_TOKEN` if it is exposed outside trusted operators
- keep the dashboard behind HTTPS in production and local testing
