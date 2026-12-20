/**
 * HookForge core engine — public API.
 *
 * Deterministic, offline, zero-dependency pre-upload toolkit for YouTube
 * Shorts / Instagram Reels: hook mechanism, pacing, clarity, payoff,
 * specificity, caption safe zones — plus the upload side: platform specs,
 * Title Lab, caption/description checks, hashtag engine, full Upload Pack
 * generation, subtitles, upload-readiness checklist, and posting planner.
 * Upload *preparation* only: HookForge never uploads or asks for platform
 * credentials.
 */

export { analyzeHook, SCHEMA_VERSION, VERSION } from './analyze.js';
export { classifyHook, MECHANISMS, detectFillerOpener } from './classify.js';
export { analyzePacing, tokenizeWords } from './pacing.js';
export { PRESETS, getPreset } from './presets.js';
export { CAPTION_PLACEMENTS, SAFE_ZONES, checkSafeZone, canonicalPlatform } from './safezone.js';

// Upload toolkit (v1.1)
export { PLATFORMS, PLATFORM_NOTE, getPlatform, normalizePlatformId } from './platforms.js';
export { scoreTitle, generateTitleVariants } from './title.js';
export { checkCaption, buildCaption, buildDescription } from './caption.js';
export { NICHE_BANKS, extractKeywords, generateHashtags, checkHashtags } from './hashtags.js';
export {
  slugify,
  seoFilename,
  generateUploadPack,
  convertPack,
  formatPackMarkdown,
  formatPackText,
} from './pack.js';
export {
  generateCues,
  formatTimestamp,
  generateSubtitles,
  toSrt,
  toVtt,
  parseSubtitles,
  checkSubtitles,
} from './subtitles.js';
export { uploadReadiness } from './checklist.js';
export { postingPlan, formatPlanMarkdown } from './planner.js';

// Readymade Library (v1.4)
export {
  LIBRARY, LIBRARY_TYPES, listLibrary, searchLibrary,
  fillTemplate, libraryStats, randomItem, normalizeLibraryType,
} from './library.js';
