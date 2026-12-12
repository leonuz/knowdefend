# KnowDefend V1 Architecture

This document describes the production-oriented Azure architecture currently used by KnowDefend, plus the near-term services already provisioned for the next phase.

## Current deployed surface

- Public site: `https://www.knowdefend.com/`
- Portal: `https://www.knowdefend.com/portal/`
- Admin dashboard: `https://www.knowdefend.com/admin/`
- Frontend root: `app/`
- Integrated serverless backend: `api/`
- Deployment workflow: `.github/workflows/azure-static-web-apps-zealous-bush-0668be510.yml`

## Azure resource inventory

| Service | Azure resource | Purpose | Current usage |
|---|---|---|---|
| Azure Static Web Apps | `knowdefend` | Hosts the public site and integrated Functions API | Active production entry point |
| Azure Functions (integrated with SWA) | `api/` inside SWA deploy | Serverless backend for contact, auth, session lookup, and logout | Active |
| Azure Cosmos DB for NoSQL | `cosmos-knowdefend-dev` | Stores users, auth records, leads, and document metadata | Active |
| Azure Key Vault | `kv-knowdefend-dev` | Stores operational secrets such as API keys and connection strings | Provisioned |
| Azure Application Insights | `appi-knowdefend-dev` | Telemetry and diagnostics target for future hardening | Provisioned |
| Azure Storage Account / Blob | dev storage account in `rg-knowdefend-dev` | Required for Functions storage and future document containers | Provisioned for platform use; Blob content strategy is planned |
| Microsoft Entra ID | tenant `0ff944de-8f67-453e-83c9-6aaa2b8bcf46` | Tenant-specific OIDC identity provider | Configured |
| Resend | external service | Transactional delivery for contact email | Active |

## Resource group layout

- `test`
  - contains the existing production-facing Static Web App `knowdefend`
- `rg-knowdefend-dev`
  - contains the newer supporting platform resources for Cosmos, Key Vault, Application Insights, and storage

This split works technically, but it is an operational compromise. A later cleanup should consolidate production resources into a single production resource group.

## High-level component diagram

```mermaid
flowchart LR
    U[User Browser]
    DNS[DNS and Custom Domain\nwww.knowdefend.com]
    SWA[Azure Static Web Apps\nknowdefend]
    FE[Static frontend\napp/]
    API[Integrated Azure Functions\napi/*]
    COSMOS[Azure Cosmos DB\ncosmos-knowdefend-dev]
    KV[Azure Key Vault\nkv-knowdefend-dev]
    APPI[Application Insights\nappi-knowdefend-dev]
    STORAGE[Azure Storage / Blob]
    ENTRA[Microsoft Entra ID\nOIDC]
    RESEND[Resend]

    U --> DNS
    DNS --> SWA
    SWA --> FE
    FE --> API
    API <--> ENTRA
    API --> COSMOS
    API --> RESEND
    API -. secrets and future config .-> KV
    API -. telemetry .-> APPI
    API -. future document flows .-> STORAGE
```

## Deployment diagram

```mermaid
flowchart TD
    GH[GitHub repo\nleonuz/knowdefend]
    WF[GitHub Actions\nazure-static-web-apps-zealous-bush-0668be510.yml]
    SWA[Azure Static Web App\nknowdefend]
    APP[Static frontend deploy\napp/]
    FUNC[Functions deploy\napi/]
    DOMAIN[Custom domain\nwww.knowdefend.com]

    GH --> WF
    WF --> SWA
    SWA --> APP
    SWA --> FUNC
    DOMAIN --> SWA
```

## UML-style service model

