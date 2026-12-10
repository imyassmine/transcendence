## Trancendence
## Instruction

```
cp .env.example .env   # fill POSTGRES_PASSWORD, JWT_SECRET, GOOGLE_*, TOTP_ENCRYPTION_KEY

docker compose up -d
```

## Tests

```
cd backend
uv run pytest --ignore=tests/test_eval.py            # unit tests
TEST_DB_URL=postgresql+asyncpg://user:pw@localhost:5432/xxx_test uv run pytest   # + API tests (database name must end with _test, it is wiped)
cd ../frontend && npm ci && npm run build && npm run lint
```
