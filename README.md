# KnowDefend

KnowDefend is the web platform for Defense Security LLC.

The project uses a clean Azure-based stack with:

- a public marketing site
- a secure client portal
- Azure Functions for backend workflows
- Cosmos DB for users, sessions, and leads
- Azure Blob Storage for future public and private documents
- Resend for transactional email

## Project goals

- present a more credible cybersecurity brand
- keep the frontend simple and maintainable
- add secure contact and authentication flows
- prepare a structure that can grow into a client-facing portal
- validate security controls before production deployment

## Current architecture

### Frontend

- `app/` is the Azure Static Web Apps frontend root
- `app/index.html` is the public homepage
- `app/portal/index.html` is the portal entry point

### Backend

- `api/contact` handles contact requests
- `api/oidc-login` starts Microsoft Entra Authorization Code + PKCE sign-in
- `api/oidc-callback` validates Entra identity, records access requests, and creates approved sessions
- `api/me` returns current session state
- `api/logout` clears sessions
- `api/admin-users` manages portal user status behind an admin token

### Supporting services

- Azure Static Web Apps for hosting
- Azure Functions for backend endpoints
- Azure Cosmos DB for application data
- Azure Blob Storage for future document storage
- Azure Key Vault for secrets
- Azure Monitor / Application Insights for telemetry
- Resend for email delivery

## Repository structure

```text
app/      Public site and portal frontend
api/      Azure Functions backend
concepts/ Design exploration and prototypes
docs/     Architecture and security notes
```

## Local development

### Frontend preview

From the repository root:

```bash
python3 -m http.server 4173 --directory /home/codex/knowdefend
```

Useful paths:

- `/app/`
- `/app/portal/`
- `/concepts/`

### Backend

Install dependencies:

```bash
cd api
npm install
```

Run tests:

```bash
npm test
```

Run Azure Functions locally:

```bash
npx func start --port 7172
```

You will need a real `local.settings.json` based on `api/local.settings.example.json` to exercise the full backend flow.

For the closest production-like local loop, start the HTTPS frontend proxy and the Functions host together:

```bash
./scripts/start-local-services.sh
```

That script starts the API on `7172` and serves the app over HTTPS through `scripts/dev-https-server.js`, including `/api/*` proxying.

### Portal access control

Portal access is closed by default. Entra authenticates accounts from the KnowDefend tenant; the first successful identity validation records the user as `pending` in Cosmos DB. Only users with `status: "approved"` receive a portal session.

Approve or disable a user from `api/`:

```bash
npm run user:status -- client@example.com approved "Client Name" "Client Company"
npm run user:status -- client@example.com disabled
```

You can also use the admin dashboard at `/admin/`. Configure `ADMIN_API_TOKEN` as a long random application setting in Azure Static Web Apps, then paste that token into the dashboard to list pending users and change their status.

The admin flow is intentionally token-based rather than session-based:

- the token is entered once per browser session
- the browser sends it only as `X-Admin-Token`
- the backend validates it against `ADMIN_API_TOKEN`
- approved or disabled status changes update the `users` container, which controls who can receive a portal session

## Security status

The project already includes:

- client and server-side validation
- honeypot fields for basic bot rejection
- request throttling for contact requests
- tenant-specific Microsoft Entra OIDC with Authorization Code flow, PKCE, state, and nonce validation
- explicit approved-user enforcement after Entra authentication
- a token-protected admin dashboard for managing portal access
- hashed session tokens and short-lived OIDC transaction records
- secure cookie settings
- restrictive security headers
- structured telemetry hooks for contact, auth, admin, session, logout, and document flows
- automated validation tests

See:

- [docs/architecture.md](./docs/architecture.md)
- [docs/entra-oidc-production.md](./docs/entra-oidc-production.md)
- [docs/security.md](./docs/security.md)
- [docs/azure-setup.md](./docs/azure-setup.md)

## Deployment direction

The current deployment target is Azure Static Web Apps with integrated Azure Functions.

The GitHub workflow is configured in:

- `.github/workflows/azure-static-web-apps-zealous-bush-0668be510.yml`

## Status

The rebuilt site is deployed and serving production traffic.

- public site: `https://www.knowdefend.com/`
- portal: `https://www.knowdefend.com/portal/`
- admin dashboard: `https://www.knowdefend.com/admin/`
- contact flow: working
- Entra OIDC auth flow: deployed and validated in production
- admin user-management flow: working

Infrastructure cleanup and expanded deployment smoke checks are still pending.
