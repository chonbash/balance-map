import { apiFetch } from '../client'

export type AuditLogItem = {
  id: number
  ts: string
  actor_id: string
  action: string
  entity_type: string
  entity_id: string
  payload: unknown
}

export type AuditListResponse = {
  items: AuditLogItem[]
}

export type AuditListQuery = {
  limit?: number
  action?: string
  entity_type?: string
  actor_id?: string
  from?: string
  to?: string
}

function buildQuery(q: AuditListQuery): string {
  const p = new URLSearchParams()
  if (q.limit != null) p.set('limit', String(q.limit))
  if (q.action) p.set('action', q.action)
  if (q.entity_type) p.set('entity_type', q.entity_type)
  if (q.actor_id) p.set('actor_id', q.actor_id)
  if (q.from) p.set('from', q.from)
  if (q.to) p.set('to', q.to)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export async function listAuditLogs(query: AuditListQuery = {}): Promise<AuditListResponse> {
  return apiFetch<AuditListResponse>(`/audit${buildQuery(query)}`)
}
