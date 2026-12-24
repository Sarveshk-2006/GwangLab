import mongoose from 'mongoose';
import { SkinMetrics } from '../models/SkinMetrics';
import { SkinProfile } from '../models/SkinProfile';
import { SkinRoutine } from '../models/SkinRoutine';
import { SkinScan } from '../models/SkinScan';
import { User } from '../models/User';
import { ZoneAnalysis } from '../models/ZoneAnalysis';
import { AppError } from '../utils/validation';
import {
  ActiveGroup,
  extractActiveGroups,
  PlanManagementInput,
  ResolvedPlanManagement,
  resolvePlanManagement,
} from './profileRules';

export interface ZoneSummaryContext {
  zone: string;
  luminosity: number;
  hydrationSebumBalance: number;
  poreTexture: number;
  toneEvenness: number;
  barrierRedness: number;
  levels?: {
    oiliness?: string;
    redness?: string;
    texture?: string;
    dehydration?: string;
  };
}

export interface UserSkincareContext {
  profile?: {
    ageRange?: string;
    skinType?: string;
    concerns: string[];
    sensitivities: string[];
    goals: string[];
    budget?: string;
    routineComplexity?: string;
    currentRoutine?: string;
    planManagement?: ResolvedPlanManagement;
    detectedCurrentActives?: ActiveGroup[];
  } | null;
  latestScan?: {
    scanDate: string;
    algorithmVersion?: string;
    overallScore: number;
    strongestMetric: string;
    weakestMetric: string;
    confidence?: {
      score: number;
      level: 'high' | 'medium' | 'low';
      reasons: string[];
    };
    metrics?: {
      luminosity: number;
      hydrationSebumBalance: number;
      poreTexture: number;
      toneEvenness: number;
      barrierRedness: number;
    };
    tZone?: ZoneSummaryContext;
    uZone?: ZoneSummaryContext;
    underEye?: ZoneSummaryContext;
    zoneLevels?: Record<
      string,
      {
        oiliness?: string;
        redness?: string;
        texture?: string;
        dehydration?: string;
      }
    >;
    observations?: string[];
  } | null;
  routines?: Array<{
    period: 'AM' | 'PM';
    name: string;
    steps: Array<{
      order: number;
      category: string;
      title: string;
      keyIngredients: string[];
    }>;
  }>;
  favoriteIngredients?: string[];
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const DELIMITER_BREAK_RE = /(<\/?(?:user_data|system|assistant|instructions?)[^>]*>|<\|[^|]*\|>|```|-{3,})/gi;

/**
 * Sanitize user-supplied free-text before embedding inside delimited LLM prompts.
 * Neutralizes control characters and prompt-boundary delimiters, collapses whitespace, and caps length.
 */
export function sanitizeUserText(input: unknown, maxLength = 300): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(CONTROL_CHARS_RE, ' ')
    .replace(DELIMITER_BREAK_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function sanitizeStringList(items: unknown, maxItems = 12, maxItemLen = 60): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => sanitizeUserText(item, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function shapeZoneSummary(raw: Record<string, unknown> | undefined): ZoneSummaryContext | undefined {
  if (!raw || typeof raw.zone !== 'string') return undefined;
  const levelsRaw = raw.levels as Record<string, unknown> | undefined;
  return {
    zone: raw.zone,
    luminosity: Number(raw.luminosity ?? 0),
    hydrationSebumBalance: Number(raw.hydrationSebumBalance ?? 0),
    poreTexture: Number(raw.poreTexture ?? 0),
    toneEvenness: Number(raw.toneEvenness ?? 0),
    barrierRedness: Number(raw.barrierRedness ?? 0),
    ...(levelsRaw
      ? {
          levels: {
            oiliness: typeof levelsRaw.oiliness === 'string' ? levelsRaw.oiliness : undefined,
            redness: typeof levelsRaw.redness === 'string' ? levelsRaw.redness : undefined,
            texture: typeof levelsRaw.texture === 'string' ? levelsRaw.texture : undefined,
            dehydration:
              typeof levelsRaw.dehydration === 'string' ? levelsRaw.dehydration : undefined,
          },
        }
      : {}),
  };
}

export interface ShapeContextInput {
  profile?: Record<string, unknown> | null;
  scan?: Record<string, unknown> | null;
  metrics?: Record<string, unknown> | null;
  zoneAnalysis?: { zones?: Array<Record<string, unknown>> } | null;
  routines?: Array<Record<string, unknown>>;
  favoriteIngredientNames?: string[];
}

/**
 * Pure allowlist mapper — strictly excludes photoDataUrl, thumbnailDataUrl, heatmapGrid,
 * heatmapFaceMask, faceOvalPolygon, passwordHash, tokenVersion, and email.
 */
export function shapeUserSkincareContext(input: ShapeContextInput): UserSkincareContext {
  const { profile, scan, metrics, zoneAnalysis, routines, favoriteIngredientNames } = input;

  const zonesList = Array.isArray(zoneAnalysis?.zones) ? zoneAnalysis.zones : [];
  const findZone = (name: string) => zonesList.find((z) => z.zone === name);
  const zoneLevels: NonNullable<UserSkincareContext['latestScan']>['zoneLevels'] = {};
  for (const z of zonesList) {
    if (typeof z.zone === 'string' && z.levels && typeof z.levels === 'object') {
      const lv = z.levels as Record<string, unknown>;
      zoneLevels[z.zone] = {
        oiliness: typeof lv.oiliness === 'string' ? lv.oiliness : undefined,
        redness: typeof lv.redness === 'string' ? lv.redness : undefined,
        texture: typeof lv.texture === 'string' ? lv.texture : undefined,
        dehydration: typeof lv.dehydration === 'string' ? lv.dehydration : undefined,
      };
    }
  }

  const confRaw = scan?.confidence as Record<string, unknown> | undefined;
  const createdAt = scan?.createdAt;
  const scanDate =
    createdAt instanceof Date
      ? createdAt.toISOString().slice(0, 10)
      : typeof createdAt === 'string'
      ? createdAt.slice(0, 10)
      : '';

  const profileSkinType = sanitizeUserText(profile?.skinType, 40) || undefined;
  const profileComplexity = sanitizeUserText(profile?.routineComplexity, 60) || undefined;
  const profileCurrentRoutine = sanitizeUserText(profile?.currentRoutine, 240) || undefined;
  const rawPlanMgmt = (profile?.planManagement as PlanManagementInput | undefined) || undefined;

  return {
    profile: profile
      ? {
          ageRange: sanitizeUserText(profile.ageRange, 40) || undefined,
          skinType: profileSkinType,
          concerns: sanitizeStringList(profile.concerns),
          sensitivities: sanitizeStringList(profile.sensitivities),
          goals: sanitizeStringList(profile.goals),
          budget: sanitizeUserText(profile.budget, 60) || undefined,
          routineComplexity: profileComplexity,
          currentRoutine: profileCurrentRoutine,
          planManagement: resolvePlanManagement({
            planManagement: rawPlanMgmt,
            routineComplexity: profileComplexity,
            skinType: profileSkinType,
          }),
          detectedCurrentActives: extractActiveGroups(profileCurrentRoutine),
        }
      : null,
    latestScan: scan
      ? {
          scanDate,
          algorithmVersion:
            typeof scan.algorithmVersion === 'string' ? scan.algorithmVersion : undefined,
          overallScore: Number(scan.overallScore ?? 0),
          strongestMetric: sanitizeUserText(scan.strongestMetric, 60),
          weakestMetric: sanitizeUserText(scan.weakestMetric, 60),
          ...(confRaw && typeof confRaw.score === 'number' && typeof confRaw.level === 'string'
            ? {
                confidence: {
                  score: confRaw.score,
                  level: confRaw.level as 'high' | 'medium' | 'low',
                  reasons: sanitizeStringList(confRaw.reasons, 5, 160),
                },
              }
            : {}),
          metrics: metrics
            ? {
                luminosity: Number(metrics.luminosity ?? 0),
                hydrationSebumBalance: Number(metrics.hydrationSebumBalance ?? 0),
                poreTexture: Number(metrics.poreTexture ?? 0),
                toneEvenness: Number(metrics.toneEvenness ?? 0),
                barrierRedness: Number(metrics.barrierRedness ?? 0),
              }
            : undefined,
          tZone: shapeZoneSummary(findZone('tZone')),
          uZone: shapeZoneSummary(findZone('uZone')),
          underEye: shapeZoneSummary(findZone('underEye')),
          ...(Object.keys(zoneLevels).length > 0 ? { zoneLevels } : {}),
          observations: sanitizeStringList(scan.observations, 5, 200),
        }
      : null,
    routines: (routines || []).slice(0, 4).map((r) => ({
      period: r.period === 'PM' ? 'PM' : 'AM',
      name: sanitizeUserText(r.name, 80),
      steps: (Array.isArray(r.steps) ? r.steps : []).slice(0, 8).map((s) => {
        const step = s as Record<string, unknown>;
        return {
          order: Number(step.order ?? 1),
          category: sanitizeUserText(step.category, 40),
          title: sanitizeUserText(step.title, 80),
          keyIngredients: sanitizeStringList(step.keyIngredients, 6, 40),
        };
      }),
    })),
    ...(favoriteIngredientNames && favoriteIngredientNames.length > 0
      ? { favoriteIngredients: sanitizeStringList(favoriteIngredientNames, 12, 60) }
      : {}),
  };
}

export async function buildUserSkincareContext(
  userId: string,
  options?: { scanId?: string }
): Promise<UserSkincareContext> {
  if (options?.scanId && !mongoose.isValidObjectId(options.scanId)) {
    throw new AppError('Invalid scanId', 400, 'INVALID_OBJECT_ID');
  }

  const scanQuery = options?.scanId
    ? SkinScan.findOne({ _id: options.scanId, userId })
        .select(
          'algorithmVersion overallScore strongestMetric weakestMetric confidence observations createdAt'
        )
        .lean()
    : SkinScan.findOne({ userId })
        .sort({ createdAt: -1 })
        .select(
          'algorithmVersion overallScore strongestMetric weakestMetric confidence observations createdAt'
        )
        .lean();

  const [profile, targetScan, routines, userFavs] = await Promise.all([
    SkinProfile.findOne({ userId })
      .select(
        'ageRange skinType concerns sensitivities goals budget routineComplexity currentRoutine planManagement'
      )
      .lean(),
    scanQuery,
    SkinRoutine.find({ userId, isActive: true })
      .select('period name steps.order steps.category steps.title steps.keyIngredients')
      .lean(),
    User.findById(userId)
      .select('favoriteIngredients')
      .populate('favoriteIngredients', 'name')
      .lean(),
  ]);

  let metrics = null;
  let zoneAnalysis = null;
  if (targetScan) {
    [metrics, zoneAnalysis] = await Promise.all([
      SkinMetrics.findOne({ scanId: targetScan._id, userId })
        .select('luminosity hydrationSebumBalance poreTexture toneEvenness barrierRedness')
        .lean(),
      ZoneAnalysis.findOne({ scanId: targetScan._id, userId })
        .select('zones.zone zones.luminosity zones.hydrationSebumBalance zones.poreTexture zones.toneEvenness zones.barrierRedness zones.levels')
        .lean(),
    ]);
  }

  const favDocs = (userFavs?.favoriteIngredients || []) as unknown as Array<{ name?: string }>;
  const favoriteIngredientNames = favDocs
    .map((doc) => (doc && typeof doc.name === 'string' ? doc.name : ''))
    .filter(Boolean);

  return shapeUserSkincareContext({
    profile: profile as unknown as Record<string, unknown> | null,
    scan: targetScan as unknown as Record<string, unknown> | null,
    metrics: metrics as unknown as Record<string, unknown> | null,
    zoneAnalysis: zoneAnalysis as unknown as { zones?: Array<Record<string, unknown>> } | null,
    routines: routines as unknown as Array<Record<string, unknown>>,
    favoriteIngredientNames,
  });
}
