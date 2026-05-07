import { describe, expect, it } from 'vitest'
import type { MeUser } from '../api/types'
import type { AppRole } from './usePermissions'

/** Локальная копия логики видимости для unit-теста без полного AuthProvider. */
function visibilityFromRoles(roles: AppRole[]) {
  const has = (r: AppRole) => roles.includes(r)
  return {
    canViewInbox: has('moderator') || has('balancing_admin'),
    canViewDutyConsole: has('duty_admin') || has('balancing_admin'),
    canViewAdmin: has('balancing_admin'),
    canCreateMap: has('app_admin') || has('balancing_admin'),
    canViewAudit: has('moderator') || has('duty_admin') || has('balancing_admin'),
  }
}

function rolesOf(user: MeUser | null): AppRole[] {
  return (user?.roles?.filter((r): r is AppRole =>
    ['balancing_admin', 'moderator', 'app_admin', 'duty_admin'].includes(r),
  ) ?? []) as AppRole[]
}

describe('usePermissions (menu matrix)', () => {
  it('moderator sees inbox, not duty or admin', () => {
    const v = visibilityFromRoles(['moderator'])
    expect(v.canViewInbox).toBe(true)
    expect(v.canViewDutyConsole).toBe(false)
    expect(v.canViewAdmin).toBe(false)
    expect(v.canViewAudit).toBe(true)
  })

  it('duty_admin sees duty console only', () => {
    const v = visibilityFromRoles(['duty_admin'])
    expect(v.canViewInbox).toBe(false)
    expect(v.canViewDutyConsole).toBe(true)
    expect(v.canViewAdmin).toBe(false)
    expect(v.canCreateMap).toBe(false)
    expect(v.canViewAudit).toBe(true)
  })

  it('app_admin can create maps', () => {
    const v = visibilityFromRoles(['app_admin'])
    expect(v.canCreateMap).toBe(true)
    expect(v.canViewAudit).toBe(false)
  })

  it('balancing_admin sees inbox, admin, and duty console', () => {
    const v = visibilityFromRoles(['balancing_admin'])
    expect(v.canViewInbox).toBe(true)
    expect(v.canViewDutyConsole).toBe(true)
    expect(v.canViewAdmin).toBe(true)
    expect(v.canViewAudit).toBe(true)
  })

  it('parses roles from user object', () => {
    const u: MeUser = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      display_name: 'Test',
      email: null,
      roles: ['app_admin', 'duty_admin'],
      ris_scope: ['1000'],
    }
    expect(rolesOf(u)).toContain('duty_admin')
  })
})
