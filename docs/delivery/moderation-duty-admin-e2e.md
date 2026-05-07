# Модерация, дежурный контур и админки — e2e-ready

**Цель:** довести до состояния **полного прохождения** тестов по state machine, RBAC и админским разделам перед пилотом UAT.

**Опора:** [`03-workflows-state-machine.md`](../03-workflows-state-machine.md), [`02-data-model.md`](../02-data-model.md) §5, [`04-api-spec.md`](../04-api-spec.md), [`06-frontend-spec.md`](../06-frontend-spec.md) §3.6–3.11.

---

## 1. Реализация — чеклист по областям

### 1.1 Moderator inbox

- [ ] `GET /moderation/inbox` — таблица: map id, RIS, версия, статус, автор, время submit, возраст в очереди ([`06-frontend-spec.md`](../06-frontend-spec.md) §3.2).
- [ ] Действия: `POST .../approve`, `/reject`, `/rework` с модалками; для rework — обязательный remark по workflow.
- [ ] Меню «Inbox» видно только moderator / balancing_admin ([`06-frontend-spec.md`](../06-frontend-spec.md) §4).

### 1.2 Версии, rework, fork

- [ ] После `needs_rework` — создание **новой** draft-версии (`POST .../versions`), старая строка не редактируется как draft.
- [ ] Ограничение «не более 2 активных draft» отражено в UI (сообщение/блок при попытке третьего — по факту API).

### 1.3 Diff

- [ ] `GET .../versions/diff?from=&to=` — side-by-side или таблица изменений; обработка больших ответов (лимиты UI).

### 1.4 Duty console (apply / rollback)

- [ ] `POST .../apply` с телом `work_ticket`; формат `^TICKET-\d{10}$` (паттерн настраивается через `WORK_TICKET_PATTERN`).
- [ ] Повторный apply той же версии с тем же ticket — **успех без дублирования эффекта** (idempotent).
- [ ] `POST .../rollback` — подтверждение; **визуально отличать** «откат после apply» от «отклонено модератором» ([`03-workflows-state-machine.md`](../03-workflows-state-machine.md) §2).
- [ ] `duty_admin` — apply только в scope; `balancing_admin` — без ограничения scope.

### 1.5 Админки (`balancing_admin`)

- [ ] Пользователи: `GET/POST/PATCH /users`, роли, `PUT .../scopes`.
- [ ] Правила: CRUD `/validation-rules`, test harness `POST .../test`.
- [ ] Справочники: `/dictionaries`, `PUT .../items`.
- [ ] Страница **403** при прямом URL без прав.

### 1.6 Аудит (read по ролям)

- [ ] `GET /audit` с фильтрами — согласно матрице [`02-data-model.md`](../02-data-model.md) §5.

---

## 2. E2E набор (обязательный минимум)

| ID | Сценарий | Роли |
|----|----------|------|
| E2E-01 | Happy path: draft → submit → approve → apply | app_admin → moderator → duty_admin |
| E2E-02 | Reject с комментарием → новая работа через новый draft | moderator, app_admin |
| E2E-03 | Rework → fork draft → снова submit → approve | moderator, app_admin |
| E2E-04 | Apply без approve | duty_admin → ожидание **409/422** |
| E2E-05 | Запись в чужой RIS | app_admin → **403** |
| E2E-06 | Moderator не открывает admin users | moderator → **403** на `/users` |
| E2E-07 | Rollback applied → предыдущая applied актуальна | duty_admin, проверка UI + audit при наличии |

---

## 3. Definition of Done (e2e-ready)

- [ ] Все пункты §1 реализованы на UAT.
- [ ] Прогон §2 зелёный в CI или зафиксирован как ручной регресс с подписью QA lead.
- [ ] Матрица RBAC для новых endpoint обновлена в [`../14-requirements-traceability.md`](../14-requirements-traceability.md) при изменениях.

---

## 4. Риски

| Риск | Митигация |
|------|-----------|
| Путаница rollback vs reject | Отдельные бейджи + тест-кейсы на копии данных |
| Долгий diff | Пагинация/лимит глубины на UI |
