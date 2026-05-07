import { useMemo } from 'react'
import { useAuth } from '../app/providers/AuthProvider'

/** Роли из спецификации frontend. */
export type AppRole =
  | 'balancing_admin'
  | 'moderator'
  | 'app_admin'
  | 'duty_admin'

/**
 * Видимость пунктов меню по матрице §4 `06-frontend-spec.md`:
 * Inbox — moderator + balancing_admin; Внедрение — duty_admin + balancing_admin; Админки — balancing_admin;
 * Аудит — moderator, duty_admin, balancing_admin (`audit:read` на backend).
 */
export function usePermissions() {
  const { user, isLoading } = useAuth()

  return useMemo(() => {
    const roles = user?.roles ?? []
    const has = (r: AppRole) => roles.includes(r)

    return {
      isLoading,
      roles,
      user,
      hasRole: has,
      /** Карты — у всех аутентифицированных. */
      canViewMaps: Boolean(user),
      canViewInbox: has('moderator') || has('balancing_admin'),
      /** Пункт «Внедрение» в меню: duty_admin и balancing_admin (apply/rollback на backend). */
      canViewDutyConsole: has('duty_admin') || has('balancing_admin'),
      canViewAdmin: has('balancing_admin'),
      /** Создание карт: app_admin / balancing_admin (scope проверяет backend). */
      canCreateMap: has('app_admin') || has('balancing_admin'),
      /** Журнал аудита: те же роли, что имеют `audit:read` в RBAC. */
      canViewAudit:
        has('moderator') || has('duty_admin') || has('balancing_admin'),
    }
  }, [user, isLoading])
}
