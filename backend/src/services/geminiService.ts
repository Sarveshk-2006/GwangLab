import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { getEnv } from '../config/env';

let aiClient: GoogleGenAI | null = null;
const GEMINI_MODEL = 'gemini-2.5-flash';

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: getEnv().geminiApiKey });
  }
  return aiClient;
}

export const routineStepSchema = z.object({
  order: z.number().int().min(1).max(10),
  category: z.string().min(1).max(60),
  title: z.string().min(1).max(120),
  productSuggestion: z.string().max(150).optional(),
  keyIngredients: z.array(z.string().min(1)).min(1).max(6),
  instructions: z.string().min(5).max(400),
  explanation: z.string().min(5).max(400),
});

export const generatedRoutinesSchema = z.object({
  am: z.object({
    name: z.string().min(1).max(120),
    rationale: z.string().min(10).max(600),
    steps: z.array(routineStepSchema).min(3).max(7),
  }),
  pm: z.object({
    name: z.string().min(1).max(120),
    rationale: z.string().min(10).max(600),
    steps: z.array(routineStepSchema).min(3).max(7),
  }),
});

export type GeneratedRoutinesOutput = z.infer<typeof generatedRoutinesSchema>;

export interface UserSkincareContext {
  profile?: {
    skinType?: string;
    concerns?: string[];
    sensitivities?: string[];
    goals?: string[];
    budget?: string;
    routineComplexity?: string;
    currentRoutine?: string;
  } | null;
  latestScan?: {
    overallScore: number;
    strongestMetric: string;
    weakestMetric: string;
    metrics?: {
      luminosity: number;
      hydrationSebumBalance: number;
      poreTexture: number;
      toneEvenness: number;
      barrierRedness: number;
    };
    createdAt: Date;
  } | null;
  routines?: Array<{
    period: 'AM' | 'PM';
    name: string;
    steps: Array<{ order: number; category: string; title: string; keyIngredients: string[] }>;
  }>;
}

const SAFETY_SYSTEM_PROMPT = `You are GwangLab's AI Korean Skincare Companion.
Rules you MUST follow:
1. You provide cosmetic K-beauty skincare education and gentle routine guidance only.
2. NEVER diagnose medical conditions, prescribe medications, or claim clinical measurements.
3. If a user describes concerning symptoms (e.g. severe pain, bleeding, oozing, spreading rash, cystic nodules, sudden allergic swelling, or persistent lesions), clearly advise consulting a qualified dermatologist or healthcare professional.
4. Always respect the user's listed sensitivities and never recommend ingredients they are sensitive to.
5. Keep tone warm, calm, clear, and free of hype or fabricated claims.`;

function formatContextBlock(ctx: UserSkincareContext): string {
  const parts: string[] = [];
  if (ctx.profile) {
    parts.push(
      `Skin Profile: type=${ctx.profile.skinType || 'unspecified'}, concerns=${
        ctx.profile.concerns?.join(', ') || 'none'
      }, sensitivities=${ctx.profile.sensitivities?.join(', ') || 'none'}, goals=${
        ctx.profile.goals?.join(', ') || 'none'
      }, complexity=${ctx.profile.routineComplexity || 'balanced'}, budget=${
        ctx.profile.budget || 'flexible'
      }`
    );
  }
  if (ctx.latestScan) {
    const m = ctx.latestScan.metrics;
    parts.push(
      `Latest Scan (${new Date(ctx.latestScan.createdAt).toISOString().slice(0, 10)}): overall=${
        ctx.latestScan.overallScore
      }/100, strongest=${ctx.latestScan.strongestMetric}, weakest=${ctx.latestScan.weakestMetric}${
        m
          ? `, metrics={luminosity:${m.luminosity}, hydrationSebumBalance:${m.hydrationSebumBalance}, poreTexture:${m.poreTexture}, toneEvenness:${m.toneEvenness}, barrierRedness:${m.barrierRedness}}`
          : ''
      }`
    );
  }
  if (ctx.routines && ctx.routines.length > 0) {
    parts.push(
      `Active Routines: ${ctx.routines
        .map(
          (r) =>
            `${r.period} (${r.name}): ${r.steps
              .map((s) => `${s.order}. ${s.title} [${s.keyIngredients.join(', ')}]`)
              .join('; ')}`
        )
        .join(' | ')}`
    );
  }
  return parts.length > 0 ? parts.join('\n') : 'No profile or scan data yet.';
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }
  throw lastErr;
}

