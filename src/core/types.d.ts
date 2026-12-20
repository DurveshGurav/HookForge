/**
 * TypeScript declarations for the HookForge core engine.
 * Mirrors the report shape in schemas/hook-report.schema.json.
 */

export type Mechanism =
  | 'curiosity-gap'
  | 'contrarian-claim'
  | 'stakes-outcome'
  | 'pattern-interrupt'
  | 'direct-warning'
  | 'throat-clearing';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';
export type Tier = 'strong' | 'mediocre' | 'weak';
export type Severity = 'info' | 'warn' | 'critical';
export type Platform = 'youtube-shorts' | 'instagram-reels';
export type PlatformAlias = Platform | 'shorts' | 'reels';
export type PresetId =
  | 'talking-head'
  | 'faceless-explainer'
  | 'whiteboard-stickman'
  | 'product-demo';
export type PacingStatus = 'rushed' | 'sluggish' | 'good';
export type CaptionPlacementId =
  | 'center'
  | 'lower-third'
  | 'upper-third'
  | 'safe-center'
  | 'bottom';

/** Caption box in normalized 0–1000 coordinates (origin top-left). */
export interface SafeZoneBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SafeZone {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  severity: Severity;
  platform: Platform;
}

export interface SafeZoneViolation {
  zoneId: string;
  label: string;
  platform: Platform;
  /** Overlapped area as a percentage of the caption box area (1 decimal). */
  overlapPercent: number;
  severity: Severity;
  message: string;
}

export interface SafeZoneResult {
  platform: Platform;
  box: SafeZoneBox;
  violations: SafeZoneViolation[];
  /** Integer 0–100. */
  score: number;
  /** True only when there are no violations. */
  safe: boolean;
}

export interface PresetWeights {
  hookStrength: number;
  pacing: number;
  clarity: number;
  payoff: number;
  specificity: number;
  safeZone: number;
}

export interface PresetThresholds {
  rushedWps: number;
  sluggishWps: number;
}

export interface Preset {
  id: PresetId;
  label: string;
  description: string;
  /** Weights sum to 1.0. */
  weights: PresetWeights;
  thresholds: PresetThresholds;
  tips: string[];
}

export interface MechanismResult {
  primary: Mechanism;
  /** 0–1. */
  confidence: number;
  signals: string[];
  /** Strength per mechanism, 0–100. */
  scores: Record<Mechanism, number>;
}

export interface PacingResult {
  wordCount: number;
  durationSeconds: number;
  durationEstimated: boolean;
  wordsPerSecond: number;
  wps0to3: number;
  wps0to5: number;
  words0to3: number;
  words0to5: number;
  status: PacingStatus;
}

/** Each sub-score is an integer 0–100. */
export interface SubScores {
  hookStrength: number;
  pacing: number;
  clarity: number;
  payoff: number;
  specificity: number;
  safeZone: number;
}

export interface Flag {
  code: string;
  severity: Severity;
  message: string;
}

export interface Rewrite {
  mechanism: Mechanism;
  text: string;
  rationale: string;
}

export interface HookReport {
  schemaVersion: '1.0.0';
  /** Integer 0–100. */
  overallScore: number;
  grade: Grade;
  tier: Tier;
  input: {
    text: string;
    preset: PresetId;
    platform: Platform;
    [key: string]: unknown;
  };
  mechanism: MechanismResult;
  pacing: PacingResult;
  subScores: SubScores;
  flags: Flag[];
  recommendations: string[];
  /** Exactly three rewrites with distinct mechanisms. */
  rewrites: [Rewrite, Rewrite, Rewrite];
  safeZone: SafeZoneResult;
  meta: {
    tool: 'hookforge';
    version: string;
    deterministic: true;
    preset: PresetId;
    [key: string]: unknown;
  };
}

export interface HookInput {
  text?: string;
  script?: string;
  durationSeconds?: number;
  captionBox?: SafeZoneBox;
  platform?: PlatformAlias | string;
  preset?: PresetId | string;
}

export interface AnalyzeOptions {
  preset?: PresetId | string;
  durationSeconds?: number;
  captionBox?: SafeZoneBox;
  platform?: PlatformAlias | string;
}

export interface PacingOptions {
  durationSeconds?: number;
  preset?: PresetId | string | Preset;
  thresholds?: PresetThresholds;
}

export declare const SCHEMA_VERSION: '1.0.0';
export declare const VERSION: '1.1.0';
export declare const PRESETS: Record<PresetId, Preset>;
export declare const SAFE_ZONES: Record<Platform, SafeZone[]>;
export declare const CAPTION_PLACEMENTS: Record<CaptionPlacementId, SafeZoneBox>;

export declare function analyzeHook(
  input: string | HookInput,
  options?: AnalyzeOptions,
): HookReport;
export declare function classifyHook(text: string): MechanismResult;
export declare function analyzePacing(
  text: string,
  options?: PacingOptions | number,
): PacingResult;
/** Throws an Error listing valid ids for an unknown preset. */
export declare function getPreset(id: PresetId | string): Preset;
/** Throws a TypeError for an invalid box; accepts "shorts"/"reels" aliases. */
export declare function checkSafeZone(
  box: SafeZoneBox,
  platform?: PlatformAlias | string,
): SafeZoneResult;
