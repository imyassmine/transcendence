*This activity has been created as part of the 42 curriculum by yassabda, flaumond, mosimon, ziwang.*

# Transcendence

## Description

**Transcendence** helps people take back control of their digital footprint: it
finds the organisations that hold their data, scores how risky each one is, and
helps them exercise their right to erasure under the GDPR.

Existing tools are breach checkers (where your data leaked), inbox tools (who
you gave your data to) and paid removal services (aimed at data brokers). They
are mostly US-oriented and none relies on the GDPR. Transcendence is a free,
EU-oriented application that combines the three.

Key features:

- **Gmail scan** that discovers which organisations have an account for you. It
  reads message headers only (`From`, `Subject`, `List-Unsubscribe`) and the
  date. Message bodies are never read.
- **Risk score** (0 to 100) per organisation, with its type and detected signals.
- **Deletion link finder**: public deletion-page dataset, web search and a local
  LLM find where an account can be closed.
- **GDPR erasure letters** (article 17) written by a local LLM and streamed to
  the page.
- **Request tracking**, notifications, analytics dashboard, filtered search and
  CSV or JSON export.
- **Secure accounts**: password, Google sign-in, 2FA, API keys, a WAF and
  secrets kept in Vault.
- Interface in **English, French and Spanish**, light and dark theme.

## Instructions

**Prerequisites:** Docker with Compose v2; enough memory and disk for a local
LLM (Ollama, `qwen2.5:7b` by default, downloaded at first start); a Google
Cloud project with OAuth credentials; the latest stable Google Chrome.

**1. Environment.** `cp .env.example .env`, then fill it (it is ignored by Git):

| Variable | What to put |
| --- | --- |
| `POSTGRES_PASSWORD` | Any database password. |
| `JWT_SECRET` | 32 characters or more, e.g. `openssl rand -hex 32`. |
| `TOTP_ENCRYPTION_KEY` | A Fernet key: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From your Google OAuth client. |
| `GOOGLE_REDIRECT_URI` | `https://localhost:8443/api/v1/auth/oauth/google/callback` |
| `JWT_EXPIRE_MINUTES`, `HTTPS_PORT`, `OLLAMA_MODEL` | Optional (defaults exist). |

`JWT_SECRET`, `TOTP_ENCRYPTION_KEY` and the Google secrets are copied into
Vault at startup.

**2. Google console.** Create an OAuth client of type *Web application* with
two redirect URIs: `https://localhost:8443/api/v1/auth/oauth/google/callback`
(sign-in) and `https://localhost:8443/api/v1/scans/callback` (Gmail scan).
Enable the **Gmail API**, add the scope
`https://www.googleapis.com/auth/gmail.readonly` under *Data Access*, and add
your Google accounts as test users.

**3. Start.**

```
docker compose up -d
```

The first start builds the images and downloads the LLM, so it takes a few
minutes. Then open `https://localhost:8443` and accept the self-signed
certificate. Stop with `docker compose down` (`-v` also deletes the database
and the Vault data).

**Tests:** `cd backend && uv run pytest --ignore=tests/test_eval.py`. API tests
also need `TEST_DB_URL` pointing to a database whose name ends with `_test`
(it is wiped). Frontend: `cd frontend && npm ci && npm run build && npm run lint`.

## Resources

