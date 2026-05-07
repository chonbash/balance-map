# Backlog MVP (итерации I1–I5)

Связь с roadmap: [`../11-roadmap.md`](../11-roadmap.md). Трассировка: [`../14-requirements-traceability.md`](../14-requirements-traceability.md).

| Итерация | Эпик | Ключевые артефакты в репозитории | DoD (кратко) |
|----------|------|----------------------------------|--------------|
| I1 | skeleton + auth + RBAC | `docker-compose.yml`, `backend/app`, `frontend/`, `nginx/`, `.github/workflows/ci.yml` | Локальный запуск, JWT dev-login, `/auth/me`, защита роутов |
| I2 | maps + versions + workflow | `backend` maps/versions API, Alembic, `frontend` список/редактор | CRUD карты, draft, submit → `pending_review`, UNIQUE `(ris_code,fqdn,port)` |
| I3 | moderation + diff | approval/review entities, inbox, diff endpoint, UI inbox/diff | approve/reject/rework + remarks, diff |
| I4 | validation + dict + import | `validation_engine`, rules/dict API, `POST .../import/parsed`, FE админки + парсер | block на submit, импорт JSON в draft |
| I5 | audit + hardening | `AuditLog`, rate limits, nginx headers, тесты, runbook | Чеклист [`12-acceptance-criteria`](../12-acceptance-criteria.md) |

## Реализация по слоям

| Слой | Путь |
|------|------|
| Backend API | `backend/app/api/v1/` |
| Домен workflow | `backend/app/domain/state_machine.py`, `backend/app/services/workflow_service.py` |
| Валидация | `backend/app/services/validation_engine.py` |
| Модели БД | `backend/app/models/` |
| Frontend | `frontend/src/` |
| Инфра | `docker-compose.yml`, `nginx/nginx.conf` |
