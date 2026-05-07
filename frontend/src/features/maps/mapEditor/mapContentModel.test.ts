import { describe, expect, it } from 'vitest'
import { defaultTzFormState, validateTzForm } from '../../../lib/tzSchema'
import { contentToFormState, formStateToApiPayload } from './mapContentModel'

describe('mapContentModel', () => {
  it('roundtrips minimal content (legacy VS shape)', () => {
    const raw = {
      documentType: 'f5_balancing_tz',
      schemaVersion: '1.0',
      meta: { risCode: '1000', fqdn: 'a.example.com', port: 443 },
      environment: { zone: 'dmz' },
      virtualServers: [
        { name: 'vs1', vip: '10.0.0.1', balancerFqdn: 'lb.example.com' },
      ],
      balancingOptions: {},
      pools: { members: [{ name: 'm1', address: '192.168.1.1', port: 80 }] },
      monitors: { items: [{ name: 'mon1', type: 'HTTP', interval: '5' }] },
      routingRules: [],
      trafficModificationRules: [],
    }
    const form = contentToFormState(raw)
    const back = formStateToApiPayload(form)
    expect(back.meta).toMatchObject({
      risCode: '1000',
      fqdn: 'a.example.com',
      port: 443,
    })
    expect(Array.isArray(back.virtualServers)).toBe(true)
    expect((back.virtualServers as unknown[]).length).toBe(1)
    expect(back.environment).toMatchObject({ department: '' })
    expect(back.pools).toBeDefined()
    expect(back.monitors).toBeDefined()
  })

  it('preserves meta fields beyond ris/fqdn/port', () => {
    const raw = {
      meta: {
        risCode: '1',
        fqdn: 'x',
        port: 80,
        wordImportText: 'hello',
      },
    }
    const form = contentToFormState(raw)
    expect(form.metaExtra.wordImportText).toBe('hello')
    const back = formStateToApiPayload(form)
    expect((back.meta as Record<string, unknown>).wordImportText).toBe('hello')
  })

  it('roundtrips full TzFormState via API payload', () => {
    const s = defaultTzFormState()
    s.meta.tzDate = '2025-01-01'
    s.meta.author = 'Иванов И.И.'
    s.meta.contourPurpose = 'Тест'
    s.meta.systemName = 'Система'
    s.meta.risCode = '9999'
    s.meta.fqdn = 'svc.example.com'
    s.meta.port = 443
    s.meta.funding.projectQuotaNumber = 'Q-TEST-1'
    s.environment.owners.primary.email = 'owner@example.com'
    s.virtualServers = [
      {
        dataCenter: 'ЦОД1',
        balancerFqdn: 'svc.example.com',
        vip: '10.0.0.1',
        snatToServers: '192.168.0.0/24',
        balancerPort: 443,
        gslbWire: '',
        poolNumber: 1,
        protocol: 'TCP',
      },
    ]
    s.pools.members = [
      {
        poolNumber: 1,
        serverFqdn: 'srv.example.com',
        serverIp: '192.168.1.10',
        serverPort: 8080,
        monitorNumber: 1,
        dataCenter: 'ЦОД1',
        additionalMonitorNumbers: '',
        serverPriority: '',
        loadBalancingMethod: 'ROUND-ROBIN',
      },
    ]
    s.monitors.items = [
      {
        monitorNumber: 1,
        type: 'HTTPS',
        pollIntervalSeconds: 5,
        markInactiveAfterSeconds: '',
        markActiveAfterSeconds: '',
        request: '/health',
        positiveResponseNote: '200',
        monitorPort: 443,
        okResponse: '200',
        immediateDisableResponse: '',
      },
    ]
    const back = formStateToApiPayload(s)
    const again = contentToFormState(back)
    expect(again.meta.tzDate).toBe(s.meta.tzDate)
    expect(again.virtualServers[0]?.vip).toBe('10.0.0.1')
    const v = validateTzForm(again)
    expect(v.errors.length).toBe(0)
  })
})
