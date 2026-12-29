# OIDC setup and free cloud hosting

GitHub provides source hosting, pull requests, CI runners (including temporary PostgreSQL
containers inside GitHub Actions), and container registry (GHCR), but it does **not** host
managed PostgreSQL databases or an external RS256 OIDC identity provider.

## 1. Local OIDC options

For the three-role integration run, use the [disposable HTTPS fixture and PostgreSQL 17](../frontend/TESTING.md#marketplace-on-postgresql).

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

## 2. Recommended free cloud stack for student deployment

| Layer                | Free service                                                   | Why it fits DamTap                                                                                                                                      |
| -------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PostgreSQL 17**    | [Neon](https://neon.tech)                                      | Managed serverless PostgreSQL 17 with TLS (`sslmode=require`/`verify-full`), free tier, branching for test migrations                                   |
| **OIDC / Auth**      | [Logto Cloud](https://logto.io) or [Auth0](https://auth0.com)  | Free HTTPS discovery & JWKS, `RS256`/`ES256`/`ES384` JWT access tokens with custom `aud`, PKCE `S256`, `client_secret_basic`, self-service registration |
| **Spring Boot API**  | [Render](https://render.com) or [Koyeb](https://www.koyeb.com) | Free container hosting directly from `backend/Dockerfile` with HTTPS ingress                                                                            |
| **Next.js Frontend** | [Vercel](https://vercel.com) (already connected)               | Automatic preview/production deploys; requires `BACKEND_URL` and OIDC env vars in project settings                                                      |

### Environment variables checklist (cloud)

- **Backend (Render / Koyeb):** `SPRING_PROFILES_ACTIVE=prod`, `DB_URL` (Neon JDBC URL: `jdbc:postgresql://<host>/neondb?sslmode=require&channel_binding=require`), `DB_USER`, `DB_PASSWORD`, `CUSTOMER_JWT_ISSUER` (`https://...`), `CUSTOMER_JWT_AUDIENCE` (e.g. `https://api.damtap.kz` or `damtap-api`), `ADMIN_OIDC_SUBJECTS`, `PRICING_STRATEGY=dynamic`.
- **Frontend (Vercel):** `BACKEND_URL` (`https://<backend-host>`), `NEXT_PUBLIC_AUTH_ENABLED=true`, `AUTH_ORIGIN` (`https://<vercel-domain>`), `CUSTOMER_JWT_ISSUER`, `CUSTOMER_JWT_AUDIENCE`, `AUTH_OIDC_AUDIENCE_PARAMETER` (`resource` for Logto / RFC 8707, `audience` for Auth0), `AUTH_OIDC_CLIENT_ID`, `AUTH_OIDC_CLIENT_SECRET`, and optional `AUTH_UPSTREAM_TIMEOUT_MS` (`1000`–`30000`, default `5000`; `15000` is recommended on cold-starting free tiers).
- **OIDC Provider callback URL:** `https://<vercel-domain>/api/auth/callback`.

> **Logto compatibility:** Default Logto Cloud tenants sign tokens with `ES384` (ECDSA P-384) and use RFC 8707 `resource` indicators on both `/auth` and `/token`. Both the Next.js OIDC gateway (`features/auth/server/oidc.ts`) and Spring Security (`CustomerSecurity.buildJwkSetDecoder`) accept `RS256`, `ES256`, and `ES384` asymmetric tokens, and the gateway forwards `resource` on token exchange when `AUTH_OIDC_AUDIENCE_PARAMETER=resource`. For registration with `AUTH_OIDC_AUDIENCE_PARAMETER=resource`, the gateway sends `prompt=login&first_screen=register` instead of `prompt=create` (which Logto Cloud rejects as unsupported).

See [docs/frontend/AUTH.md](../frontend/AUTH.md) for the exact Next.js gateway contract.
