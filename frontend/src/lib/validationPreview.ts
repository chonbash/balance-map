/**
 * Локальная проверка по активным правилам (зеркало `validation_engine.evaluate_rule`).
 * Используется для UX до submit; источник истины — backend.
 */

import type { ValidationRuleDto } from '../api/endpoints/validation'

function getPath(obj: unknown, path: string): unknown {
  const p = path.trim().replace(/^\//, '').replace(/\//g, '.')
  let cur: unknown = obj
  for (const part of p.split('.')) {
    if (!part) continue
    if (cur == null) return undefined
    if (typeof cur === 'object' && cur !== null && part in cur) {
      cur = (cur as Record<string, unknown>)[part]
    } else {
      return undefined
    }
  }
  return cur
}

export function evaluateRuleMessage(
  rule: ValidationRuleDto,
  content: Record<string, unknown>,
  phase: string,
): string | null {
  const applies = rule.applies_at
  if (Array.isArray(applies) && !applies.includes(phase)) {
    return null
  }
  const cfg = rule.config ?? {}
  const t = rule.type
  if (t === 'required') {
    const path = String(cfg.path ?? '')
    const v = getPath(content, path)
    if (v === undefined || v === null || v === '') {
      return `${rule.code}: обязательное поле`
    }
  } else if (t === 'regex') {
    const path = String(cfg.path ?? '')
    const pattern = String(cfg.pattern ?? '.*')
    const v = getPath(content, path)
    if (v === undefined || v === null) {
      return `${rule.code}: значение отсутствует`
    }
    try {
      const s = String(v)
      const m = new RegExp(pattern).exec(s)
      if (m == null || m.index !== 0) {
        return `${rule.code}: не соответствует формату`
      }
    } catch {
      return `${rule.code}: неверный regex в правиле`
    }
  } else if (t === 'range') {
    const path = String(cfg.path ?? '')
    const mn = cfg.min as number | undefined
    const mx = cfg.max as number | undefined
    const v = getPath(content, path)
    const n = Number(v)
    if (Number.isNaN(n)) {
      return `${rule.code}: ожидалось число`
    }
    if (mn !== undefined && n < mn) {
      return `${rule.code}: ниже минимума`
    }
    if (mx !== undefined && n > mx) {
      return `${rule.code}: выше максимума`
    }
  }
  return null
}

export type ValidationBuckets = {
  block: string[]
  crit: string[]
  warn: string[]
}

export function validateContentPreview(
  rules: ValidationRuleDto[],
  content: Record<string, unknown>,
  phase: string,
): ValidationBuckets {
  const active = [...rules.filter((r) => r.is_active)].sort(
    (a, b) => a.priority - b.priority,
  )
  const out: ValidationBuckets = { block: [], crit: [], warn: [] }
  for (const rule of active) {
    const msg = evaluateRuleMessage(rule, content, phase)
    if (!msg) continue
    if (rule.severity === 'block') out.block.push(msg)
    else if (rule.severity === 'crit') out.crit.push(msg)
    else if (rule.severity === 'warn') out.warn.push(msg)
  }
  return out
}
