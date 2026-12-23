const ARABIC_INDIC_DIGIT_OFFSET = 0x0660
const EXTENDED_ARABIC_INDIC_DIGIT_OFFSET = 0x06f0

function convertDigitsToWestern(input: string): string {
  let result = ''
  for (let index = 0; index < input.length; index++) {
    const charCode = input.charCodeAt(index)
    if (charCode >= ARABIC_INDIC_DIGIT_OFFSET && charCode <= ARABIC_INDIC_DIGIT_OFFSET + 9) {
      result += String(charCode - ARABIC_INDIC_DIGIT_OFFSET)
    } else if (
      charCode >= EXTENDED_ARABIC_INDIC_DIGIT_OFFSET &&
      charCode <= EXTENDED_ARABIC_INDIC_DIGIT_OFFSET + 9
    ) {
      result += String(charCode - EXTENDED_ARABIC_INDIC_DIGIT_OFFSET)
    } else {
      result += input[index]
    }
  }
  return result
}

export function normalizeCode(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) {
    return ''
  }

  const withWesternDigits = convertDigitsToWestern(String(raw))
  const withoutWhitespace = withWesternDigits.replace(/\s+/g, '')
  return withoutWhitespace.replace(/\.0+$/, '')
}
