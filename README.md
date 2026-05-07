# Карты балансировки (MVP)

Стек: **FastAPI** + **React (Vite)** + **SQLite** + **nginx**. Спецификация: каталог [`docs/`](docs/).

## Локальный запуск (разработка)

**Backend** (порт 8000):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL=sqlite+aiosqlite:///./data/app.db
mkdir -p data
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Frontend** (порт 5173, прокси на API):

```bash
cd frontend
npm install
npm run dev
```

Подробности: [`frontend/README.md`](frontend/README.md). Локально: **dev-login** (`POST /api/v1/auth/dev-login`) и JWT в заголовке `Authorization` (страница `/login`); прокси Vite `/api` → backend :8000.

CI: [`.github/workflows/ci.yml`](.github/workflows/ci.yml) — backend `pytest`, frontend `lint` / `test` / `build`. Дополнительно при изменениях в `frontend/`: [`.github/workflows/frontend-ci.yml`](.github/workflows/frontend-ci.yml).

## Docker Compose

Если каталог проекта содержит не-ASCII (например кириллицу), задайте имя явно — в файле уже указано `name: balancing-maps`. При необходимости: `export COMPOSE_PROJECT_NAME=balancing-maps`.

```bash
docker compose up --build
```

UI: <http://localhost:8080>, API: <http://localhost:8080/api/v1/…>

## Тесты

```bash
cd backend && pytest -q
cd frontend && npm test && npm run lint && npm run build
```

Эксплуатация и hardening (nginx, аудит, backup): [`docs/delivery/runbook-operations.md`](docs/delivery/runbook-operations.md).

## Структура

| Путь | Описание |
|------|----------|
| [`backend/app`](backend/app) | FastAPI, сервисы, модели |
| [`frontend/src`](frontend/src) | SPA |
| [`docs/delivery/BACKLOG-MVP.md`](docs/delivery/BACKLOG-MVP.md) | бэклог итераций |
| [`docs/14-requirements-traceability.md`](docs/14-requirements-traceability.md) | трассировка требований |
