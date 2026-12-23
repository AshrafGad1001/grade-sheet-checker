const ARABIC_INDIC_DIGIT_OFFSET = 0x0660
const EXTENDED_ARABIC_INDIC_DIGIT_OFFSET = 0x06f0

function toWesternDigits(input: string): string {
  let out = ''
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i)
    if (code >= ARABIC_INDIC_DIGIT_OFFSET && code <= ARABIC_INDIC_DIGIT_OFFSET + 9) {
      out += String(code - ARABIC_INDIC_DIGIT_OFFSET)
    } else if (
      code >= EXTENDED_ARABIC_INDIC_DIGIT_OFFSET &&
      code <= EXTENDED_ARABIC_INDIC_DIGIT_OFFSET + 9
    ) {
      out += String(code - EXTENDED_ARABIC_INDIC_DIGIT_OFFSET)
    } else {
      out += input[i]
    }
  }
  return out
}

/**
 * Normalizes a student code stored as a number or string:
 * - Converts to string
 * - Converts Arabic-Indic (and Extended Arabic-Indic) digits to Western digits
 * - Removes all whitespace (leading, trailing, and internal)
 * - Strips trailing decimal zeros (e.g. "420240098.0" -> "420240098")
 */
export function normalizeCode(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) {
    return ''
  }

  const str = typeof raw === 'number' ? String(raw) : String(raw)
  const western = toWesternDigits(str)
  const stripped = western.replace(/\s+/g, '')
  return stripped.replace(/\.0+$/, '')
}
