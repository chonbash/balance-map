# 11. Roadmap (итерации)

## Общие принципы

- Каждая итерация: **задачи → результат → DoD → риски → mitigation**.
- Ветка `main` всегда деплойабельна.

**Риски:** scope creep — freeze фич по итерации.

**Зафиксировано:** старт **итерации 1** — **2026-04-16**; разработка **FE и BE параллельно** (две команды/потока).

---

## Iteration 1: skeleton + auth + RBAC

| Задачи | Результат |
|--------|-----------|
| Репозиторий backend (FastAPI), frontend (Vite React), docker-compose 3 контейнера | Скелет запускается локально |
| OIDC интеграция (mock IdP для dev) | Login/logout, `/auth/me` |
| Модели User/Role/UserRole/Permission/AccessScope, seed ролей | RBAC в БД |
| deps: `require_roles`, `require_scope` | Заготовка защищённых роутов |

**DoD:** пользователь проходит auth; назначение ролей и scope работает для тестового пользователя; CI lint + unit smoke.

**Риски:** задержка доступа к реальному IdP. **Mitigation:** mock OIDC (e.g. Keycloak docker).

**Зафиксировано:** **`client_id` в реальном IdP** на итерации 1 **может отсутствовать** — используется **mock OIDC**; выдача регистрации приложения в **ЕПА** — перед выходом в prod-контур.

---

## Iteration 2: maps + versions + базовый workflow

| Задачи | Результат |
|--------|-----------|
| CRUD BalancingMap, BalancingMapVersion | API + миграции |
| Уникальность `(ris_code, fqdn, port)` | constraint |
| Операции draft, submit (без модерации UI) | статусы в БД |
| Базовый UI списка и редактора | SPA |

**DoD:** создание карты в scope; версия draft сохраняется; submit переводит в `pending_review`.

**Риски:** конфликт уникальности при импорте. **Mitigation:** явное сообщение 409.

---

## Iteration 3: moderation + remarks + diff

| Задачи | Результат |
|--------|-----------|
| ApprovalRequest, ReviewDecision, ReviewRemark | Таблицы + API |
| Inbox модератора | UI |
| GET diff между версиями | Отчёт изменений |

**DoD:** approve/reject/rework с замечаниями; diff отображается.

**Риски:** большие diff — timeout. **Mitigation:** пагинация путей.

**Зафиксировано:** **email/Teams уведомления модератору** — **не в v1**, **фаза 2** (в v1 — inbox в UI).

---

## Iteration 4: validation + dictionaries + word import

| Задачи | Результат |
|--------|-----------|
| ValidationRule engine + admin API | Правила из БД |
| Dictionaries CRUD | Hot reload справочников |
| Импорт Word: парсинг в браузере + приём parsed JSON на API | Паритет с MVP |

**DoD:** submit блокируется block-правилами; импорт `.docx` на клиенте даёт предпросмотр и отчёт; сохранение в draft через API.

**Риски:** регрессии парсера. **Mitigation:** golden files (без PII).

---

## Iteration 5: audit + hardening + tests + release prep

| Задачи | Результат |
|--------|-----------|
| AuditLog на критичные действия | Запись + UI read |
| Rate limit, headers, CORS prod | nginx + app |
| Тесты: integration + RBAC + e2e smoke | CI green |
| Документация runbook; политика данных без выделенного backup SQLite на старте (см. [`09-nfr.md`](09-nfr.md)) | Операции |

**DoD:** чеклист `12-acceptance-criteria.md` выполнен; релизный tag.

**Риски:** нехватка времени на e2e. **Mitigation:** минимальный обязательный набор сценариев.

---

## Сводка рисков по roadmap

| Риск | Итерация | Mitigation |
|------|----------|------------|
| IdP | 1 | mock |
| Производительность import | 4 | лимиты, async |
| Безопасность | 5 | чеклист OWASP |

---

## Зафиксированные решения (документ целиком)

1. **Параллельная разработка FE/BE:** **да**.
2. **Freeze date для MVP production:** **2026-04-23** (заморозка scope/фич перед выкладкой — по договорённости команды).
