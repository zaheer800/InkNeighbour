import { describe, it, expect } from 'vitest'
import { pincodeLooseMatch } from '../../lib/pincodeMatch'

describe('pincodeLooseMatch', () => {
  it('matches when the candidate text contains the full pincode', () => {
    expect(pincodeLooseMatch('123 Main St, 560001', '560001')).toBe(true)
  })

  it('falls back to a same-postal-circle prefix match', () => {
    expect(pincodeLooseMatch('123 Main St, 560034', '560001')).toBe(true)
  })

  it('rejects text outside the postal circle', () => {
    expect(pincodeLooseMatch('123 Main St, 110001', '560001')).toBe(false)
  })

  it('rejects when there is no candidate text at all', () => {
    expect(pincodeLooseMatch('', '560001')).toBe(false)
    expect(pincodeLooseMatch(null, '560001')).toBe(false)
  })

  it('passes everything through when there is no pincode to filter by', () => {
    expect(pincodeLooseMatch('anything', '')).toBe(true)
    expect(pincodeLooseMatch('anything', null)).toBe(true)
  })

  it('does not apply the prefix fallback for pincodes shorter than the prefix length', () => {
    expect(pincodeLooseMatch('123 Main St, 560034', '999')).toBe(false)
  })
})