export async function generateSkincareChatReply(
  userMessage: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  ctx: UserSkincareContext
): Promise<string> {
  const contextText = formatContextBlock(ctx);
  const recentHistory = history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`)
    .join('\n');

  const prompt = `${SAFETY_SYSTEM_PROMPT}

User Context:
${contextText}

Recent Conversation:
${recentHistory || '(New conversation)'}

User Question:
${userMessage}

Respond concisely in helpful, structured markdown.`;

  const response = await withRetry(() =>
    getAiClient().models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
    })
  );

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Empty response from Gemini');
  }
  return text;
}

export function findSensitivityConflict(
  routines: GeneratedRoutinesOutput,
  sensitivities: string[]
): string | null {
  const normalized = sensitivities
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 1 && s !== 'none');

  if (normalized.length === 0) return null;

  for (const period of ['am', 'pm'] as const) {
    for (const step of routines[period].steps) {
      const haystack = [
        step.title,
        step.productSuggestion || '',
        step.instructions,
        ...step.keyIngredients,
      ]
        .join(' ')
        .toLowerCase();

      for (const sens of normalized) {
        if (haystack.includes(sens)) {
          return `${period.toUpperCase()} step "${step.title}" mentions "${sens}"`;
        }
      }
    }
  }
  return null;
}

export async function generateStructuredRoutines(
  ctx: UserSkincareContext
): Promise<GeneratedRoutinesOutput> {
  const sensitivities = ctx.profile?.sensitivities || [];
  const complexity = ctx.profile?.routineComplexity || 'balanced';
  const stepGuidance =
    complexity.toLowerCase().includes('minimal') || complexity.toLowerCase().includes('simple')
      ? 'Use 3 to 4 gentle steps per routine (do not force 6 steps).'
      : complexity.toLowerCase().includes('detailed') || complexity.toLowerCase().includes('full')
      ? 'Use 5 to 6 well-paced steps per routine.'
      : 'Use 4 to 5 practical steps per routine (do not force 6 steps).';

  const prompt = `${SAFETY_SYSTEM_PROMPT}

Generate personalized Morning (AM - Protect) and Evening (PM - Repair) Korean skincare routines as valid JSON matching this exact shape:
{
  "am": {
    "name": "Morning Protect Routine",
    "rationale": "1-2 sentences explaining why these steps fit the user's skin",
    "steps": [
      {
        "order": 1,
        "category": "Cleanser | Toner | Essence | Serum | Moisturizer | Sunscreen",
        "title": "Step name",
        "productSuggestion": "Optional generic K-beauty product type",
        "keyIngredients": ["Ingredient 1", "Ingredient 2"],
        "instructions": "How to apply",
        "explanation": "Why this step helps"
      }
    ]
  },
  "pm": {
    "name": "Evening Repair Routine",
    "rationale": "...",
    "steps": [ ... ]
  }
}

Constraints:
- ${stepGuidance}
- AM routine MUST end with Sunscreen.
- NEVER include any of these user sensitivities anywhere in title, ingredients, or instructions: ${
    sensitivities.length > 0 ? sensitivities.join(', ') : 'None'
  }.
- Respond with raw JSON only, no markdown fences.

User Context:
${formatContextBlock(ctx)}`;

  const response = await withRetry(() =>
    getAiClient().models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    })
  );

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty routine response');
  }

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  const validated = generatedRoutinesSchema.parse(parsed);

  const conflict = findSensitivityConflict(validated, sensitivities);
  if (conflict) {
    throw new Error(`Generated routine conflicted with user sensitivity (${conflict})`);
  }

  return validated;
}

export async function generateIngredientExplanation(
  ingredientName: string,
  ctx: UserSkincareContext
): Promise<string> {
  const prompt = `${SAFETY_SYSTEM_PROMPT}

Explain how the K-beauty ingredient "${ingredientName}" fits (or should be used cautiously with) this user's skin profile and latest scan.
User Context:
${formatContextBlock(ctx)}

Keep it under 160 words, clear, practical, and non-medical.`;

  const response = await withRetry(() =>
    getAiClient().models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
    })
  );

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Empty response from Gemini');
  }
  return text;
}
