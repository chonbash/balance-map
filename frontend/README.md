# balancing-maps-ui (SPA)

React (Vite) по [`docs/06-frontend-spec.md`](../docs/06-frontend-spec.md): MUI, TanStack Query, React Router.

## Интеграция с backend (текущий репозиторий)

- **Аутентификация:** `POST /api/v1/auth/dev-login` + JWT в `Authorization: Bearer` (sessionStorage). Страница `/login` — выбор/ввод email из сида [`backend/app/services/seed.py`](../backend/app/services/seed.py).
- **Прокси dev:** `vite.config.ts` проксирует `/api` → `http://127.0.0.1:8000`, чтобы запросы шли на тот же origin, что и Vite (`/api/v1/...` без CORS-проблем).
- **Итерация roadmap «maps + versions»:** список карт, карточка, редактор JSON черновика, сохранение (`PATCH` + `lock_version`), submit в модерацию.

Дальше по плану ([`docs/11-roadmap.md`](../docs/11-roadmap.md)): модерация (inbox), diff, админки, импорт Word — заглушки маршрутов уже есть.

## Запуск

1. Поднять API, например: `cd backend && uvicorn app.main:app --reload --port 8000` (см. корневой [`README.md`](../README.md)).
2. `cd frontend && npm install && npm run dev` → открыть URL Vite, войти под тестовым email.

## Команды

| Команда | Назначение |
|---------|------------|
| `npm run dev` | dev-сервер Vite |
| `npm run build` | `typecheck` + production bundle |
| `npm run typecheck` | проверка TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run generate:api` | типы из [`docs/appendix-openapi-draft.yaml`](../docs/appendix-openapi-draft.yaml) → `src/api/generated/schema.d.ts` |

## Переменные окружения

[`./.env.example`](./.env.example): `VITE_API_BASE_URL` — если API не проксируется и живёт на другом origin.

## Структура

- `src/api/` — `client.ts` (Bearer + ошибки FastAPI `detail`), `token.ts`, `endpoints/*`, `generated/schema.d.ts`
- `src/app/` — маршруты, провайдеры
- `src/features/` — экраны по областям
- `src/hooks/usePermissions.ts` — видимость меню по ролям
