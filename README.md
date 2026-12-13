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
| Yassmine Abdallah | imyassmine | yassabda | Developer | Architecture of the secured stack; authentication, Google OAuth, 2FA, Vault, WAF. |
| François Laumond | FrancoisLaumond | flaumond | Developer | Product scope; AI module (link finder, GDPR letters), erasure tracking, API keys. |
| Morgane Simon-Provo | morganespb | mosimon | Developer | Task coordination; frontend, design style, i18n, privacy and terms pages. |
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

- Link finder: JustDeleteMe lookup, domain normalisation, an SSRF-safe crawler,
  web search, page verification, filtering of forum and editorial pages, and LLM
  ranking, with a PostgreSQL cache.
- GDPR letter API with streaming and rate limiting; erasure tracking; API keys;
  wiring of the frontend to the real API; dataset evaluation tests.
- **Challenges:** link finding had to be reliable, so it was measured on a
  20-domain test set (17 of 20 confirmed) and tuned with structural URL rules.
  To stop the LLM inventing legal text, the letter body is fixed and the LLM
  only writes a short context paragraph. The model was tuned to run on a 16 GB
  machine.

### Morgane Simon-Provo: frontend and design

- Pages and layout (login, sign-up, onboarding, orbit view, organisations,
  requests, profile, dashboard, search, API keys, notifications), sidebar,
  light and dark theme, reusable UI components, privacy, terms and 404 pages.
- i18n in English, French and Spanish with a language switcher.
- **Challenges:** replacing mock data with the real API, keeping the three
  translations complete and in sync, and consuming the streamed letter response
  in the browser.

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
