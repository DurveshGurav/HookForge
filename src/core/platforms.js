/**
 * Platform specs for pre-upload checks (Shorts / Reels).
 *
 * These limits and recommendations are approximations gathered from the
 * platforms' public creator guidance. Both platforms change limits,
 * preview truncation, and recommendation ranges without much notice, and
 * some limits vary by account/region — treat every number here as a
 * planning guide and verify in the app before uploading.
 */

export const PLATFORM_NOTE =
  'Platform limits and specs are approximations — YouTube and Instagram ' +
  'change them over time and they can vary by account or region. ' +
  'Verify the current limits in the app before uploading.';

export const PLATFORMS = {
  'youtube-shorts': {
    id: 'youtube-shorts',
    label: 'YouTube Shorts',
    titleMaxChars: 100,
    descriptionMaxChars: 5000,
    captionMaxChars: 5000,
    hashtagMax: 15,
    hashtagRecommended: { min: 3, max: 5 },
    tagsMaxChars: 500,
    aspectRatio: '9:16',
    recommendedWidth: 1080,
    recommendedHeight: 1920,
    fpsRecommended: { min: 24, max: 60 },
    durationGuidance: { idealMinSeconds: 15, idealMaxSeconds: 60, maxSeconds: 180 },
    mobileTitlePreviewChars: 40,
    linksClickable: true,
  },
  'instagram-reels': {
    id: 'instagram-reels',
    label: 'Instagram Reels',
    // Reels have no separate title field; the first caption line does that job.
    titleMaxChars: null,
    descriptionMaxChars: 2200,
    captionMaxChars: 2200,
    hashtagMax: 30,
    hashtagRecommended: { min: 5, max: 15 },
    // Reels have no keyword-tags field like YouTube's.
    tagsMaxChars: null,
    aspectRatio: '9:16',
    recommendedWidth: 1080,
    recommendedHeight: 1920,
    fpsRecommended: { min: 24, max: 60 },
    durationGuidance: { idealMinSeconds: 15, idealMaxSeconds: 60, maxSeconds: 180 },
    mobileTitlePreviewChars: 40,
    linksClickable: false,
  },
};

const PLATFORM_ALIASES = {
  'youtube-shorts': 'youtube-shorts',
  youtube_shorts: 'youtube-shorts',
  youtubeshorts: 'youtube-shorts',
  'yt-shorts': 'youtube-shorts',
  shorts: 'youtube-shorts',
  youtube: 'youtube-shorts',
  yt: 'youtube-shorts',
  'instagram-reels': 'instagram-reels',
  instagram_reels: 'instagram-reels',
  instagramreels: 'instagram-reels',
  'ig-reels': 'instagram-reels',
  reels: 'instagram-reels',
  instagram: 'instagram-reels',
  insta: 'instagram-reels',
  ig: 'instagram-reels',
};

/**
 * Canonicalize a platform id/alias.
 *
 * @param {*} id e.g. 'youtube', 'yt', 'shorts', 'instagram', 'insta', 'reels'
 * @returns {string|null} 'youtube-shorts' | 'instagram-reels' | null if unknown
 */
export function normalizePlatformId(id) {
  if (typeof id !== 'string') return null;
  const key = id.trim().toLowerCase();
  return Object.hasOwn(PLATFORM_ALIASES, key) ? PLATFORM_ALIASES[key] : null;
}

/**
 * Look up a platform spec by id or alias.
 *
 * @param {string} id canonical id or alias (youtube/yt/shorts,
 *   instagram/insta/reels)
 * @returns {object} the entry from PLATFORMS
 * @throws {Error} on an unknown platform
 */
export function getPlatform(id) {
  const canonical = normalizePlatformId(id);
  if (!canonical) {
    throw new Error(
      `Unknown platform: ${JSON.stringify(id)}. Valid platforms: ` +
        'youtube-shorts (aliases: youtube, yt, shorts), ' +
        'instagram-reels (aliases: instagram, insta, reels)',
    );
  }
  return PLATFORMS[canonical];
}
