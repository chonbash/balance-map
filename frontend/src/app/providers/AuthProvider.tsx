import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import * as authApi from '../../api/endpoints/auth'
import type { MeUser } from '../../api/types'

export type AuthContextValue = {
  user: MeUser | null
  isLoading: boolean
  error: Error | null
  refetch: () => Promise<void>
  login: () => void
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, isLoading, error, refetch: refetchQuery } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: authApi.getMeOrAnonymous,
  })

  const user = data?.user ?? null

  /** Dev: форма на `/login`; prod: позже заменить на IdP (`getLoginPageUrl`). */
  const login = useCallback(() => {
    navigate('/login')
  }, [navigate])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    }
  }, [queryClient])

  const refetch = useCallback(async () => {
    await refetchQuery()
  }, [refetchQuery])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      error: error instanceof Error ? error : null,
      refetch,
      login,
      logout,
    }),
    [user, isLoading, error, refetch, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