- Documentation: [FastAPI](https://fastapi.tiangolo.com/), [SQLAlchemy](https://docs.sqlalchemy.org/), [Alembic](https://alembic.sqlalchemy.org/), [React](https://react.dev/), [Vite](https://vite.dev/), [Tailwind CSS](https://tailwindcss.com/), [i18next](https://www.i18next.com/), [PostgreSQL](https://www.postgresql.org/docs/), [Caddy](https://caddyserver.com/docs/), [Docker Compose](https://docs.docker.com/compose/)
- Security: [OWASP Core Rule Set](https://coreruleset.org/), [ModSecurity](https://modsecurity.org/), [HashiCorp Vault](https://developer.hashicorp.com/vault/docs), [RFC 6238 (TOTP)](https://datatracker.ietf.org/doc/html/rfc6238), [RFC 6749 (OAuth 2.0)](https://datatracker.ietf.org/doc/html/rfc6749), [RFC 9106 (Argon2)](https://datatracker.ietf.org/doc/html/rfc9106)
- Data and AI: [Gmail API](https://developers.google.com/gmail/api), [Ollama](https://ollama.com/), [SearXNG](https://docs.searxng.org/), [JustDeleteMe](https://justdeleteme.xyz/), [GDPR article 17](https://gdpr-info.eu/art-17-gdpr/)

**Use of AI.** AI assistants were used to explain concepts, review code and help
debug; the code they produced was read, tested and adapted by its author, who
can explain it.

## Team Information

| Member | GitHub | 42 login | Role(s) | Responsibilities |
| --- | --- | --- | --- | --- |
| Yassmine Abdallah | imyassmine | yassabda | Product Owner, Developer | Architecture of the secured stack; authentication, Google OAuth, 2FA, Vault, WAF. |
| François Laumond | FrancoisLaumond | flaumond | Product Manager, Developer | Product scope; AI module (link finder, GDPR letters), erasure tracking, API keys. |
| Morgane Simon-Provo | morganespb | mosimon | Tech Lead, Developer | Task coordination; frontend, design style, i18n, privacy and terms pages. |
| Zihang Wang | callmeeric5, zihang42 | ziwang | Developer | Notifications, Docker setup. |

The "Find and score" part (Gmail scan, scoring, analytics, search, export) was
shared by the team.

## Project Management

- **Organisation:** the work was split into five areas on a shared planning
  board (find and score; erase and track; account and security; monitoring;
  platform and design), which also recorded the market research and the
  framework choices. Each area was developed on feature branches and merged
  into `main` through GitHub pull requests.
- **Tools:** Git and GitHub (branches, pull requests, reviews), a shared
  planning board.
- **Communication:** Discord, with regular synchronisation between members.

## Technical Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, React Router, Tailwind CSS v4, i18next |
| Backend | Python 3.13, FastAPI (async), SQLAlchemy 2 + asyncpg, Alembic, Pydantic, uv |
| Database | PostgreSQL 17 |
| Edge and security | Caddy (HTTPS), ModSecurity + OWASP CRS (WAF), HashiCorp Vault |
| AI | Ollama (`qwen2.5:7b`), SearXNG, JustDeleteMe dataset |
| Deployment | Docker Compose, single command |

Why: **FastAPI and React** give a typed async API with automatic validation and
a component-based frontend. **PostgreSQL** provides relations and constraints
(for example one running scan per user) and JSON columns for detected signals.
A **local LLM** keeps personal data on the machine and needs no third-party API
key. **Caddy, the WAF and Vault** give HTTPS, attack filtering and secrets kept
out of the backend's environment.

## Database Schema

```mermaid
erDiagram
    users ||--o{ oauth_accounts : "signs in with"
    users ||--o{ notifications : receives
    users ||--o{ organisations : owns
    users ||--o{ scans : runs
    users ||--o{ api_keys : creates
    users {
        uuid id PK
        string name
        string email UK
        string hashed_pwd "null for Google-only accounts"
        string totp_secret_enc "Fernet-encrypted"
        bool totp_enabled
        int totp_last_step "replay protection"
        datetime created_at
    }
    oauth_accounts {
        uuid id PK
        uuid user_id FK
        string provider
        string provider_user_id
    }
    organisations {
        uuid id PK
        uuid user_id FK
        string domain "unique per user"
        string type
        int risk "0 to 100"
        json found
        json signals
        datetime requested_at
        datetime erased_at
    }
    scans {
        uuid id PK
        uuid user_id FK
        string status "one running scan per user"
        string error
        int messages_scanned
        int organisations_found
    }
    notifications {
        uuid id PK
        uuid user_id FK
        uuid event_id UK
        string type
        datetime read_at
    }
    api_keys {
        uuid id PK
        uuid user_id FK
        string prefix
        string key_hash UK "SHA-256"
    }
    deletion_links {
        string domain PK
        string url
        float probability
        bool verified
        string contact_email
    }
```

`deletion_links` is a shared cache keyed by domain, so it has no foreign key.
Deleting a user deletes their rows elsewhere (`ON DELETE CASCADE`). Alembic
migrations create the schema when the backend starts.

## Features List

| Feature | Description |
| --- | --- |
| Sign up and log in | Email and password (Argon2), session in an `HttpOnly` cookie. |
| Google sign-in | OAuth 2.0 with `state` check; unverified emails refused. |
| Two-factor authentication | TOTP, replay protection, encrypted secret. |
| Vault and WAF | Secrets read from Vault; ModSecurity in front of the backend. |
| Profile, export, deletion | Update profile, download data, delete account. |
| Gmail scan and scoring | Finds organisations from headers, with a risk score. |
| Organisations, search, export | Filters, sorting, pagination, status, CSV and JSON export. |
| Analytics dashboard | Totals, average risk, levels, types, years, top organisations. |
| Deletion link finder | Dataset lookup, search, page verification, LLM ranking. |
| GDPR letters | Article 17 letters streamed from the LLM, rate limited. |
| Erasure tracking, API keys | Requested and erased status; `X-API-Key` authentication. |
| Notifications | List, unread counter, mark as read. |
| Frontend and i18n | Pages, layout, orbit view, theme, en/fr/es, privacy and terms. |

## Modules

Major = 2 points, Minor = 1 point. **Total: 14 points.**

| # | Module | Type | Pts | Implementation |
| --- | --- | --- | --- | --- |
| 1 | Framework for frontend and backend | Major | 2 | React and FastAPI. |
| 2 | ORM | Minor | 1 | Team | SQLAlchemy 2 (async), Alembic migrations. |
| 3 | OAuth 2.0 | Minor | 1 | Google sign-in. |
| 4 | Complete 2FA | Minor | 1 | TOTP with an authenticator app. |
| 5 | WAF/ModSecurity + Vault | Major | 2 | OWASP CRS in blocking mode; secrets in Vault via AppRole. |
| 6 | Complete LLM system interface | Major | 2 | Ollama writes GDPR letters; streaming, error handling, rate limiting. |
| 7 | Multiple languages (3) | Minor | 1 | i18next: English, French, Spanish, language switcher. |
| 8 | Advanced search | Minor | 1 | Text, type, status, risk and date filters, sorting, pagination. |
| 9 | Analytics dashboard | Minor | 1 | `GET /api/v1/analytics/summary` and dashboard page. |
| 10 | Custom design system | Minor | 1 | 10 reusable components in `components/ui`, theme tokens. |
| 11 | Notification system | Minor | 1 | In-app notifications (scan result, generated letter) with unread counter. |

**Why these modules.** The application handles personal data, so security
modules (OAuth, 2FA, WAF and Vault) matter: 2FA means a stolen password is not
enough, and Vault keeps secrets out of the backend's environment. The LLM
interface writes the GDPR letters, the core of the product. Search, dashboard
and notifications make the results usable; i18n and the design system make the
interface consistent and accessible to English, French and Spanish users.

**Known limitations.** Notifications currently cover scan and letter events
only. The API-key feature has no rate limiting, and the OpenAPI documentation is
not exposed through the HTTPS front, so the "Public API" module is not claimed.

## Individual Contributions

### Yassmine Abdallah: account and security

**Authentication.** Registration, login, logout, profile update, data export and
account deletion. Passwords use Argon2. Sessions are signed JWTs (HS256) in an
`access_token` cookie that is `HttpOnly`, `Secure`, `SameSite=Lax`, scoped to
`/api`.

**Google OAuth.** A random `state` stored in a short-lived cookie is checked
with a constant-time comparison. Profiles whose email is not verified by Google
are refused, so an attacker cannot claim someone else's email. A Google login
with the email of a password account is not merged: the user returns to
`/login?error=oauth_email_exists`.

**2FA (TOTP, RFC 6238).** `POST /2fa/setup`, `/2fa/enable` and `/2fa/disable`;
`POST /login` takes an optional `code` and answers `401 "2fa required"` when it
is missing. Codes are 6 digits with a ±1 step tolerance. The last accepted step
is stored to refuse replays. The secret is encrypted with Fernet before being
stored.

**Vault.** The backend does not receive `JWT_SECRET`, `TOTP_ENCRYPTION_KEY` or
the Google credentials as environment variables.

```
.env ──(vault-init, once per `up`)──▶ Vault KV v2: secret/transcendence/backend
backend ── AppRole (role_id + secret_id) ──▶ read-only policy `backend-read`
```

The `vault` service is not published on the host. `vault-init`
(`vault/init.sh`) is an idempotent one-shot script: it initializes and unseals
Vault, enables KV v2 and AppRole, copies the secrets from `.env`, writes the
policy and hands AppRole credentials to the backend through a shared volume,
without printing secrets. `core/config.py` uses Vault only when `VAULT_ADDR` is
set, so tests outside Docker read the environment.

```
docker compose exec backend env | grep -E 'JWT_SECRET|TOTP_ENCRYPTION_KEY|GOOGLE_CLIENT'   # prints nothing
docker compose port vault 8200                                                              # no published port
```

**WAF.** `browser ──HTTPS──▶ Caddy ──▶ waf (ModSecurity + OWASP CRS) ──▶ backend`.
The `owasp/modsecurity-crs` image runs in blocking mode (paranoia level 1,
anomaly threshold 5). The backend port is not published, so the WAF cannot be
bypassed. One exclusion (`waf/REQUEST-900-EXCLUSION-RULES-BEFORE-CRS.conf`)
removes rule 930120 for the `scope` parameter of the Google callback only.

```
curl -sk -o /dev/null -w '%{http_code}\n' https://localhost:8443/api/v1/auth/me                                # 401
curl -sk -o /dev/null -w '%{http_code}\n' 'https://localhost:8443/api/v1/auth/me?x=<script>alert(1)</script>'  # 403
```

**Challenges.**
- The first Google sign-in got a `403`. The WAF logs showed rule 930120 matching
  `openid email profile` in `scope`; it is now excluded for that parameter on
  that URL only, not globally.
- The Gmail scan failed with `gmail_forbidden` because the scope declared in
  the Google console (`gmail.messages.readonly`) differed from the one the app
  requests (`gmail.readonly`).
- Vault had to start, unseal and be seeded without manual steps and survive
  restarts, which led to the idempotent `vault-init` service.

**Known limitations.** The unseal key and root token live in a Docker volume for
one-command startup (production would use auto-unseal). `POSTGRES_PASSWORD`
stays an environment variable because the PostgreSQL image needs it. `docker compose down -v` deletes the Vault data.

### François Laumond: erase and track

**Product scope and AI module.** Everything under `backend/ia/`, exposed as
`GET /api/v1/ia/link` and `POST /api/v1/ia/letter` (both require a logged-in
user).

**Deletion link finder.** For a domain, `LinkFinder` runs these steps and stops
as soon as it has a confident result:

1. Lookup in the JustDeleteMe dataset (`ia/links/data/jdm_sites.json`). A
   direct or settings page with a probability of 0.80 or more is returned
   without any further work.
2. Otherwise an SSRF-safe crawler (`SafeFetcher`) explores the site and
   collects candidate pages and privacy contact emails.
3. If no candidate is confident, web search through SearXNG.
4. Every candidate page is fetched and checked: soft 404s, login walls and
   blocked responses are detected, and forum, editorial, job and product pages
   are penalised by structural URL rules.
5. If several links remain, the local LLM picks the best one and adds a small
   bonus to its probability.

The result has a kind (`direct`, `settings`, `help`, `privacy` or `none`), a
probability, a `verified` flag, the source and, when found, a contact email.
Results are cached in the `deletion_links` table (30 days by default,
`refresh=true` forces a new search). A per-domain lock and a semaphore (3
searches at once) avoid duplicated work. Domains are normalised first, and
invalid ones get a `422`.

**GDPR letters.** `POST /ia/letter` builds an article 17 letter in French. The
legal text is a fixed template with the grounds chosen by the user
(withdrawn consent, objection, no longer needed, unlawful processing), plus
articles 12, 19 and 77. The LLM only writes one short context paragraph, which
is checked before use: no legal vocabulary, no placeholders, no invented
numbers or articles, 40 to 700 characters. If the check fails or Ollama is
unavailable, the letter is still produced from the template alone
(`generated_by: "template"`). The answer is streamed as server-sent events
(`stream=true`, default) or returned at once. If no recipient is given, the
contact email is searched with the same finder and cached. Generating a letter
creates a notification. Limits per user: 10 letters per minute and 60 link
searches per minute (`IA_LETTER_RATE_PER_MIN`, `IA_LINK_RATE_PER_MIN`),
answered with `429` and `Retry-After`.

**Erasure tracking.** `POST /api/v1/organisations/{id}/request` records
`requested_at`, and `POST /api/v1/organisations/{id}/erased` records
`erased_at`. Confirming an erasure that was never requested returns `409`. Both
calls are idempotent and only reach the user's own organisations. The
requests page of the frontend is built on these two fields.

**API keys.** `GET`, `POST` and `DELETE /api/v1/api-keys`. A key looks like
`tr_...` (192 random bits) and is shown only once at creation. Only its SHA-256
hash and a 7-character prefix are stored. Sending it in the `X-API-Key` header
authenticates as its owner on every protected route. A user can have at most 20
keys, and `last_used_at` is updated at most once a minute.

**Frontend wiring and tests.** The pages written with mock data (organisations,
requests, letters, API keys, profile, onboarding, orbit) now use the real API,
with loading and error states. Backend tests cover the finder (dataset,
crawler, domains, parsing), the API, the erasure and account routes. An
evaluation (`tests/test_eval.py`, excluded from the default run) measures link
finding on a fixed test set with a cached search.

**Challenges.**
- Link finding had to be reliable. It was measured on a 20-domain test set (17
  of 20 confirmed) and tuned with structural URL rules (contact pages, forums,
  editorial pages, language variants) instead of leaving everything to the LLM.
- The LLM must not invent legal text. The letter body is fixed, the LLM writes
  one checked paragraph, and the template is the fallback.
- A 7B model on a 16 GB machine: one loaded model, one request at a time, a
  4096-token context and a 30-minute keep-alive in `compose.yaml`, plus the
  limits on parallel searches.

**Known limitations.** Link finding depends
on SearXNG and on sites accepting automated requests: when a result is not
confident, the interface shows it as a suggestion. Rate limits are kept in
memory and reset when the backend restarts.

### Morgane Simon-Provo: frontend and design

**Task coordination.** Split the work across the planning board and kept the
branches and pull requests organised.

**Frontend structure** (`frontend/`: React 19, TypeScript, Vite, React Router,
Tailwind CSS v4). `RequireAuth` calls `GET /auth/me` and redirects signed-out
users to `/welcome`; the user is then shared with every page through the router
context. `utils/api.ts` is a small `fetch` wrapper with `credentials: 'include'`
and a typed `ApiError`: the session lives in an `HttpOnly` cookie, so no token
is ever readable from JavaScript. The `useLoaded` hook gives every page the same
`loading | error | missing | ready` states, with a retry button. In production
Caddy serves the built files and sends `/api/*` to the WAF.

**Design system.** A paper-and-terminal look: one red accent, thin borders,
monospace titles. Colours are CSS tokens (`bg`, `surface`, `fg`, `muted`,
`border`, `accent`, `success`, `warning`) with a light and a dark value, exposed
to Tailwind through `@theme`. A script in `index.html` applies the saved theme
before the first paint (no flash); without a saved choice the system preference
is used. Ten reusable components live in `components/ui`: `Button`, `Card`,
`TextField` (label linked to the input, `aria-invalid`, error message),
`PageHeader`, `RiskMeter`, `StatusTag` and `DeadlineBar` (30-day legal delay),
`LanguageSelect`, `ThemeToggle`, `GoogleButton`, `LoadState`.

**Internationalisation.** i18next with English, French and Spanish: the three
files have exactly the same keys (268, plus 89 for the scan and analytics
pages). The language is the saved one, else the browser's, else English. It
updates `<html lang>`, and plurals, interpolation and dates follow it.

**Pages.** Welcome (public presentation), sign-up and login (client-side
validation: email, password strength, name length; an optional 6-digit field
appears when the API answers `2fa required`; Google button; API errors mapped
to translated messages), onboarding, dossier (organisation table), orbit,
organisation sheet, requests list, request page, profile (name, 2FA setup,
data download, account deletion with confirmation), privacy, terms and 404. The
**orbit** is an SVG view where organisations sit on three rings by risk level
(highest at the centre); dot size and number of tracks are computed so that any
number of organisations fits, and each dot is keyboard-selectable. The
**request page** reads the streamed letter (server-sent events) with
`TextDecoderStream`, shows it as it is written, and can copy it, open it in the
mail client (`mailto:`) or mark it as sent, which starts the 30-day deadline.

**Navigation and accessibility.** Collapsible sidebar (menu drawer on mobile)
with an unread-notifications badge, and keyboard shortcuts (`1` to `8` for the
pages, `/` for search, `[` to collapse, `x` to log out) that are disabled while
typing. Labels are linked to fields, errors use `role="alert"`, loading and
streaming use `role="status"` / `aria-busy`, and focus is always visible.

**Challenges.**
- Replacing mock data with the real API without breaking the interface: the
  front has its own `Organisation` model and one conversion function from the
  API format.
- Keeping the three translations complete and in sync.
- Consuming the streamed letter in the browser: progressive display, cancelling
  the request when leaving the page, fallback if the AI fails.
- An orbit that stays readable whatever the number of organisations.

**Known limitations.** The frontend
has no automated tests: it is checked by `tsc` and `oxlint` (`npm run build &&
npm run lint`). The privacy and terms pages are generic texts marked as drafts.

### Zihang Wang: notifications and Docker

- Notification schemas, API, event handler and page (with i18n), and creation of
  notifications from the AI module.
- Dockerfile and compose fixes.
- **Challenges:** getting the stack to run on the 42 workstations, and plugging
  notification creation into the AI and scan flows.

### Shared: find and score

Gmail scan (headers only, with retries and exponential backoff when Google
rate-limits), risk scoring, organisations API with filters, sorting and
pagination, CSV and JSON export, analytics summary and tests.

## Privacy Policy and Terms of Service

Available in the application at `/privacy` and `/terms`, linked from the sign-in
pages and the sidebar.

## License

See [LICENSE](LICENSE).
