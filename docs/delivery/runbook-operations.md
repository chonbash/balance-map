# Runbook: эксплуатация MVP

## Сервисы

- **nginx**: TLS/прокси (в compose — порт 8080), rate limit на `/api/`.
- **backend**: FastAPI, SQLite файл в volume `backend-data` (Docker) или `backend/data/` (локально).
- **frontend**: статика за nginx.

### Жёсткость периметра (итерация 5)

| Слой | Что сделано |
|------|-------------|
| **nginx** | `limit_req` 30 r/s на зону `api_limit`, burst 50 на `/api/`; заголовки `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` (в т.ч. `always` для ответов с кодом ≠200). |
| **backend** | Лёгкий rate limit по IP (`rate_limit_per_minute` в настройках), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`; CORS из `CORS_ORIGINS` (в compose для dev: `http://localhost:8080`). |
| **UI** | Журнал аудита: `GET /api/v1/audit` — роли с `audit:read` (см. RBAC), страница `/audit`. |

**Prod:** задать `CORS_ORIGINS` списком доверенных origin’ов фронта; не оставлять `DEV_AUTH_ENABLED=true`.

## Проверки

- Liveness: `GET /health` — `{"status":"ok"}`.
- Логи: structured JSON в stdout (Kubernetes).

## Резервное копирование SQLite

По [`09-nfr.md`](../09-nfr.md): выделенный регламентный backup на старте не обязателем; при необходимости — снимок файла БД + WAL в окне обслуживания.

## Секреты

- `JWT_SECRET` — обязательно сменить в production.
- `DEV_AUTH_ENABLED=false` в prod; OIDC ЕПА — по [`05-security-auth.md`](../05-security-auth.md).

## CI

Корневой workflow [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml): backend `pytest`, frontend `lint` + `test` + `build`. При изменениях только в `frontend/` дополнительно можно ориентироваться на [`.github/workflows/frontend-ci.yml`](../../.github/workflows/frontend-ci.yml).
