/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Полный origin API (например https://api.example.com). Пусто — относительные URL с текущего origin. */
  readonly VITE_API_BASE_URL: string
  /** Регекс номера тикета на apply. По умолчанию `^TICKET-\d{10}$`. */
  readonly VITE_WORK_TICKET_PATTERN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
