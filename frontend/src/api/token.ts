const KEY = 'bm_access_token'

export function getAccessToken(): string | null {
  return sessionStorage.getItem(KEY)
}

export function setAccessToken(token: string | null): void {
  if (token) sessionStorage.setItem(KEY, token)
  else sessionStorage.removeItem(KEY)
}
