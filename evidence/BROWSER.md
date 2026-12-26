# Browser Verification Evidence (PA2)

This file indexes the UI captures embedded in `DamTap_PA2_Report.docx` and records the verified browser and live end-to-end runs.

## Captured screens (`evidence/submission-browser/`)

| File                   | Flow / screen                     |
| ---------------------- | --------------------------------- |
| `ui_hero.png`          | Storefront hero banner            |
| `ui_catalogue.png`     | Public offer catalogue & filters  |
| `ui_offer.png`         | Offer detail view                 |
| `ui_signin.png`        | OIDC sign-in screen               |
| `ui_booking_modal.png` | Reservation confirmation dialog   |
| `ui_partner_dash.png`  | Partner workspace dashboard       |
| `ui_partner_queue.png` | Partner fulfillment / order queue |

## Automated CI browser verification

- Workflow: `DamTap Frontend CI` → `Spring Boot and browser integration` (Playwright + Chromium against the packaged Spring Boot API and Next.js production build)
- Verified green on baseline commit `0c76286` (PR #17), `ad500fc` (PR #18), and `53497ac` (PR #19).

## Live cloud end-to-end verification (post-baseline, 2026-12-26)

Following the PA2 baseline, the team also verified the full live stack (`https://damtap-web.vercel.app` ↔ `https://damtap-backend.onrender.com` ↔ Neon PostgreSQL 17 ↔ Logto Cloud OIDC with `ES384` + RFC 9068 `at+jwt` + RFC 8707 `resource`):

1. Self-service registration via Logto Cloud email verification code (`prompt=login&first_screen=register`, PR #18).
2. OIDC Authorization Code + PKCE `S256` login callback → `GET /api/auth/session` (`200`).
3. Offer reservation → `POST /api/auth/reservations` (`201`, inventory decremented atomically in PostgreSQL).
4. Reservation history → `GET /api/auth/v2/reservations` (`200`).
5. Cancellation → `POST /api/auth/reservations/{id}/cancel` (`200`, inventory restored atomically).
6. Logout → `POST /api/auth/logout` (`200`, `customer: null`).
