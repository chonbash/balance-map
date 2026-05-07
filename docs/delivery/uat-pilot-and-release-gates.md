# Пилот UAT, hardening и release gates (PROD readiness)

**Цель:** провести пилот с реальными пользователями, закрыть критичные дефекты, выполнить hardening и пройти gates **D → E** перед выкладкой в PROD.

**Опора:** [`12-acceptance-criteria.md`](../12-acceptance-criteria.md), [`09-nfr.md`](../09-nfr.md), [`05-security-auth.md`](../05-security-auth.md), [`10-test-strategy.md`](../10-test-strategy.md).

---

## 1. Участники и расписание пилота

| Роль | Ответственность |
|------|-----------------|
| Владелец продукта / заказчик | Приоритизация дефектов, sign-off UAT |
| Системный аналитик | Фиксация решений по спорным сценариям |
| QA lead | Протокол сессий, статус тестов |
| Frontend lead | Оценка UX-фиксов, freeze перед PROD |
| DevOps | Стабильность стенда, логи, метрики |

**Артефакты:** протокол встречи (дата, участники, список сценариев, блокеры), список дефектов с severity.

---

## 2. Сценарии пилота (минимум)

1. Полный цикл: создание карты → редактирование → submit → модерация → apply.
2. Отклонение и повторная подача.
3. Rework с замечаниями и новой draft-версией.
4. Дежурный: apply и rollback с различимыми причинами в UI.
5. Админ: изменение scope пользователя и проверка эффекта на записи.
6. Негатив: доступ без прав (403), просроченная сессия (401).

---

## 3. Hardening чеклист

### 3.1 Безопасность

- [ ] CORS prod: только whitelist origin; credentials не с `*`.
- [ ] Заголовки: HSTS (где применимо), `X-Content-Type-Options`, `frame-ancestors`.
- [ ] Rate limit: login/refresh/nginx — по [`05-security-auth.md`](../05-security-auth.md).
- [ ] CSRF: для cookie refresh — SameSite + CSRF token по спецификации BFF.
- [ ] Секреты не в git; только vault/K8s Secrets.

### 3.2 Наблюдаемость

- [ ] Структурированные логи приложения; маскирование Authorization.
- [ ] Алерты на 5xx и error rate login (по возможности площадки).

### 3.3 Регрессия

- [ ] Полный регрессионный пакет по [`10-test-strategy.md`](../10-test-strategy.md).
- [ ] Все **critical/high** дефекты закрыты или приняты с планом.

### 3.4 Производительность (sanity)

- [ ] Ключевые операции на UAT в пределах целевой нагрузки (~10 RPS) — без деградации UX ([`01-architecture.md`](../01-architecture.md)).

---

## 4. Release gates

| Gate | Срок (план 12 недель) | Критерии |
|------|------------------------|----------|
| **D** | Конец недели 11 | UAT sign-off; нет открытых critical/high по core flow; hardening §3 выполнен |
| **E** | Неделя 12 | PROD readiness checklist (ниже); go/no-go подписан |

### PROD readiness (краткий чеклист)

- [ ] Версия образов зафиксирована (tag); миграции БД применены.
- [ ] Конфиг IdP PROD (ЕПА) проверен: redirect URI, client, секреты.
- [ ] Backup/политика данных согласована с [`09-nfr.md`](../09-nfr.md).
- [ ] Runbook и контакты on-call — в [`prod-release-hypercare.md`](prod-release-hypercare.md).
- [ ] Post-deploy smoke (авто или ручной) готов.

---

## 5. Риски

| Риск | Митигация |
|------|-----------|
| Scope creep в пилоте | Только P0/P1 в freeze окне; остальное backlog |
| Нестабильный UAT | Заморозка деплоев за 24ч до сессии пилота |
