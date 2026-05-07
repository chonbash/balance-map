# 04. Спецификация Backend API (FastAPI)

## 1. Общие положения

- **Черновик OpenAPI:** см. [appendix-openapi-draft.yaml](appendix-openapi-draft.yaml) (машиночитаемое приложение к этому разделу).
- **Base URL:** `/api/v1`
- **Формат:** JSON, UTF-8
- **Идемпотентность:** повторный `apply` той же версии с тем же `work_ticket` — **no-op** (успех без повторного эффекта); опционально заголовок `Idempotency-Key`
- **Ошибки:** единый envelope (рекомендуется):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Недостаточно прав",
    "details": {}
  }
}
```

| HTTP | Когда |
|------|--------|
| 401 | Нет/просрочен access token |
| 403 | Нет RBAC/scope; карта/версия **есть**, но доступ запрещён (в т.ч. чужой RIS) — **не** маскировать как 404 |
| 404 | Сущность не найдена |
| 409 | Конфликт статуса, дубликат карты, optimistic lock |
| 422 | Ошибки валидации pydantic / бизнес-валидации |

**Риски:** при **403** теоретически возможен перебор идентификаторов — rate limiting, мониторинг (см. [`05-security-auth.md`](05-security-auth.md)).

**Зафиксировано:** для «чужой» карты при наличии сущности возвращать **403**, а не унифицированный 404.

---

## 2. Auth

| Method | URL | Роли / scope | Описание |
|--------|-----|--------------|----------|
| GET | `/auth/login` | Public | URL/редирект OIDC (BFF; PKCE) |
| POST | `/auth/callback` | Public | Обмен code→tokens (BFF), выдача httpOnly cookie |
| POST | `/auth/refresh` | Refresh cookie/body | Новая пара access/refresh |
| POST | `/auth/logout` | Authenticated | Revoke refresh / clear cookie |
| GET | `/auth/me` | Authenticated | Профиль + роли + scope |

**Пример `GET /auth/me` 200:**

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "display_name": "Иванов И.И.",
    "roles": ["app_admin", "duty_admin"],
    "ris_scope": ["1000", "2001"]
  }
}
```

Поле `email` может быть `null`, если в IdP не передаётся (см. [`02-data-model.md`](02-data-model.md) §4.1).

**401:** нет токена. **403:** `is_active=false`.

**Риски:** утечка refresh в логах — только httpOnly cookie.

**Зафиксировано:** клиент — **BFF** (не pure SPA с токеном в storage).

---

## 3. Users / roles / permissions / scopes

Все под **balancing_admin** (и опционально audit read для moderator — см. матрицу).

| Method | URL | RBAC |
|--------|-----|------|
| GET | `/users` | balancing_admin |
| POST | `/users` | balancing_admin |
| GET | `/users/{user_id}` | balancing_admin |
| PATCH | `/users/{user_id}` | balancing_admin |
| POST | `/users/{user_id}/roles` | balancing_admin |
| DELETE | `/users/{user_id}/roles/{role_code}` | balancing_admin |
| GET | `/users/{user_id}/scopes` | balancing_admin |
| PUT | `/users/{user_id}/scopes` | balancing_admin |
| GET | `/roles` | authenticated (read-only справочник) |
| GET | `/permissions` | balancing_admin |

**Пример `PUT /users/{id}/scopes`:**

```json
{ "ris_codes": ["1000", "2001"] }
```

**409:** дубликат назначения.

**Риски:** массовая ошибка scope — audit + rollback транзакции.

**Зафиксировано:** синхронизация пользователей из IdP **по расписанию не выполняется** — только **JIT** при входе (`/auth/me`, валидация токена).

---

## 4. Maps / versions / diff

### 4.1 Карты

| Method | URL | RBAC + scope |
|--------|-----|----------------|
| GET | `/maps` | `maps:read` — список **всех** карт (опционально query-фильтры); **AccessScope** не ограничивает выдачу; **пагинация cursor-based** (v1) |
| POST | `/maps` | app_admin, balancing_admin — body.ris_code ∈ scope |
| GET | `/maps/{map_id}` | `maps:read` — без проверки `map.ris_code ∈ scope` |
| PATCH | `/maps/{map_id}` | metadata only (если нужно), редко |

### 4.2 Версии

| Method | URL | Описание |
|--------|-----|----------|
| GET | `/maps/{map_id}/versions` | Список версий |
| POST | `/maps/{map_id}/versions` | Создать новую draft (fork) |
| GET | `/maps/{map_id}/versions/{ver_id}` | Деталь версии + content |
| PATCH | `/maps/{map_id}/versions/{ver_id}` | Обновить только draft/needs_rework* |

\*по политике из `03-workflows-state-machine.md`.

### 4.3 Workflow

