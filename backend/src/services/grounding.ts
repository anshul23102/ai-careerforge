import type { EvidenceSource } from '@ai-careerforge/shared'

export type SourceTexts = Partial<Record<EvidenceSource, string>>

const MIN_QUOTE_LENGTH = 8

// Models quote with small differences in case, spacing and punctuation. Those
// are forgiven; different words are not. + and # are kept so that "C++" and
// "C#" do not both collapse to "c".
function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim()
}

// Checks that a quote the model attributes to the candidate really exists, and
// says where. Returns null for anything that cannot be found, so an invented
// quote is never shown to the user as proof.
export function verifyQuote(
  quote: string | null | undefined,
  claimedSource: string | null | undefined,
  sources: SourceTexts
): { quote: string; source: EvidenceSource } | null {
  if (!quote) return null
  // A quote shortened with an ellipsis must have every piece present.
  const pieces = quote.split(/\.{3}|\u2026/).map(normalize).filter(Boolean)
  if (pieces.join(' ').length < MIN_QUOTE_LENGTH) return null

  const names = (Object.keys(sources) as EvidenceSource[])
    .sort((a, b) => Number(b === claimedSource) - Number(a === claimedSource))
  for (const source of names) {
    const haystack = ` ${normalize(sources[source] ?? '')} `
    if (pieces.every((piece) => haystack.includes(` ${piece} `))) return { quote: quote.trim(), source }
  }
  return null
}
