import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))

let errorHandlers = []
class FakeMap {
  constructor(opts) { this.opts = opts }
  addControl() {}
  on(event, cb) { if (event === 'error') errorHandlers.push(cb) }
  once() {}
}
vi.mock('maplibre-gl', () => ({
  default: {
    Map: vi.fn().mockImplementation(opts => new FakeMap(opts)),
    AttributionControl: vi.fn()
  }
}))

const { createOlaMap } = await import('../../lib/olaMap')

describe('createOlaMap — onError (async style/tile failures)', () => {
  beforeEach(() => { errorHandlers = [] })

  it('reports a real map error (e.g. a 403 from a bad key/referer) via onError', async () => {
    const onError = vi.fn()
    await createOlaMap({ container: {}, onError })

    errorHandlers.forEach(h => h({ error: { message: 'AJAXError: (403)' } }))

    expect(onError).toHaveBeenCalledWith('AJAXError: (403)')
  })

  it('does not report the known-benign missing 3d_model_data layer error', async () => {
    const onError = vi.fn()
    await createOlaMap({ container: {}, onError })

    errorHandlers.forEach(h => h({ error: { message: 'Source layer "3d_model_data" does not exist' } }))

    expect(onError).not.toHaveBeenCalled()
  })

  it('works without an onError callback (caller opted out)', async () => {
    await createOlaMap({ container: {} })
    expect(() => errorHandlers.forEach(h => h({ error: { message: 'boom' } }))).not.toThrow()
  })
})
