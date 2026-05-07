import { apiUrl } from '../config'
import { apiFetch, ApiError } from '../client'
import type { MeResponse } from '../types'
import { setAccessToken } from '../token'

/** `GET /auth/me` — см. OpenAPI `MeResponse`. */
export async function getMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>('/auth/me')
}

/**
 * Текущая сессия: 401 не считается ошибкой приложения — возвращаем `null`.
 */
export async function getMeOrAnonymous(): Promise<MeResponse | null> {
  try {
    return await getMe()
  } catch (e: unknown) {
    if (e instanceof ApiError && e.status === 401) {
      return null
    }
    throw e
  }
}

/** Dev-only: `POST /auth/dev-login` — см. backend `auth.py`. */
export async function devLogin(email: string): Promise<void> {
  const data = await apiFetch<{ access_token: string }>('/auth/dev-login', {
    method: 'POST',
    body: JSON.stringify({ email }),
    _skipAuth: true,
  })
  setAccessToken(data.access_token)
}

/** Редирект на IdP (когда будет OIDC/BFF). */
export function getLoginPageUrl(): string {
  return apiUrl('/auth/login')
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<unknown>('/auth/logout', { method: 'POST', body: '{}' })
  } finally {
    setAccessToken(null)
  }
}
