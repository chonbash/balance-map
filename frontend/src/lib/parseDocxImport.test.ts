import { describe, expect, it } from 'vitest'
import { contentToFormState, formStateToApiPayload } from '../features/maps/mapEditor/mapContentModel'
import { tzFormToApiPayload } from './parseDocxImport'

describe('parseDocxImport helpers', () => {
  it('tzFormToApiPayload matches mapContentModel', async () => {
    const { defaultTzFormState } = await import('./tzSchema')
    const f = defaultTzFormState()
    f.meta.risCode = '1'
    expect(tzFormToApiPayload(f)).toEqual(formStateToApiPayload(f))
  })

  it('import payload roundtrips through contentToFormState', async () => {
    const { defaultTzFormState } = await import('./tzSchema')
    const f = defaultTzFormState()
    f.meta.tzDate = '2024-12-01'
    f.meta.author = 'Test'
    f.meta.contourPurpose = 'X'
    f.meta.systemName = 'Y'
    f.meta.risCode = '100'
    f.virtualServers = [
      {
        dataCenter: 'A',
        balancerFqdn: 'b.example.com',
        vip: '10.1.1.1',
        snatToServers: '10.2.2.0/24',
        balancerPort: 443,
        gslbWire: '',
        poolNumber: 1,
        protocol: 'TCP',
      },
    ]
    const payload = tzFormToApiPayload(f)
    const again = contentToFormState(payload)
    expect(again.meta.author).toBe('Test')
    expect(again.virtualServers[0]?.vip).toBe('10.1.1.1')
  })
})
