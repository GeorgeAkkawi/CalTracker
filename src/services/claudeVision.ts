import type { ScanResult } from '../types';

const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-sonnet-4-6';

const FOOD_PROMPT = `You are a nutrition expert analyzing a food photo. Identify ALL visible food items and estimate their nutritional content.

Return ONLY valid JSON with this exact shape (no markdown, no explanation):
{
  "name": "descriptive food name",
  "calories": <number>,
  "protein": <number in grams>,
  "carbs": <number in grams>,
  "fat": <number in grams>,
  "servingDescription": "e.g. 1 medium bowl, 2 slices",
  "confidence": "high" | "medium" | "low"
}

Rules:
- calories/protein/carbs/fat must be plain integers (no units in the value)
- Be specific but concise: 2–4 words (e.g. "Grilled Chicken Rice" not "Grilled Chicken Breast with White Rice and Vegetables")
- If you cannot identify food, still return JSON with your best estimate and confidence "low"`;

/**
 * Analyse a food image using Claude vision.
 * @param base64   Raw base64 image string (no data-URL prefix)
 * @param mimeType e.g. "image/jpeg"
 * @param apiKey   Anthropic API key
 */
export async function analyzeFood(
  base64: string,
  mimeType: string,
  apiKey: string,
): Promise<ScanResult> {
  if (!apiKey) throw new Error('No API key set. Please add your Claude API key in Settings.');

  const safeMediaType =
    mimeType === 'image/png'  ? 'image/png'  :
    mimeType === 'image/webp' ? 'image/webp' :
    mimeType === 'image/gif'  ? 'image/gif'  :
    'image/jpeg';

  const response = await fetch(CLAUDE_API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 512,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: safeMediaType, data: base64 },
            },
            { type: 'text', text: FOOD_PROMPT },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const msg = (err as { error?: { message?: string } }).error?.message ?? response.statusText;
    throw new Error(`Claude API error: ${msg}`);
  }

  const data = await response.json() as {
    content: Array<{ type: string; text?: string }>;
  };

  const text = data.content.find((c) => c.type === 'text')?.text ?? '';
  const clean = text.replace(/```json?\n?/gi, '').replace(/```/g, '').trim();
  const parsed = JSON.parse(clean) as ScanResult;

  return {
    name:               parsed.name               ?? 'Unknown Food',
    calories:           Math.max(0, Math.round(Number(parsed.calories)  || 0)),
    protein:            Math.max(0, Math.round(Number(parsed.protein)   || 0)),
    carbs:              Math.max(0, Math.round(Number(parsed.carbs)     || 0)),
    fat:                Math.max(0, Math.round(Number(parsed.fat)       || 0)),
    servingDescription: parsed.servingDescription ?? '1 serving',
    confidence:         parsed.confidence         ?? 'medium',
  };
}