```mermaid
classDiagram
    class StaticWebApp {
      +name: knowdefend
      +serves app/
      +integrates api/
      +custom domain: www.knowdefend.com
    }

    class AzureFunctions {
      +contact()
      +oidcLogin()
      +oidcCallback()
      +me()
      +logout()
    }

    class CosmosDB {
      +database: knowdefend
      +container: users
      +container: auth
      +container: leads
      +container: documents
    }

    class KeyVault {
      +secret: resend-api-key
      +secret: cosmos-db-key
      +secret: storage-connection-string
    }

    class ApplicationInsights {
      +request telemetry
      +error telemetry
      +auth diagnostics
    }

    class BlobStorage {
      +container: public-assets
      +container: private-docs
    }

    class Resend {
      +send contact email
    }

    class EntraID {
      +authenticate tenant identity
      +issue OIDC authorization code
      +publish signing keys
    }

    StaticWebApp --> AzureFunctions
    AzureFunctions --> CosmosDB
    AzureFunctions --> EntraID
    AzureFunctions --> Resend
    AzureFunctions ..> KeyVault
    AzureFunctions ..> ApplicationInsights
    AzureFunctions ..> BlobStorage
```

## Runtime responsibilities

### Frontend

- `app/index.html` is the public marketing site
- `app/portal/index.html` is the portal entry point
- `app/scripts/main.js` handles the contact form
- `app/scripts/portal.js` handles auth state, Entra sign-in redirects, and logout
- `app/staticwebapp.config.json` defines security headers, routing, and navigation fallback

### Backend

- `api/contact`
  - validates input
  - rejects honeypot/bad payloads
  - stores lead records in Cosmos `leads`
  - sends notification email through Resend
- `api/oidc-login`
  - generates state, nonce, and a PKCE verifier/challenge
  - stores the short-lived OIDC transaction in Cosmos `auth`
  - redirects to the tenant-specific Entra authorization endpoint
- `api/oidc-callback`
  - validates state, nonce, PKCE, token signature, issuer, and tenant
  - records first-time tenant users as `pending`
  - creates a session only when the Cosmos user status is `approved`
  - sets the `knowdefend_session` cookie and redirects to `/portal/`
- `api/me`
  - reads the session cookie
  - looks up the session in Cosmos
  - returns the authenticated user state
- `api/logout`
  - deletes the session record
  - expires the cookie
- `api/admin-users`
  - requires `ADMIN_API_TOKEN`
  - lists portal users by status
  - updates user status to `approved`, `pending`, or `disabled`
  - controls who can receive portal sessions after Entra authentication

## Sequence diagram: contact flow

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant SWA as Static Web App
    participant Contact as api/contact
    participant Cosmos as Cosmos DB leads
    participant Resend

    User->>Browser: Submit contact form
    Browser->>SWA: POST /api/contact
    SWA->>Contact: Invoke Function
    Contact->>Contact: Validate payload and honeypot
    Contact->>Cosmos: Upsert lead document
    Contact->>Resend: Send contact email
    Contact-->>Browser: 200 JSON response
```

## Sequence diagram: admin approval flow

```mermaid
sequenceDiagram
    actor Admin
    participant Browser
    participant SWA as Static Web App
    participant AdminAPI as api/portal-users
    participant Cosmos as Cosmos DB users

    Admin->>Browser: Open /admin/
    Admin->>Browser: Enter ADMIN_API_TOKEN
    Browser->>SWA: GET /api/portal-users?status=pending + X-Admin-Token
    SWA->>AdminAPI: Invoke Function
    AdminAPI->>AdminAPI: Validate token
    AdminAPI->>Cosmos: Query users by status
    AdminAPI-->>Browser: 200 JSON list

    Admin->>Browser: Approve or disable user
    Browser->>SWA: PATCH /api/portal-users + X-Admin-Token
    SWA->>AdminAPI: Invoke Function
    AdminAPI->>Cosmos: Update user record
    AdminAPI-->>Browser: 200 JSON updated user
