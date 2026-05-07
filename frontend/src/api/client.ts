import { apiUrl } from './config'
import { getAccessToken, setAccessToken } from './token'

/** Envelope ошибок (прямой JSON) или вложенный `detail` от FastAPI. */
export type ApiErrorBody = {
  error: {
    code: string
    message: string
    details?: Record<string, unknown>
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: Record<string, unknown>

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

function isApiErrorBody(x: unknown): x is ApiErrorBody {
  return (
    typeof x === 'object' &&
    x !== null &&
    'error' in x &&
    typeof (x as ApiErrorBody).error === 'object' &&
    (x as ApiErrorBody).error !== null
  )
}

/** FastAPI: `{"detail": {"error": {...}}}` или `{"detail": "..."}`. */
function parseBackendError(raw: unknown): {
  message: string
  code?: string
  details?: Record<string, unknown>
} | null {
  if (isApiErrorBody(raw)) {
    const e = raw.error
    return { message: e.message, code: e.code, details: e.details }
  }
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const detail = r.detail
  if (typeof detail === 'object' && detail !== null && 'error' in detail) {
    const inner = (detail as { error: { code?: string; message: string; details?: Record<string, unknown> } }).error
    if (inner && typeof inner.message === 'string') {
      return {
        message: inner.message,
        code: inner.code,
        details: inner.details,
      }
    }
  }
  if (typeof detail === 'string') {
    return { message: detail }
  }
  return null
}

export type ApiFetchOptions = RequestInit & {
  _skipAuth?: boolean
}

/**
 * Вызов API: Bearer-токен (dev-login / JWT), при 401 — сброс сессии.
 * Продакшен: при появлении BFF с cookie можно переключить на `credentials` без Bearer.
 */
export async function apiFetch<T>(path: string, init: ApiFetchOptions = {}): Promise<T> {
  const { _skipAuth, ...reqInit } = init
  const headers = new Headers(reqInit.headers)
  if (reqInit.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const token = _skipAuth ? null : getAccessToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const url = apiUrl(path)
  const res = await fetch(url, {
    ...reqInit,
    headers,
    credentials: 'omit',
  })

  if (res.status === 401) {
    setAccessToken(null)
  }

  if (!res.ok) {
    const raw = await parseBody(res)
    const parsed = parseBackendError(raw)
    if (parsed) {
      throw new ApiError(
        parsed.message,
        res.status,
        parsed.code,
        parsed.details,
      )
    }
    throw new ApiError(res.statusText || 'Request failed', res.status)
  }

  if (res.status === 204) {
    return undefined as T
  }

  const raw = await parseBody(res)
  return raw as T
}
