/**
 * Safe-zone checks for vertical short-form platforms.
 *
 * Coordinates are normalized to a 0–1000 × 0–1000 grid (origin top-left),
 * independent of the actual pixel size of the video. A caption box is
 * `{ x, y, width, height }` in the same normalized space.
 *
 * The zone rectangles below are realistic approximations of where each
 * platform draws its own UI (status/title bars, the right-hand engagement
 * button stack, and the bottom caption/title/music area). Platform UIs
 * change over time and vary by device, so treat these as conservative
 * guides rather than pixel-exact overlays: if a caption clears these
 * zones, it should clear the real UI.
 */

const PLATFORM_ALIASES = {
  'youtube-shorts': 'youtube-shorts',
  youtube_shorts: 'youtube-shorts',
  'yt-shorts': 'youtube-shorts',
  shorts: 'youtube-shorts',
  youtube: 'youtube-shorts',
  'instagram-reels': 'instagram-reels',
  instagram_reels: 'instagram-reels',
  'ig-reels': 'instagram-reels',
  reels: 'instagram-reels',
  instagram: 'instagram-reels',
};

/**
 * Canonicalize a platform name, accepting common aliases
 * ("shorts" → "youtube-shorts", "reels" → "instagram-reels").
 *
 * @param {string} platform
 * @returns {string} canonical platform id
 * @throws {Error} on an unknown platform
 */
export function canonicalPlatform(platform) {
  if (typeof platform === 'string') {
    const key = platform.trim().toLowerCase();
    if (Object.hasOwn(PLATFORM_ALIASES, key)) return PLATFORM_ALIASES[key];
  }
  throw new Error(
    `Unknown platform: ${JSON.stringify(platform)}. Valid platforms: youtube-shorts (alias: shorts), instagram-reels (alias: reels)`,
  );
}

export const SAFE_ZONES = {
  'youtube-shorts': [
    {
      id: 'top-bar',
      label: 'Top status / title bar',
      x: 0,
      y: 0,
      width: 1000,
      height: 90,
      severity: 'warn',
      platform: 'youtube-shorts',
    },
    {
      id: 'right-engagement-stack',
      label: 'Right engagement button stack (like, comment, share)',
      x: 860,
      y: 420,
      width: 140,
      height: 430,
      severity: 'critical',
      platform: 'youtube-shorts',
    },
    {
      id: 'bottom-metadata',
      label: 'Bottom title / channel / music area',
      x: 0,
      y: 820,
      width: 1000,
      height: 180,
      severity: 'critical',
      platform: 'youtube-shorts',
    },
  ],
  'instagram-reels': [
    {
      id: 'top-bar',
      label: 'Top status / title bar',
      x: 0,
      y: 0,
      width: 1000,
      height: 110,
      severity: 'warn',
      platform: 'instagram-reels',
    },
    {
      id: 'right-engagement-stack',
      label: 'Right engagement button stack (like, comment, share)',
      x: 845,
      y: 380,
      width: 155,
      height: 420,
      severity: 'critical',
      platform: 'instagram-reels',
    },
    {
      // Reels reserves a taller bottom band than Shorts: profile row,
      // caption text, and the audio/music line all stack here.
      id: 'bottom-caption-area',
      label: 'Bottom profile / caption / music area',
      x: 0,
      y: 760,
      width: 1000,
      height: 240,
      severity: 'critical',
      platform: 'instagram-reels',
    },
  ],
};

/**
 * Ready-made caption placements (normalized 0–1000 boxes).
 * "safe-center" is guaranteed violation-free on both platforms;
 * "bottom" deliberately sits inside the platform UI to show what to avoid.
 */
export const CAPTION_PLACEMENTS = {
  center: { x: 150, y: 430, width: 650, height: 140 },
  'lower-third': { x: 100, y: 620, width: 700, height: 120 },
  'upper-third': { x: 100, y: 180, width: 700, height: 120 },
  'safe-center': { x: 175, y: 380, width: 650, height: 180 },
  bottom: { x: 100, y: 860, width: 800, height: 100 },
};

const SEVERITY_PENALTY = { info: 0.4, warn: 0.8, critical: 1.2 };

function validateBox(box) {
  if (box === null || typeof box !== 'object' || Array.isArray(box)) {
    throw new TypeError(
      'Invalid caption box: expected an object { x, y, width, height } in normalized 0-1000 coordinates',
    );
  }
  const normalized = {};
  for (const field of ['x', 'y', 'width', 'height']) {
    const value = typeof box[field] === 'string' ? Number(box[field]) : box[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError(
        `Invalid caption box: "${field}" must be a finite number, got ${JSON.stringify(box[field])}`,
      );
    }
    normalized[field] = value;
  }
  if (normalized.width <= 0 || normalized.height <= 0) {
    throw new TypeError(
      `Invalid caption box: width and height must be greater than 0, got width=${normalized.width}, height=${normalized.height}`,
    );
  }
  if (normalized.x < 0 || normalized.y < 0) {
    throw new TypeError(
      `Invalid caption box: x and y must be >= 0 in normalized 0-1000 coordinates, got x=${normalized.x}, y=${normalized.y}`,
    );
  }
  if (normalized.x + normalized.width > 1000 || normalized.y + normalized.height > 1000) {
    throw new TypeError(
      `Invalid caption box: box extends beyond the 0-1000 frame (x+width=${normalized.x + normalized.width}, y+height=${normalized.y + normalized.height})`,
    );
  }
  return normalized;
}

function overlapArea(a, b) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

/**
 * Check a caption box against a platform's UI safe zones.
 *
 * @param {{x:number,y:number,width:number,height:number}} box
 *   caption box in normalized 0–1000 coordinates
 * @param {string} [platform='youtube-shorts'] "youtube-shorts" | "instagram-reels"
 *   (aliases "shorts" and "reels" are accepted)
 * @returns {{platform:string, box:object, violations:Array, score:number, safe:boolean}}
 *   `overlapPercent` is the overlapped area as a percentage of the caption
 *   box area (1 decimal). `score` is 100 minus severity-weighted overlap
 *   penalties, clamped to an integer 0–100. `safe` is true only when there
 *   are no violations at all.
 * @throws {TypeError} on an invalid box
 * @throws {Error} on an unknown platform
 */
export function checkSafeZone(box, platform = 'youtube-shorts') {
  const canonical = canonicalPlatform(platform);
  const normalizedBox = validateBox(box);
  const boxArea = normalizedBox.width * normalizedBox.height;

  const violations = [];
  let penalty = 0;
  for (const zone of SAFE_ZONES[canonical]) {
    const overlap = overlapArea(normalizedBox, zone);
    if (overlap <= 0) continue;
    const overlapPercent = Math.round((overlap / boxArea) * 1000) / 10;
    penalty += overlapPercent * (SEVERITY_PENALTY[zone.severity] ?? 0.8);
    violations.push({
      zoneId: zone.id,
      label: zone.label,
      platform: canonical,
      overlapPercent,
      severity: zone.severity,
      message: `Caption box overlaps the ${zone.label.toLowerCase()} on ${canonical} by ${overlapPercent}% of its area — text there may be covered by platform UI.`,
    });
  }

  const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  return {
    platform: canonical,
    box: normalizedBox,
    violations,
    score,
    safe: violations.length === 0,
  };
}
