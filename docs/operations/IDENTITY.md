# Identity provider and deployment configuration

## Local OIDC

For the marketplace integration run, use the [disposable HTTPS fixture and PostgreSQL 17](../frontend/TESTING.md#marketplace-on-postgresql).

To inspect the sample Keycloak realm locally, start `compose.yaml` together with
`compose.auth.yaml`. Put temporary local values in `.env` (never commit `.env`):

```sh
KC_BOOTSTRAP_ADMIN_USERNAME=admin
KC_BOOTSTRAP_ADMIN_PASSWORD=replace_with_local_password
AUTH_OIDC_CLIENT_SECRET=replace_with_local_client_secret
KEYCLOAK_PORT=8081
```

Then run:

```sh
docker compose -f compose.yaml -f compose.auth.yaml up --build
```

The imported realm in `infra/keycloak/damtap-realm.json` creates:

- Realm issuer: `http://127.0.0.1:8081/realms/damtap`
- Confidential client: `damtap-web` with PKCE `S256`, `client_secret_basic`, and `prompt=create` registration
- Redirect URI: `http://127.0.0.1:3000/api/auth/callback`
- Access-token audience mapper: `damtap-api`

Next and Spring both require an HTTPS issuer when OIDC is enabled. The HTTP-only
Keycloak overlay exposes the realm for inspection. For application login against
Keycloak, configure an HTTPS hostname for the realm and trust its certificate in
both runtimes. Use that same issuer in discovery, token claims and both app configurations.

## Hosted deployment

Deploy Next.js on a persistent runtime for a single-instance pilot. The current OIDC flow and session store are process-local. Multiple instances require a shared TTL-backed session store. Configure verified TLS, a trusted issuer and the exact callback URI.

### Environment variables

- **Backend:** `SPRING_PROFILES_ACTIVE=prod`, `DB_URL` (Neon JDBC URL: `jdbc:postgresql://<host>/neondb?sslmode=require&channel_binding=require`), `DB_USER`, `DB_PASSWORD`, `CUSTOMER_JWT_ISSUER` (`https://...`), `CUSTOMER_JWT_AUDIENCE` (e.g. `https://api.damtap.kz` or `damtap-api`), `ADMIN_OIDC_SUBJECTS`, `PRICING_STRATEGY=dynamic`.
- **Frontend:** `BACKEND_URL` (`https://<backend-host>`), `NEXT_PUBLIC_AUTH_ENABLED=true`, `AUTH_ORIGIN` (`https://<vercel-domain>`), `CUSTOMER_JWT_ISSUER`, `CUSTOMER_JWT_AUDIENCE`, `AUTH_OIDC_AUDIENCE_PARAMETER` (`resource` for Logto / RFC 8707, `audience` for Auth0), `AUTH_OIDC_CLIENT_ID`, `AUTH_OIDC_CLIENT_SECRET`, and optional `AUTH_UPSTREAM_TIMEOUT_MS` (`1000`–`30000`, default `5000`).
- **OIDC Provider callback URL:** `https://<vercel-domain>/api/auth/callback`.

> **Logto compatibility:** Default Logto Cloud tenants sign tokens with `ES384` (ECDSA P-384) and use RFC 8707 `resource` indicators on both `/auth` and `/token`. Both the Next.js OIDC gateway (`features/auth/server/oidc.ts`) and Spring Security (`CustomerSecurity.buildJwkSetDecoder`) accept `RS256`, `ES256`, and `ES384` asymmetric tokens, and the gateway forwards `resource` on token exchange when `AUTH_OIDC_AUDIENCE_PARAMETER=resource`. For registration with `AUTH_OIDC_AUDIENCE_PARAMETER=resource`, the gateway sends `prompt=login&first_screen=register` instead of `prompt=create` (which Logto Cloud rejects as unsupported).

See [docs/frontend/AUTH.md](../frontend/AUTH.md) for the exact Next.js gateway contract.