```

## Sequence diagram: Entra OIDC authentication flow

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant SWA as Static Web App
    participant Login as api/oidc-login
    participant Entra as Microsoft Entra ID
    participant Callback as api/oidc-callback
    participant Me as api/me
    participant Logout as api/logout
    participant Cosmos as Cosmos DB auth/users

    User->>Browser: Sign in with Microsoft
    Browser->>SWA: GET /api/oidc-login
    SWA->>Login: Invoke Function
    Login->>Cosmos: Store state, nonce, and PKCE verifier
    Login-->>Browser: Redirect to tenant authorization endpoint
    Browser->>Entra: Authenticate user and consent
    Entra-->>Browser: Authorization code callback
    Browser->>SWA: GET /api/oidc-callback
    SWA->>Callback: Invoke Function
    Callback->>Entra: Exchange code using PKCE
    Callback->>Callback: Validate token and tenant
    Callback->>Cosmos: Upsert pending/known user
    alt user approved
        Callback->>Cosmos: Create session record
        Callback-->>Browser: Redirect + session cookie
    else pending or disabled
        Callback-->>Browser: Redirect without session
    end

    Browser->>SWA: GET /api/me
    SWA->>Me: Invoke Function
    Me->>Cosmos: Read session and user data
    Me-->>Browser: Authenticated user JSON

    User->>Browser: Click logout
    Browser->>SWA: POST /api/logout
    SWA->>Logout: Invoke Function
    Logout->>Cosmos: Delete session record
    Logout-->>Browser: Expire cookie + Entra logout URL
```

## Environment and secret boundaries

### Static Web App application settings

These values are required in SWA environment variables:

- `APP_BASE_URL`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `CONTACT_TO_EMAIL`
- `COSMOS_DB_ENDPOINT`
- `COSMOS_DB_KEY`
- `COSMOS_DB_DATABASE`
- `COSMOS_DB_CONTAINER_USERS`
- `COSMOS_DB_CONTAINER_AUTH`
- `COSMOS_DB_CONTAINER_LEADS`
- `COSMOS_DB_CONTAINER_DOCUMENTS`
- `SESSION_COOKIE_NAME`
- `SESSION_TTL_HOURS`
- `ENTRA_TENANT_ID`
- `ENTRA_PORTAL_CLIENT_ID`
- `ENTRA_PORTAL_CLIENT_SECRET`
- `OIDC_STATE_COOKIE_NAME`
- `OIDC_STATE_TTL_MINUTES`
- `CONTACT_THROTTLE_SECONDS`

### Key Vault role

Key Vault currently acts as the secret source of record for sensitive values, even if some settings are still entered directly into SWA environment variables for compatibility and operational simplicity.

## Cosmos data model

### `users`

```json
{
  "id": "user_name@example.com",
  "type": "user",
  "email": "name@example.com",
  "name": "Name",
  "company": "Company",
  "status": "pending",
  "entraObjectId": "entra-object-id",
  "entraTenantId": "0ff944de-8f67-453e-83c9-6aaa2b8bcf46",
  "createdAt": "2026-03-21T00:00:00.000Z",
  "updatedAt": "2026-03-21T00:00:00.000Z"
}
```

### `auth`

Short-lived OIDC transaction and session records share the same container and are separated by `type`.

```json
{
  "id": "session_xxx",
  "type": "session",
  "email": "name@example.com",
  "tokenHash": "sha256",
  "expiresAt": "2026-03-22T00:00:00.000Z",
  "ttl": 86400
}
```

### `leads`

```json
{
  "id": "lead_xxx",
  "type": "lead",
  "name": "Name",
  "email": "name@example.com",
  "company": "Company",
  "service": "ai-security",
  "message": "Need review",
  "createdAt": "2026-03-21T00:00:00.000Z"
}
```

### `documents`

```json
{
  "id": "doc_case_study_ai_guardrails",
  "visibility": "public",
  "title": "AI Guardrails Case Study",
  "slug": "ai-guardrails-case-study",
  "blobPath": "public-assets/case-studies/ai-guardrails.pdf",
  "contentType": "application/pdf",
  "tags": ["ai", "case-study"],
  "publishedAt": "2026-03-21T00:00:00.000Z"
}
```

## Future Blob storage model

Keep site branding inside `app/assets/`.

Use Blob Storage for:

- public case studies
- brochures
- technical sheets
- private client documents
- future customer uploads

Suggested containers:

- `public-assets`
- `private-docs`

## Operational notes

- The site is live on the legacy SWA resource while newer data-platform resources live in a newer resource group.
- The current production path is stable enough for v1, but infrastructure consolidation is still worth doing.
- Application Insights is provisioned, and Functions now emit structured security and workflow logs through `context.log`.
