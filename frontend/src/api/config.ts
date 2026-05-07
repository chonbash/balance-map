/**
 * Базовый префикс API ([`04-api-spec`](../../docs/04-api-spec.md)): `/api/v1`.
 */
export const API_PREFIX = '/api/v1'

/**
 * Собирает URL к эндпоинту. `path` — как в OpenAPI, например `/auth/me`.
 * `VITE_API_BASE_URL` — опциональный абсолютный префикс (origin/staging).
 */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  const base = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? ''
  if (base) {
    return `${base}${API_PREFIX}${normalized}`
  }
  return `${API_PREFIX}${normalized}`
}
