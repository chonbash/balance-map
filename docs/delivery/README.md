# Поставка по 12-недельному плану (Pilot/UAT → PROD)

Операционные чеклисты и runbook’и для команды (аналитика, дизайн, frontend, QA, DevOps). **План-файл в Cursor не дублируется здесь** — только исполнимые артефакты.

| Документ | Назначение | Этап плана |
|----------|------------|------------|
| [`core-flow-uat-checklist.md`](core-flow-uat-checklist.md) | Реализация и проверка core flow до submit/review/apply на UAT | Недели 3–6 |
| [`moderation-duty-admin-e2e.md`](moderation-duty-admin-e2e.md) | Готовность модерации, дежурного контура и админок к e2e | Недели 7–9 |
| [`uat-pilot-and-release-gates.md`](uat-pilot-and-release-gates.md) | Пилот UAT, hardening, gates перед PROD | Недели 10–11 |
| [`prod-release-hypercare.md`](prod-release-hypercare.md) | PROD go-live и первая неделя hypercare | Неделя 12 |

**Шаблоны:** [`templates/uat-session-protocol.template.md`](templates/uat-session-protocol.template.md), [`templates/go-no-go.template.md`](templates/go-no-go.template.md).

**Трассировка требований:** [`../14-requirements-traceability.md`](../14-requirements-traceability.md).

**Критерии приёмки продукта:** [`../12-acceptance-criteria.md`](../12-acceptance-criteria.md).
