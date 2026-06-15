import type { ScanResult } from '../types';

const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-sonnet-4-6';

const VOICE_PROMPT = `The user just described what they ate by voice. Identify each distinct food item they mentioned.

Return a JSON array with this exact shape (no markdown, no explanation):
[
  {
    "name": "short food name (2–4 words)",
    "calories": <number>,
    "protein": <number in grams>,
    "carbs": <number in grams>,
    "fat": <number in grams>,
    "servingDescription": "e.g. 300g, 1 scoop, 2 tbsp",
    "confidence": "high" | "medium" | "low"
  }
]

Rules:
- Split each distinct food into a separate object
- Use the quantity/weight the user specified
- All numeric values must be plain integers
- Keep names short: 2–4 words
- Return [] if you cannot identify any food`;

export async function analyzeVoice(
  transcript: string,
  _unused: string,
  apiKey: string,
): Promise<ScanResult[]> {
  if (!apiKey) throw new Error('No API key set. Please add your Claude API key in Settings.');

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
      max_tokens: 1024,
      messages: [{
        role: 'user',
        content: `The user said: "${transcript}"\n\n${VOICE_PROMPT}`,
      }],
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

  const text = data.content.find((c) => c.type === 'text')?.text ?? '[]';
  const clean = text.replace(/```json?\n?/gi, '').replace(/```/g, '').trim();
  const parsed = JSON.parse(clean) as Partial<ScanResult>[];

  return parsed.map((item) => ({
    name:               item.name               ?? 'Unknown Food',
    calories:           Math.max(0, Math.round(Number(item.calories)  || 0)),
    protein:            Math.max(0, Math.round(Number(item.protein)   || 0)),
    carbs:              Math.max(0, Math.round(Number(item.carbs)     || 0)),
    fat:                Math.max(0, Math.round(Number(item.fat)       || 0)),
    servingDescription: item.servingDescription ?? '1 serving',
    confidence:         item.confidence         ?? 'medium',
  }));
}
