/**
 * Extracts and parses JSON payloads returned by Gemini models, safely stripping
 * optional Markdown code fences (```json ... ```) or extraneous wrapper prose.
 */
export function extractJsonFromGeminiText(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    return JSON.parse('[]');
  }

  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBracket = candidate.indexOf('[');
    const firstBrace = candidate.indexOf('{');
    const starts = [firstBracket, firstBrace].filter((idx) => idx !== -1);
    if (starts.length > 0) {
      const startIdx = Math.min(...starts);
      const openChar = candidate[startIdx];
      const closeChar = openChar === '[' ? ']' : '}';
      const endIdx = candidate.lastIndexOf(closeChar);
      if (endIdx > startIdx) {
        return JSON.parse(candidate.slice(startIdx, endIdx + 1));
      }
    }
    return JSON.parse(candidate);
  }
}
