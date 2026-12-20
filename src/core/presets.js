/**
 * HookForge presets.
 *
 * A preset tunes how the six sub-scores are weighted, how much pacing
 * deviation is tolerated, and which production tips are surfaced. Presets
 * never change the underlying heuristics, so scores stay comparable across
 * formats — only the emphasis shifts.
 */

export const PRESETS = {
  'talking-head': {
    id: 'talking-head',
    label: 'Talking Head',
    description:
      'Creator on camera speaking straight to the viewer. Balanced weights: the spoken hook and its payoff carry the score.',
    weights: {
      hookStrength: 0.3,
      pacing: 0.15,
      clarity: 0.15,
      payoff: 0.2,
      specificity: 0.1,
      safeZone: 0.1,
    },
    thresholds: { rushedWps: 4.2, sluggishWps: 1.8 },
    tips: [
      'Say the hook to camera in one breath — if you need a warm-up line first, cut it.',
      'Keep your face and captions clear of the right-hand button stack.',
      'Land a concrete payoff clue (a number, a result, a deadline) before second five.',
    ],
  },
  'faceless-explainer': {
    id: 'faceless-explainer',
    label: 'Faceless Explainer',
    description:
      'Voiceover over B-roll, screen recording, or stock footage. Clarity is weighted higher because there is no face to hold attention, and narration is expected to run slightly slower.',
    weights: {
      hookStrength: 0.28,
      pacing: 0.14,
      clarity: 0.22,
      payoff: 0.18,
      specificity: 0.1,
      safeZone: 0.08,
    },
    thresholds: { rushedWps: 4.0, sluggishWps: 1.7 },
    tips: [
      'With no face on screen, every word must be instantly clear — remove vague pronouns and filler.',
      'Pair the opening line with a visual that shows the end result, not the setup.',
      'Burn in captions inside the safe center so the voiceover is followable on mute.',
    ],
  },
  'whiteboard-stickman': {
    id: 'whiteboard-stickman',
    label: 'Whiteboard / Stickman',
    description:
      'Hand-drawn or stick-figure explainer. Fast drawing narration is normal here, so pacing tolerance is higher and the safe zone matters more because drawings fill the frame.',
    weights: {
      hookStrength: 0.27,
      pacing: 0.1,
      clarity: 0.18,
      payoff: 0.2,
      specificity: 0.12,
      safeZone: 0.13,
    },
    thresholds: { rushedWps: 5.0, sluggishWps: 1.5 },
    tips: [
      'Fast narration works if the drawing keeps up — one new visual beat every 1–2 seconds.',
      'Draw the payoff first, then rewind: viewers stay to see how you got there.',
      'Keep drawings and labels out of the bottom caption/title area and the right button stack.',
    ],
  },
  'product-demo': {
    id: 'product-demo',
    label: 'Product Demo',
    description:
      'Showing a product, app, or tool in action. Specificity and payoff are weighted higher: viewers need a concrete result and a reason to keep watching the demo.',
    weights: {
      hookStrength: 0.24,
      pacing: 0.12,
      clarity: 0.14,
      payoff: 0.24,
      specificity: 0.18,
      safeZone: 0.08,
    },
    thresholds: { rushedWps: 4.0, sluggishWps: 1.9 },
    tips: [
      'Lead with the result the product produces, with a number attached, before showing the interface.',
      'Name the exact outcome and timeframe ("in 30 seconds") instead of saying it is "amazing".',
      'Keep the product UI and captions clear of the right-hand engagement buttons.',
    ],
  },
};

/**
 * Look up a preset by id.
 *
 * @param {string} id preset id, e.g. "talking-head"
 * @returns {object} the preset definition
 * @throws {Error} if the id is unknown; the message lists the valid ids
 */
export function getPreset(id) {
  if (typeof id === 'string' && Object.hasOwn(PRESETS, id)) {
    return PRESETS[id];
  }
  throw new Error(
    `Unknown preset: ${JSON.stringify(id)}. Valid presets: ${Object.keys(PRESETS).join(', ')}`,
  );
}
