# Identity provider and deployment configuration

## Local OIDC

For the marketplace integration run, use the [disposable HTTPS fixture and PostgreSQL 17](../frontend/TESTING.md#marketplace-on-postgresql).

### Logto Cloud with `make dev`

1. In Logto Console, create a **Traditional web** application for local DamTap
   development. Add `http://127.0.0.1:3000/api/auth/callback` under **Redirect URIs**.
   For an isolated identity directory, use a development tenant.
2. Under **API resources**, select or create a development DamTap API resource.
   Copy its exact **API identifier**. Under **Sign-in experience**, enable user
   registration and configure the sign-up identifiers and verification methods
   used by your tenant.
3. Add the following to the ignored `.env.local`. Use the issuer returned by
   the tenant's OIDC discovery document (typically
   `https://<tenant-id>.logto.app/oidc`). Copy the **App ID** and **App Secret**
   from the development application. Generate the optional session secret
   locally if sessions should survive Next.js restarts.

   ```dotenv
   NEXT_PUBLIC_AUTH_ENABLED=true
   CUSTOMER_JWT_ISSUER=https://<tenant-id>.logto.app/oidc
   CUSTOMER_JWT_AUDIENCE=<exact-API-identifier>
   AUTH_OIDC_AUDIENCE_PARAMETER=resource
   AUTH_OIDC_CLIENT_ID=<development-App-ID>
   AUTH_OIDC_CLIENT_SECRET=<development-App-Secret>
   # AUTH_SESSION_SECRET=<random-secret-at-least-32-characters>
   ```

4. Stop the previous local stack before running `make dev`, then open
   `http://127.0.0.1:3000`. If you choose a different frontend port, register its
   exact callback URI. Use the host printed by the launcher. Next.js and Spring
   receive the same issuer and audience.

The launcher reports missing setting names. Backend readiness checks database
access and application readiness. OIDC discovery is checked when sign-in starts.
A working session endpoint alone does not verify the provider. Signing out clears
the DamTap session. A provider SSO session may still be active.

### Local Keycloak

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
For `make dev`, set the HTTPS realm URL as `CUSTOMER_JWT_ISSUER`, set
`CUSTOMER_JWT_AUDIENCE=damtap-api`, use the realm client's ID and secret, and
leave `AUTH_OIDC_AUDIENCE_PARAMETER` empty. Enable registration in the realm
and keep the exact callback URI registered on the client.

## Hosted deployment

Configure verified TLS, a trusted issuer and the exact callback URI.

For serverless or multi-instance deployments, set the same `AUTH_SESSION_SECRET`
on every Next.js instance serving the deployment. The gateway stores the OIDC
flow and session in AES-256-GCM encrypted `HttpOnly` cookies, so
`/api/auth/*`, `/partner` and `/admin` can run on separate instances.
Omit the secret only on a single persistent Next.js instance. In that mode,
flow and session state are held in memory and are lost on restart.

### Environment variables

- **Backend:** `SPRING_PROFILES_ACTIVE=prod`, `DB_URL` (Neon JDBC URL: `jdbc:postgresql://<host>/neondb?sslmode=require&channel_binding=require`), `DB_USER`, `DB_PASSWORD`, `CUSTOMER_JWT_ISSUER` (`https://...`), `CUSTOMER_JWT_AUDIENCE` (e.g. `https://api.damtap.kz` or `damtap-api`), `ADMIN_OIDC_SUBJECTS`, `PRICING_STRATEGY=dynamic`.
- **Frontend:** `BACKEND_URL` (`https://<backend-host>`), `NEXT_PUBLIC_AUTH_ENABLED=true`, `AUTH_ORIGIN` (`https://<vercel-domain>`), `CUSTOMER_JWT_ISSUER`, `CUSTOMER_JWT_AUDIENCE`, `AUTH_OIDC_AUDIENCE_PARAMETER` (`resource` for Logto / RFC 8707, `audience` for Auth0), `AUTH_OIDC_CLIENT_ID`, `AUTH_OIDC_CLIENT_SECRET`, optional `AUTH_UPSTREAM_TIMEOUT_MS` (`1000`–`30000`, default `5000`; use `15000` on cold-starting free tiers), and `AUTH_SESSION_SECRET` (at least 32 random characters, required for serverless and multi-instance deployments).
- **OIDC Provider callback URL:** `https://<vercel-domain>/api/auth/callback`.

> **Logto compatibility:** Default Logto Cloud tenants sign tokens with `ES384` (ECDSA P-384) and use RFC 8707 `resource` indicators on both `/auth` and `/token`. Both the Next.js OIDC gateway (`features/auth/server/oidc.ts`) and Spring Security (`CustomerSecurity.buildJwkSetDecoder`) accept `RS256`, `ES256`, and `ES384` asymmetric tokens, and the gateway forwards `resource` on token exchange when `AUTH_OIDC_AUDIENCE_PARAMETER=resource`. For registration with `AUTH_OIDC_AUDIENCE_PARAMETER=resource`, the gateway sends `prompt=login&first_screen=register` instead of `prompt=create` (which Logto Cloud rejects as unsupported).

See [docs/frontend/AUTH.md](../frontend/AUTH.md) for the exact Next.js gateway contract.
