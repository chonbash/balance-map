# 10. Тестовая стратегия

## 1. Пирамида тестов

| Уровень | Покрытие | Инструменты |
|---------|----------|-------------|
| Unit (backend) | validation engine, state machine, scope helpers | pytest |
| Unit (frontend) | hooks, permissions matrix | vitest/jest |
| Integration | API + SQLite test DB | pytest + httpx AsyncClient |
| RBAC/scope | матрица комбинаций ролей | параметризованные тесты |
| Workflow | переходы статусов, guards | доменные тесты |
| E2E по ролях | критические сценарии | Playwright |
| Word import (клиент) | золотые `.docx` | snapshot JSON после парсера в браузере + diff |
| Negative/security | 401/403, injection, rate limit | pytest + отдельный job |

**Риски:** flaky E2E — изолированная БД per run.

**Зафиксировано:** **nightly полный E2E** — да (отдельный job/расписание на стенде).

---

## 2. Unit (backend)

| Модуль | Кейсы |
|--------|-------|
| `state_machine` | недопустимые переходы → exception |
| `validation_engine` | block/crit/warn, priority |
| `ris_scope` | граничные ris_code |

**Критерий:** ≥ 80% покрытия критичных модулей (цель).

---

## 3. Integration (API + DB)

| Сценарий | Проверка |
|----------|----------|
| Создать карту | UNIQUE constraint |
| Submit | статус + ApprovalRequest |
| Approve → apply | work_ticket формат |
| Rollback | новая applied / pointer |

**Риски:** миграции Alembic — тест `upgrade head` на чистой БД.

---

## 4. RBAC / scope tests

Матрица: для каждой роли и endpoint ожидается 200 vs 403.

Примеры:

- `app_admin` без scope → 403 на чужой RIS.
- `moderator` → 403 на `POST /users`.

---

## 5. E2E по ролям (минимум)

| Сценарий | Роли |
|----------|------|
| Полный happy path | app_admin → moderator → duty_admin |
| Rework цикл | moderator rework → app_admin fix → submit |
| Запрет apply из draft | duty_admin |

---

## 6. Workflow tests

- Параллельные submit — 409.
- Повторный approve — 409.

---

## 7. Word import tests

- Фикстуры из эталонных документов (анонимизированных).
- Сравнение с эталонным JSON (допускается порядок массивов с сортировкой).

**Риски:** хрупкость к пробелам — нормализация как в проде.

---

## 8. Negative / security

| Тест | Ожидание |
|------|-----------|
| Нет Authorization | 401 |
| Чужая карта (сущность есть, нет scope) | **403** |
| SQLi в query params | безопасный ответ |
| Oversized body | 413 |

---

## 9. Риски (документ целиком)

| Риск | Митигация |
|------|-----------|
| Долгий CI | parallel jobs, только smoke на PR |

---

## 10. Зафиксированные решения (документ целиком)

1. **Coverage gate в CI:** **не ниже 70%** на согласованном наборе тестов (уточнить при настройке пайплайна: unit vs integration).
2. **Нагрузочное тестирование (k6 и аналоги):** **не требуется** до релиза v1.
