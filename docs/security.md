# Security and Validation Checklist

## Controls currently implemented

### Frontend

- client-side validation for the contact form
- hidden honeypot field to reject basic bot submissions
- constrained input lengths for name, company, email, and message
- no inline scripts or third-party assets
- strict Content Security Policy in `app/staticwebapp.config.json`

### Backend

- shared validation for email, name, company, service, and message
- server-side rejection of malformed or incomplete payloads
- honeypot rejection on the contact flow
- basic rate limiting using Cosmos-backed TTL records
- tenant-specific Microsoft Entra OIDC discovery and token validation
- Authorization Code flow with PKCE, state, and nonce validation
- one-time, ten-minute OIDC transaction records in Cosmos
- approved-user enforcement before portal session creation
- token-protected admin endpoints for portal access management
- hashed, random session tokens
- secure, HttpOnly, SameSite cookies
- `Cache-Control: no-store` for auth and form endpoints
- structured telemetry for contact, auth, admin, and document flows

## Validation tests already added

- input validation tests in `api/tests/validation.test.js`
- cookie and token helper tests in `api/tests/http-auth.test.js`
- handler coverage for contact, OIDC pending/approved outcomes, admin users, and documents

## Manual security tests to run after Azure deployment

1. Contact form validation
- submit empty fields
- submit an invalid email
- submit a message shorter than 20 characters
- submit unsupported characters in name/company
- confirm backend returns `400`

2. Contact throttling
- send the same contact request twice within the throttle window
- confirm second request returns `429`

3. OIDC tenant restriction
- attempt sign-in with a Microsoft personal account or an account outside the KnowDefend tenant
- confirm Entra or the callback denies access and no Cosmos session is created

4. Approval gate
- sign in for the first time with a valid tenant user
- confirm the account appears as `pending` in `/admin/` and receives no session
- approve the account, sign in again, and confirm a session is created
- disable the account and confirm subsequent access is denied

5. Session security
- confirm session cookie is `Secure`, `HttpOnly`, and `SameSite=Lax`
- confirm `/api/me` returns unauthenticated after logout

6. Admin access control
- open `/admin/`
- confirm the dashboard stays locked until `ADMIN_API_TOKEN` is entered
- confirm `/api/portal-users` returns `401` without a token and works with the correct token
- approve and disable a user, then confirm the updated status controls session eligibility

7. Blob access model
- verify public documents only come from the public container
- verify private documents are not directly enumerable
- if SAS URLs are used later, confirm short expiration and limited permissions

8. Secret handling
- verify `ENTRA_PORTAL_CLIENT_SECRET`, `RESEND_API_KEY`, and Cosmos credentials are not in repo or frontend
- verify production secrets come from app settings or Key Vault references

9. Headers
- confirm CSP, X-Frame-Options, Referrer-Policy, and Permissions-Policy are present in production responses

## Recommended next security steps

- add a signed session secret for cookie-bound session integrity if you later need stronger session guarantees
- add document authorization checks before exposing private Blob content
- add deployment-stage smoke tests against production endpoints
