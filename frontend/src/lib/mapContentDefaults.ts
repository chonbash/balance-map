/** Минимальная структура content (см. `backend/app/services/map_content.py`). */

export function defaultMapContent(): Record<string, unknown> {
  return {
    documentType: 'f5_balancing_tz',
    schemaVersion: '1.0',
    meta: { risCode: '', fqdn: '', port: null },
    environment: {},
    virtualServers: [],
    balancingOptions: {},
    pools: { members: [] },
    monitors: { items: [] },
    routingRules: [],
    trafficModificationRules: [],
  }
}
