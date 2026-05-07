import { apiFetch } from '../client'
import type { BalancingMapCreate, BalancingMapSummary } from '../types'

export type MapsListResponse = {
  items: BalancingMapSummary[]
  next_cursor?: string | null
}

export type ListMapsQuery = {
  ris_code?: string
  q?: string
  cursor?: string
  limit?: number
}

function buildQuery(q: ListMapsQuery): string {
  const p = new URLSearchParams()
  if (q.ris_code) p.set('ris_code', q.ris_code)
  if (q.q) p.set('q', q.q)
  if (q.cursor) p.set('cursor', q.cursor)
  if (q.limit != null) p.set('limit', String(q.limit))
  const s = p.toString()
  return s ? `?${s}` : ''
}

export async function listMaps(query: ListMapsQuery = {}): Promise<MapsListResponse> {
  return apiFetch<MapsListResponse>(`/maps${buildQuery(query)}`)
}

export async function createMap(body: BalancingMapCreate): Promise<{ id: string }> {
  return apiFetch<{ id: string }>('/maps', { method: 'POST', body: JSON.stringify(body) })
}

export type MapDetail = {
  id: string
  ris_code: string
  fqdn: string
  port: number
  current_applied_version_id: string | null
}

export async function getMap(mapId: string): Promise<MapDetail> {
  return apiFetch<MapDetail>(`/maps/${mapId}`)
}

export type VersionListItem = {
  id: string
  version_number: number
  status: string
  created_at: string
  applied_at?: string | null
  work_ticket?: string | null
  rejected_kind?: string | null
  rollback_reason?: string | null
}

export async function listVersions(mapId: string): Promise<{ items: VersionListItem[] }> {
  return apiFetch<{ items: VersionListItem[] }>(`/maps/${mapId}/versions`)
}

export type VersionDetail = {
  id: string
  version_number: number
  status: string
  content: Record<string, unknown>
  schema_version: string
  lock_version: number
  remarks: { field_path?: string | null; text: string }[]
  applied_at?: string | null
  work_ticket?: string | null
  rejected_kind?: string | null
  rollback_reason?: string | null
}

export async function getVersion(mapId: string, versionId: string): Promise<VersionDetail> {
  return apiFetch<VersionDetail>(`/maps/${mapId}/versions/${versionId}`)
}

export async function patchVersion(
  mapId: string,
  versionId: string,
  body: {
    content?: Record<string, unknown>
    schema_version?: string
    lock_version?: number
  },
): Promise<{ id: string; lock_version: number }> {
  return apiFetch<{ id: string; lock_version: number }>(
    `/maps/${mapId}/versions/${versionId}`,
    { method: 'PATCH', body: JSON.stringify(body) },
  )
}

export async function submitVersion(mapId: string, versionId: string): Promise<void> {
  await apiFetch<unknown>(`/maps/${mapId}/versions/${versionId}/submit`, {
    method: 'POST',
    body: '{}',
  })
}

export async function importParsedVersion(
  mapId: string,
  versionId: string,
  body: {
    data: Record<string, unknown>
    import_report?: Record<string, unknown> | null
  },
): Promise<{ id: string; lock_version: number }> {
  return apiFetch<{ id: string; lock_version: number }>(
    `/maps/${mapId}/versions/${versionId}/import/parsed`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}

export async function createVersion(
  mapId: string,
  forkFromVersionId?: string,
): Promise<{ id: string }> {
  const body =
    forkFromVersionId != null
      ? JSON.stringify({ fork_from_version_id: forkFromVersionId })
      : JSON.stringify({})
  return apiFetch<{ id: string }>(`/maps/${mapId}/versions`, {
    method: 'POST',
    body,
  })
}

export async function approveVersion(mapId: string, versionId: string): Promise<void> {
  await apiFetch<unknown>(`/maps/${mapId}/versions/${versionId}/approve`, {
    method: 'POST',
    body: '{}',
  })
}

export async function rejectVersion(
  mapId: string,
  versionId: string,
  comment?: string | null,
): Promise<void> {
  await apiFetch<unknown>(`/maps/${mapId}/versions/${versionId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ comment: comment ?? null }),
  })
}

export type ReworkRemark = { field_path?: string | null; text: string }

export async function reworkVersion(
  mapId: string,
  versionId: string,
  remarks: ReworkRemark[],
): Promise<void> {
  await apiFetch<unknown>(`/maps/${mapId}/versions/${versionId}/rework`, {
    method: 'POST',
    body: JSON.stringify({ remarks }),
  })
}

/** Элемент diff из `compute_diff` (см. `backend/app/services/json_diff.py`). */
export type VersionDiffChange = {
  kind: 'added' | 'removed' | 'changed'
  path: string
  valueA?: unknown
  valueB?: unknown
}

export type VersionDiffResponse = {
  from_version_id: string
  to_version_id: string
  changes: VersionDiffChange[]
}

export async function getVersionDiff(
  mapId: string,
  fromVersionId: string,
  toVersionId: string,
): Promise<VersionDiffResponse> {
  const q = new URLSearchParams({
    from: fromVersionId,
    to: toVersionId,
  })
  return apiFetch<VersionDiffResponse>(`/maps/${mapId}/versions/diff?${q.toString()}`)
}

const WORK_TICKET_PATTERN_STR =
  import.meta.env.VITE_WORK_TICKET_PATTERN ?? '^TICKET-\\d{10}$'
const WORK_TICKET_PATTERN = new RegExp(WORK_TICKET_PATTERN_STR)

export function isValidWorkTicket(value: string): boolean {
  return WORK_TICKET_PATTERN.test(value.trim())
}

export async function applyVersion(
  mapId: string,
  versionId: string,
  workTicket: string,
): Promise<void> {
  await apiFetch<unknown>(`/maps/${mapId}/versions/${versionId}/apply`, {
    method: 'POST',
    body: JSON.stringify({ work_ticket: workTicket.trim() }),
  })
}

export async function rollbackMap(
  mapId: string,
  body: { reason?: string | null; toVersionId?: string | null },
): Promise<void> {
  await apiFetch<unknown>(`/maps/${mapId}/rollback`, {
    method: 'POST',
    body: JSON.stringify({
      reason: body.reason?.trim() || null,
      to_version_id: body.toVersionId ?? null,
    }),
  })
}
