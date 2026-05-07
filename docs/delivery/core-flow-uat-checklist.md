# Core user flow — реализация и проверка на UAT

**Цель:** закрыть поток **login → maps → draft/edit → submit** с интеграцией API и базовой обработкой ошибок до перехода к полной модерации (см. отдельный чеклист).

**Опора:** [`06-frontend-spec.md`](../06-frontend-spec.md), [`04-api-spec.md`](../04-api-spec.md), [`05-security-auth.md`](../05-security-auth.md).

---

## 1. Definition of Ready (перед стартом разработки)

- [ ] OpenAPI/контракт для `GET /auth/me`, `GET /maps`, `GET/POST/PATCH .../versions`, `POST .../submit` согласован с backend.
- [ ] Макеты: Login/Callback, список карт, карточка, редактор draft (MVP полей).
- [ ] Тестовые пользователи UAT: минимум `app_admin` с RIS scope.

---

## 2. Реализация (frontend) — чеклист

### 2.1 Auth и сессия

- [ ] Роут login и callback (`/callback`); редирект на IdP; обработка ошибок callback.
- [ ] API client: запросы с access token; **401 →** попытка refresh (`POST /auth/refresh`); повтор 401 → редирект login.
- [ ] После успешной сессии — загрузка `GET /auth/me` (роли, `ris_scope`, `email` nullable).
- [ ] Logout очищает клиентское состояние и вызывает `POST /auth/logout`.

### 2.2 Карты и версии

- [ ] `GET /maps` — список с cursor pagination; фильтры по спецификации; skeleton/empty/error.
- [ ] `POST /maps` — создание (только роли с правом); `ris_code` ∈ scope для app_admin.
- [ ] `GET /maps/{id}` — метаданные + доступ к истории версий.
- [ ] `GET /maps/{id}/versions` — таблица/список версий со статусами.
- [ ] `PATCH .../versions/{ver_id}` — автосохранение draft (debounce); индикатор saving.
- [ ] `POST .../submit` — submit только из `draft`; отображение 422 validation envelope.

### 2.3 Обработка ошибок (единая)

- [ ] **401** — refresh или login.
- [ ] **403** — сообщение «недостаточно прав» (не маскировать как «не найдено»).
- [ ] **409** — конфликт версии/статуса; предложить перезагрузку данных.
- [ ] **422** — показать поля/сообщения валидации с сервера.

### 2.4 Безопасность UX

- [ ] Не хранить refresh в localStorage; учитывать cookie/BFF поведение из [`05-security-auth.md`](../05-security-auth.md).

---

## 3. QA — smoke на UAT (обязательный минимум)

| # | Сценарий | Ожидание |
|---|----------|----------|
| S1 | Логин под `app_admin` | `/auth/me` 200, UI отображает контекст пользователя |
| S2 | Список карт | 200, пагинация работает |
| S3 | Создание карты в своем RIS | 201, карта в списке |
| S4 | Попытка создать карту в чужом RIS (если API позволяет body) | **403** |
| S5 | Редактирование draft, autosave | PATCH 200, индикатор без потери данных |
| S6 | Submit | статус версии `pending_review`, нет обхода в UI |
| S7 | Параллельное редактирование (два клиента) | **409** или корректное сообщение |

### 3.1 Сквозной smoke до apply (когда доступны роли moderator + duty на UAT)

| # | Сценарий | Ожидание |
|---|----------|----------|
| S8 | Под пользователем moderator: approve версии в `pending_review` | Статус `approved`, контент read-only |
| S9 | Под duty_admin: `apply` с валидным `work_ticket` | Статус `applied`, запись в аудите (при проверке API) |
| S10 | Повторный `apply` той же версии с тем же ticket | Успех без дублирования эффекта (idempotent) |

Полная матрица модерации/rollback — в [`moderation-duty-admin-e2e.md`](moderation-duty-admin-e2e.md).

---

## 4. Definition of Done (выход из фазы core)

- [ ] Все пункты §2 и §3 выполнены на **UAT** стенде.
- [ ] Зафиксированы известные ограничения (ссылка на backlog).
- [ ] Регрессия smoke автоматизирована минимум для S1–S6 (e2e по [`10-test-strategy.md`](../10-test-strategy.md)).

---

## 5. Риски

| Риск | Действие |
|------|----------|
| Loop редиректов OAuth | Проверить state/PKCE; отдельный тест-кейс |
| Flaky e2e | Изолированная БД/сид на прогон |
