import { apiFetch } from '../client'

export type ValidationRuleDto = {
  id: string
  code: string
  name: string
  type: string
  severity: string
  config: Record<string, unknown>
  applies_at: string[]
  is_active: boolean
  priority: number
}

export type ValidationRulesListResponse = {
  items: ValidationRuleDto[]
}

export async function listValidationRules(): Promise<ValidationRulesListResponse> {
  return apiFetch<ValidationRulesListResponse>('/validation-rules')
}

export type RuleCreateBody = {
  code: string
  name: string
  type: string
  severity: string
  config: Record<string, unknown>
  applies_at: string[]
  is_active?: boolean
  priority?: number
}

export async function createValidationRule(body: RuleCreateBody): Promise<{ id: string }> {
  return apiFetch<{ id: string }>('/validation-rules', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export type RulePatchBody = {
  name?: string | null
  is_active?: boolean | null
  config?: Record<string, unknown> | null
  applies_at?: string[] | null
  priority?: number | null
}

export async function patchValidationRule(
  ruleId: string,
  body: RulePatchBody,
): Promise<{ id: string }> {
  return apiFetch<{ id: string }>(`/validation-rules/${ruleId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export async function testValidationRule(
  ruleId: string,
  body: { sample: Record<string, unknown>; phase?: string },
): Promise<{ matched_message: string | null }> {
  return apiFetch<{ matched_message: string | null }>(
    `/validation-rules/${ruleId}/test`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}