| Method | URL | Описание |
|--------|-----|----------|
| POST | `/maps/{map_id}/versions/{ver_id}/submit` | submit_for_review |
| POST | `/maps/{map_id}/versions/{ver_id}/approve` | moderator |
| POST | `/maps/{map_id}/versions/{ver_id}/reject` | moderator |
| POST | `/maps/{map_id}/versions/{ver_id}/rework` | moderator |
| POST | `/maps/{map_id}/versions/{ver_id}/apply` | duty_admin + body.work_ticket |
| POST | `/maps/{map_id}/versions/{ver_id}/rollback` | duty_admin (на уровне map может быть POST `/maps/{id}/rollback`) |

**Пример submit:**

```json
POST .../submit
{}
```

**409:** неверный статус; **422:** validation block.

**Пример apply:**

```json
{
  "work_ticket": "TICKET-0123456789"
}
```

### 4.4 Diff

| Method | URL | Описание |
|--------|-----|----------|
| GET | `/maps/{map_id}/versions/diff?from={a}&to={b}` | Сравнение **двух снимков версий** — структурированный список отличий для UI (не хранить RFC 6902 JSON Patch в БД как канон) |

**Пример ответа diff:**

```json
{
  "from_version_id": "uuid-a",
  "to_version_id": "uuid-b",
  "changes": [
    { "kind": "changed", "path": "virtualServers[0].vip", "valueA": "10.0.0.1", "valueB": "10.0.0.2" }
  ]
}
```

**Риски:** большие ответы — limit depth + pagination.

**Зафиксировано:** **хранение JSON Patch в системе не требуется**; сравнение версий — по **двум сохранённым состояниям** (`content` версий); ответ diff — **вычисляемый** для отображения (в т.ч. двухпанельный просмотр в UI).

---

## 5. Review / moderation / inbox

| Method | URL | Описание |
|--------|-----|----------|
| GET | `/moderation/inbox` | Версии в `pending_review` (фильтр scope) |
| GET | `/maps/{map_id}/approval-requests` | История заявок |

**403:** не moderator.

---

## 6. Validation rules

| Method | URL | RBAC |
|--------|-----|------|
| GET | `/validation-rules` | authenticated |
| POST | `/validation-rules` | balancing_admin |
| PATCH | `/validation-rules/{id}` | balancing_admin |
| POST | `/validation-rules/{id}/test` | balancing_admin — прогон на примере JSON |

**Пример create:**

```json
{
  "code": "fqdn_format",
  "name": "FQDN",
  "type": "regex",
  "severity": "block",
  "config": { "path": "virtualServers[*].balancerFqdn", "pattern": "^[a-z0-9.-]+$" },
  "applies_at": ["submit", "approve", "apply"],
  "is_active": true,
  "priority": 10
}
```

---

## 7. Dictionaries

| Method | URL | RBAC |
|--------|-----|------|
| GET | `/dictionaries` | authenticated |
| GET | `/dictionaries/{code}/items` | authenticated |
| POST | `/dictionaries` | balancing_admin |
| PUT | `/dictionaries/{code}/items` | balancing_admin |

**422:** нарушение уникальности key.

---

## 8. Audit

| Method | URL | RBAC |
|--------|-----|------|
| GET | `/audit` | balancing_admin; частично duty/moderator с фильтром |
| GET | `/audit/entities/{type}/{id}` | как выше |

**Query:** `from`, `to`, `actor_id`, `action`, `entity_type`.

**Риски:** PII в payload — маскирование.

---

## 9. Импорт карты из Word (сервер)

**Зафиксировано:** разбор **`.docx` выполняется на фронтенде**; **бинарник на backend не загружается**. Сервер принимает уже **структурированный JSON** (результат парсинга в браузере) для предпросмотра/записи в draft.

| Method | URL | Описание |
|--------|-----|----------|
| POST | `/maps/{map_id}/versions/{ver_id}/import/parsed` | body: JSON с распарсенным содержимым + warnings — запись в `draft` (валидация на сервере) |

**413:** payload слишком большой. **422:** не проходит валидацию схемы.

---

## 10. Пример структуры FastAPI (роутеры + сервисы)

```
app/
  main.py
  api/
    v1/
      router.py
      deps.py          # get_current_user, require_roles, require_scope
      auth.py
      users.py
      maps.py
      versions.py
      moderation.py
      validation.py
      dictionaries.py
      audit.py
      import_parsed.py
  services/
    map_service.py
    workflow_service.py
    validation_engine.py
    audit_service.py
  domain/
    state_machine.py
  models/
  schemas/
```

**Риски:** толстые роутеры — вся логика в `services/`.

**Зафиксировано:** схемы и валидация — **только Pydantic v2**.

---

## 11. Риски (документ целиком)

| Риск | Митигация |
|------|-----------|
| Дрейф OpenAPI и кода | Генерация схем из FastAPI + CI check |
| Scope bypass | Центральный `deps.assert_ris_access(map.ris_code)` |

---

## 12. Зафиксированные решения (документ целиком)

1. **Пагинация для `GET /maps`:** **cursor-based** — да.
2. **Префикс `/api/v2`:** политика breaking change и миграция — **по факту первого ломающего изменения**, до этого отдельный major не вводим.
