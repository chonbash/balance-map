# 14. Трассировка требований и AC по ролям

## 1. Назначение

Связь требований из `docs/` с API, экранами frontend, критериями приёмки и тестами. Используется на ревью scope, при UAT и регрессии.

**Связанные документы:** [`12-acceptance-criteria.md`](12-acceptance-criteria.md), [`04-api-spec.md`](04-api-spec.md), [`06-frontend-spec.md`](06-frontend-spec.md), [`10-test-strategy.md`](10-test-strategy.md).

---

## 2. Легенда

| Колонка | Смысл |
|---------|--------|
| **ID** | Стабильный идентификатор для ссылок в Jira/тестах |
| **Требование** | Кратко суть |
| **Источник** | Файл docs, раздел |
| **API** | Эндпоинты `/api/v1` |
| **Экран / фича** | По [`06-frontend-spec.md`](06-frontend-spec.md) |
| **AC** | Ссылка на пункт [`12-acceptance-criteria.md`](12-acceptance-criteria.md) или явный критерий ниже |
| **Тест (уровень)** | unit / integration / e2e / manual |

---

## 3. Матрица трассировки (ядро)

| ID | Требование | Источник | API | Экран / фича | AC | Тест |
|----|------------|----------|-----|--------------|-----|------|
| TR-AUTH-01 | OIDC + PKCE, BFF, refresh в httpOnly cookie | `01-architecture`, `05-security-auth`, `04-api-spec` §2 | `GET /auth/login`, `POST /auth/callback`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | Login, Callback, сессия | §1, §2 `12-acceptance-criteria` | int + e2e |
| TR-RBAC-01 | RBAC + RIS-scope; чтение карт без отсечения scope | `02-data-model` §4.5, §5 | Все защищённые ресурсы | `usePermissions`, меню | §3 `12-acceptance-criteria` | RBAC matrix |
| TR-MAP-01 | Список карт, cursor pagination | `04-api-spec` §4.1 | `GET /maps` | MapListPage | — | int + e2e |
| TR-MAP-02 | Создание карты в scope | `04-api-spec` §4.1 | `POST /maps` | MapListPage | §3 | int + e2e |
| TR-VER-01 | Версии, draft PATCH, immutable после approve | `03-workflows-state-machine` §4–5, `04-api-spec` §4.2–4.3 | `GET/POST/PATCH .../versions` | MapDetail, MapEditor | §4, §5 `12-acceptance-criteria` | workflow + e2e |
| TR-WF-01 | submit → pending_review | `03-workflows-state-machine` | `POST .../submit` | MapEditor | §4 | e2e |
| TR-WF-02 | approve / reject / rework | `03-workflows-state-machine` | `POST .../approve`, `/reject`, `/rework` | ModeratorInbox, модалки | §4, §9 `12-acceptance-criteria` | e2e |
| TR-WF-03 | apply с work_ticket, idempotent repeat | `03-workflows-state-machine` §5.3, `04-api-spec` §4.3 | `POST .../apply` | DutyConsole | §4 | int + e2e |
| TR-WF-04 | rollback vs reject — разный UX | `03-workflows-state-machine` §2, §5.4 | `POST .../rollback` | DutyConsole, бейджи версий | §5 | e2e + manual |
| TR-DIFF-01 | Сравнение двух версий | `04-api-spec` §4.4 | `GET .../versions/diff` | VersionDiffPage | §5 `12-acceptance-criteria` | int + e2e |
| TR-VAL-01 | Правила валидации (admin) | `04-api-spec` §6 | `/validation-rules` | ValidationRulesPage | §8 | int |
| TR-DICT-01 | Справочники | `04-api-spec` §7 | `/dictionaries` | DictionariesPage | §8 | int |
| TR-USR-01 | Пользователи, роли, scope | `04-api-spec` §3 | `/users`, `/users/.../roles`, `/users/.../scopes` | UsersAdminPage | §3 | int + RBAC |
| TR-AUD-01 | Аудит критичных действий | `02-data-model` §4.13, `04-api-spec` §8 | `GET /audit`, entity | Audit (по роли) | §5 | int |
| TR-IMP-01 | Импорт parsed JSON (Word на клиенте) | `04-api-spec` §9, `07-word-import` | `POST .../import/parsed` | MapEditor, предпросмотр | §7 `12-acceptance-criteria` | e2e + golden |

---

## 4. Acceptance criteria по ролям (сводка)

Ниже — **минимальные** ожидания для sign-off UAT. Детали — в [`12-acceptance-criteria.md`](12-acceptance-criteria.md) и матрице §3.

### 4.1 `app_admin`

- Видит **все** карты в списке/карточке (`maps:read` без scope-фильтра на чтение).
- Создаёт и редактирует **только** в своих RIS из `ris_scope`; попытка записи к чужому RIS → **403** (не 404).
- Может: draft autosave, submit; **не** может approve/apply без других ролей.
- После `approved` контент версии **read-only** до apply.

### 4.2 `moderator`

- Видит inbox: `GET /moderation/inbox`; может approve / reject / rework с remark где обязательно по workflow.
- **Не** управляет пользователями/правилами (если нет `balancing_admin`).

### 4.3 `duty_admin`

- Apply/rollback **только** в пределах RIS scope; видит карты всех RIS при чтении (как в матрице).
- Ввод `work_ticket` формата `TICKET-NNNNNNNNNN`; повторный apply с тем же ticket → idempotent success.

### 4.4 `balancing_admin`

- Полный доступ по матрице §5 [`02-data-model.md`](02-data-model.md): в т.ч. apply/rollback без ограничения scope, модерация, админки.

### 4.5 Совмещение ролей

- Эффективные права = объединение; UI показывает только разрешённые действия ([`06-frontend-spec.md`](06-frontend-spec.md) §4, матрица меню).

---

## 5. Edge cases (обязательны в тест-дизайне)

| Сценарий | Ожидание | ID |
|----------|----------|-----|
| Сущность есть, нет права записи к RIS | **403** | TR-EDGE-403 |
| Optimistic lock / конфликт редактирования | **409** | TR-EDGE-409 |
| Невалидное тело / бизнес-валидация | **422** | TR-EDGE-422 |
| Нет токена | **401** | TR-EDGE-401 |
| Дубликат карты `(ris_code, fqdn, port)` | **409** | TR-EDGE-DUP |

---

## 6. Риски

| Риск | Митигация |
|------|-----------|
| Дрейф матрицы при изменении OpenAPI | CI: сравнение с `appendix-openapi-draft.yaml`; обновление §3 |
| Пропуск негативных 403 | Отдельная колонка в тест-ране RBAC |

---

## 7. Зафиксированные решения

1. Данный документ — **живой**: при изменении API/UI обновляется в том же PR, что и контракт/экраны.
2. Связь с **12-недельным планом поставки**: чеклисты в [`delivery/`](delivery/README.md).
