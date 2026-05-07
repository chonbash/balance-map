/**
 * Единый словарь пользовательских формулировок (без техно-жаргона в основном слое UI).
 */

export const appName = 'Карты балансировки'

export const nav = {
  maps: 'Карты',
  moderation: 'Очередь согласования',
  duty: 'Внедрение',
  audit: 'Журнал событий',
  adminUsers: 'Пользователи и доступ',
  validationRules: 'Проверки при заполнении',
  dictionaries: 'Справочники',
} as const

export const navSections = {
  main: 'Работа',
  operations: 'Эксплуатация',
  admin: 'Администрирование',
} as const

/** Статусы версии карты — человекочитаемые подписи */
const VERSION_STATUS_LABELS: Record<string, string> = {
  draft: 'Черновик',
  pending_review: 'На согласовании',
  needs_rework: 'Нужна доработка',
  approved: 'Согласовано',
  rejected: 'Отклонено',
  applied: 'Внедрено',
}

export function versionStatusLabel(status: string | null | undefined): string {
  if (!status) return '—'
  return VERSION_STATUS_LABELS[status] ?? status
}

/** Статус карты (текущее состояние публикации) */
export function mapAppliedStatusLabel(status: string | null | undefined): string {
  return versionStatusLabel(status)
}

/** Тип изменения в сравнении версий */
export function diffChangeKindLabel(kind: string): string {
  const m: Record<string, string> = {
    added: 'Добавлено',
    removed: 'Удалено',
    changed: 'Изменено',
  }
  return m[kind] ?? kind
}

export const workflowPhaseLabels: Record<string, string> = {
  edit: 'Редактирование',
  submit: 'Отправка',
  approve: 'Согласование',
  apply: 'Внедрение',
}

export const ruleSeverityLabels: Record<string, string> = {
  block: 'Блокирует отправку',
  crit: 'Критично',
  warn: 'Предупреждение',
}

export const ruleTypeLabels: Record<string, string> = {
  required: 'Обязательное поле',
  regex: 'Формат (регулярное выражение)',
  range: 'Диапазон значений',
}
