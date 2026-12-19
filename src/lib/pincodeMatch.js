const PINCODE_PREFIX_LEN = 4

/**
 * Loosest fallback tier: same postal circle (shared first few digits), used only
 * when geocoding failed and the candidate text doesn't contain the full pincode.
 */
export function pincodeLooseMatch(candidateText, pincode) {
  if (!pincode) return true
  if (!candidateText) return false
  if (candidateText.includes(pincode)) return true
  return pincode.length >= PINCODE_PREFIX_LEN && candidateText.includes(pincode.slice(0, PINCODE_PREFIX_LEN))
}
