/**
 * Hashtag generation and checking for Shorts / Reels uploads.
 *
 * Generation is tiered — broad (discovery), niche (community), specific
 * (this exact video, partly derived from the hook/topic keywords) — and
 * deliberately never emits spam-chain tags (#fyp, #viral, ...): they say
 * nothing about the video and crowd out tags that match viewer intent.
 * Everything is offline and deterministic: same input, same tags.
 */

import { getPlatform } from './platforms.js';
import { tokenizeWords } from './pacing.js';

export const NICHE_BANKS = {
  gaming: {
    broad: ['#gaming', '#gamer', '#videogames', '#gamingcommunity', '#pcgaming', '#mobilegaming', '#gaminglife', '#gamersofinstagram'],
    niche: ['#gamingtips', '#gamingclips', '#gamingsetup', '#gameplay', '#gamingmemes', '#indiegames', '#gamingnews', '#levelup', '#gamingvideos', '#proplayer'],
    specific: ['#gaminghacks', '#gameguide', '#gamingtutorial', '#speedrun', '#bossfight', '#gamingmistakes', '#hiddenlevel', '#gamingsecrets', '#clutchmoment', '#gamingchallenge'],
  },
  roblox: {
    broad: ['#roblox', '#gaming', '#robloxcommunity', '#robloxgames', '#robloxmemes', '#robloxedit', '#gamer', '#videogames'],
    niche: ['#robloxtips', '#robloxclips', '#robloxgameplay', '#robloxdev', '#robloxstudio', '#robloxoutfits', '#robloxobby', '#robloxtycoon', '#robloxsimulator', '#robloxshorts'],
    specific: ['#robloxsecrets', '#robloxhacks', '#robloxmistakes', '#robuxtips', '#robloxguide', '#hiddenroblox', '#robloxchallenge', '#robloxtutorial', '#robloxupdate', '#robloxglitch'],
  },
  coding: {
    broad: ['#coding', '#programming', '#developer', '#softwaredeveloper', '#webdevelopment', '#code', '#programmer', '#tech'],
    niche: ['#codingtips', '#learntocode', '#javascript', '#python', '#webdev', '#frontend', '#backend', '#codinglife', '#devcommunity', '#buildinpublic'],
    specific: ['#codingmistakes', '#codingtutorial', '#codehacks', '#debugging', '#cleancode', '#codingchallenge', '#programmingtips', '#devtips', '#codingsecrets', '#codeguide'],
  },
  finance: {
    broad: ['#finance', '#money', '#personalfinance', '#investing', '#financialfreedom', '#moneytips', '#wealth', '#budgeting'],
    niche: ['#savingmoney', '#moneymanagement', '#investingtips', '#stockmarket', '#sidehustle', '#passiveincome', '#financialliteracy', '#moneymindset', '#budgetingtips', '#wealthbuilding'],
    specific: ['#moneymistakes', '#savingtips', '#investingforbeginners', '#moneyhacks', '#financetips', '#budgethacks', '#moneyguide', '#financialmistakes', '#savingschallenge', '#moneysecrets'],
  },
  fitness: {
    broad: ['#fitness', '#workout', '#gym', '#health', '#fitnessmotivation', '#training', '#fitlife', '#exercise'],
    niche: ['#homeworkout', '#gymtips', '#strengthtraining', '#weightloss', '#fitnessjourney', '#workoutroutine', '#musclebuilding', '#cardio', '#mobility', '#bodyweightworkout'],
    specific: ['#workoutmistakes', '#formcheck', '#gymhacks', '#fitnesshacks', '#workouttips', '#trainingtips', '#fitnessguide', '#homeworkouttips', '#gymmistakes', '#fitnesschallenge'],
  },
  cooking: {
    broad: ['#cooking', '#food', '#recipe', '#foodie', '#homemade', '#chef', '#foodlover', '#kitchen'],
    niche: ['#easyrecipes', '#quickmeals', '#homecooking', '#cookingtips', '#mealprep', '#streetfood', '#baking', '#healthyrecipes', '#comfortfood', '#foodreels'],
    specific: ['#cookinghacks', '#kitchenhacks', '#cookingmistakes', '#recipeguide', '#cookingsecrets', '#5minutemeals', '#cookingtutorial', '#foodhacks', '#kitchentips', '#recipeshare'],
  },
  study: {
    broad: ['#study', '#education', '#learning', '#student', '#studymotivation', '#school', '#college', '#exams'],
    niche: ['#studytips', '#studygram', '#revision', '#notestaking', '#examnotes', '#studytechniques', '#studentlife', '#learningtips', '#focus', '#productivity'],
    specific: ['#studymistakes', '#revisiontips', '#examhacks', '#studyhacks', '#memorytips', '#studyguidetips', '#exampreparation', '#studyroutine', '#lastminuterevision', '#studysecrets'],
  },
  comedy: {
    broad: ['#comedy', '#funny', '#humor', '#memes', '#funnyvideos', '#comedian', '#laugh', '#entertainment'],
    niche: ['#relatable', '#skit', '#standupcomedy', '#funnyreels', '#comedyvideos', '#meme', '#jokes', '#parody', '#comedyskit', '#dailycomedy'],
    specific: ['#relatablecomedy', '#funnytruth', '#comedymoments', '#expectationvsreality', '#povcomedy', '#comedychallenge', '#funnyfails', '#humorvideos', '#comedyguide', '#laughoutloud'],
  },
  product: {
    broad: ['#product', '#shopping', '#gadgets', '#tech', '#musthave', '#onlineshopping', '#productreview', '#unboxing'],
    niche: ['#gadgetreview', '#techgadgets', '#productdemo', '#amazonfinds', '#usefulproducts', '#smallbusiness', '#producttips', '#techreview', '#gadgetlover', '#shoppingtips'],
    specific: ['#producthacks', '#gadgethacks', '#worthit', '#productmistakes', '#buyingguide', '#productguide', '#hiddengem', '#productsecrets', '#reviewtips', '#musthavegadgets'],
  },
  general: {
    broad: ['#shorts', '#reels', '#creator', '#contentcreator', '#dailycontent', '#learnontiktok', '#didyouknow', '#tips'],
    niche: ['#creatortips', '#contenttips', '#shortformvideo', '#videotips', '#growyourchannel', '#creatorcommunity', '#howto', '#tutorial', '#explained', '#quicktips'],
    specific: ['#mistakestoavoid', '#protip', '#quickguide', '#howtoguide', '#tipsandtricks', '#learnsomethingnew', '#dailytips', '#beginnertips', '#secretstips', '#guide'],
  },
};

const NICHE_ALIASES = {
  games: 'gaming',
  game: 'gaming',
  code: 'coding',
  programming: 'coding',
  developer: 'coding',
  tech: 'coding',
  money: 'finance',
  investing: 'finance',
  gym: 'fitness',
  workout: 'fitness',
  health: 'fitness',
  food: 'cooking',
  recipe: 'cooking',
  recipes: 'cooking',
  education: 'study',
  student: 'study',
  school: 'study',
  funny: 'comedy',
  humor: 'comedy',
  products: 'product',
  shopping: 'product',
  gadgets: 'product',
  review: 'product',
};

// Generic spam-chain tags: they describe the algorithm, not the video.
const SPAM_TAGS = new Set([
  '#fyp', '#foryou', '#foryoupage', '#viral', '#viralvideo', '#viralreels',
  '#trending', '#trendingreels', '#trendingshorts', '#explore',
  '#explorepage', '#reelsinstagram', '#instagood', '#followforfollow',
  '#likeforlike', '#followme', '#sub4sub', '#ytshorts', '#shortsviral',
  '#viralshorts', '#blowup', '#algorithm', '#reach', '#views',
]);

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when',
  'while', 'of', 'at', 'by', 'for', 'with', 'about', 'against', 'between',
  'into', 'through', 'during', 'before', 'after', 'above', 'below', 'to',
  'from', 'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again',
  'further', 'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few',
  'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only',
  'own', 'same', 'so', 'than', 'too', 'very', 'can', 'will', 'just',
  'should', 'now', 'i', 'me', 'my', 'we', 'our', 'you', 'your', 'yours',
  'he', 'him', 'his', 'she', 'her', 'it', 'its', 'they', 'them', 'their',
  'this', 'that', 'these', 'those', 'am', 'is', 'are', 'was', 'were', 'be',
  'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did',
  'doing', 'would', 'shall', 'may', 'might', 'must', 'as', 'because',
  'until', 'per', 'via', 'what', 'which', 'who', 'whom', 'why', 'how',
  'hey', 'guys', 'welcome', 'video', 'videos', 'today', 'watch', 'check',
  'look', 'listen', 'wait', 'stop', 'thing', 'things', 'stuff', 'something',
  'anything', 'everything', 'amazing', 'awesome', 'cool', 'great', 'really',
  'actually', 'literally', 'basically', 'one', 'two', 'get', 'gets', 'got',
  'make', 'makes', 'made', 'like', 'know', 'think', 'see', 'want', 'use',
  'used', 'using', 'way', 'ways', 'every', 'day', 'days', 'time', 'first',
  'new', 'also', 'back', 'even', 'still', 'ever', 'never', 'always',
  'dont', "don't", 'cant', "can't", 'wont', "won't", 'isnt', "isn't",
]);

function flag(code, severity, message, fix) {
  return { code, severity, message, fix };
}

function fixesFrom(flags) {
  return [...new Set(flags.map((f) => f.fix).filter(Boolean))];
}

/**
 * Extract content keywords from text: lowercase, stopwords removed,
 * deduped, original order preserved. Pure numbers are dropped.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function extractKeywords(text) {
  if (typeof text !== 'string') return [];
  const seen = new Set();
  const keywords = [];
  for (const raw of tokenizeWords(text)) {
    let word = raw.toLowerCase().replace(/['’]s$/, '').replace(/['’]/g, '');
    if (!/^[a-z]+$/.test(word)) continue;
    if (word.length < 3 && word !== 'ai') continue;
    if (STOPWORDS.has(word) || STOPWORDS.has(raw.toLowerCase())) continue;
    if (seen.has(word)) continue;
    seen.add(word);
    keywords.push(word);
  }
  return keywords;
}

function normalizeNiche(niche) {
  if (typeof niche !== 'string' || niche.trim() === '') {
    return { niche: 'general', known: true };
  }
  const key = niche.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (Object.hasOwn(NICHE_BANKS, key)) return { niche: key, known: true };
  if (Object.hasOwn(NICHE_ALIASES, key)) return { niche: NICHE_ALIASES[key], known: true };
  return { niche: 'general', known: false };
}

function isUsableTag(tag) {
  return /^#[a-z0-9_]+$/.test(tag) && tag.length >= 3 && tag.length <= 31 && !SPAM_TAGS.has(tag);
}

/** Keyword-derived specific tags: topic phrases first, then singles. */
function keywordTags(hook, topic, niche) {
  const topicWords = extractKeywords(topic ?? '');
  const hookWords = extractKeywords(hook ?? '');
  const tags = [];
  const push = (words) => {
    if (words.length === 0) return;
    const tag = `#${words.join('')}`;
    if (isUsableTag(tag) && !tags.includes(tag)) tags.push(tag);
  };
  // Whole-topic phrase, then leading pairs — the most specific signals.
  if (topicWords.length >= 2) push(topicWords.slice(0, 3));
  if (topicWords.length >= 2) push(topicWords.slice(0, 2));
  // Generic hook words make useless standalone tags (#mistakes, #costing);
  // they only earn their place inside a phrase tag. The niche word itself
  // belongs to the broad tier, not specific.
  const generic = new Set([
    'mistake', 'mistakes', 'secret', 'secrets', 'costing', 'avoid',
    'warning', 'wrong', 'nobody', 'talks', 'trick', 'tricks', 'hidden',
  ]);
  for (const word of [...topicWords, ...hookWords]) {
    if (!generic.has(word) && word !== niche) push([word]);
  }
  if (niche !== 'general') {
    for (const word of [...topicWords, ...hookWords].slice(0, 4)) {
      if (word !== niche && !generic.has(word)) push([niche, word]);
    }
  }
  return tags;
}

/** Split a total count across broad/niche/specific tiers. */
function tierCounts(count) {
  if (count <= 0) return { broad: 0, niche: 0, specific: 0 };
  if (count === 1) return { broad: 0, niche: 0, specific: 1 };
  if (count === 2) return { broad: 0, niche: 1, specific: 1 };
  const broad = Math.max(1, Math.round(count * 0.25));
  const specific = Math.max(1, Math.round(count * 0.35));
  const niche = Math.max(1, count - broad - specific);
  // Rebalance if the minimums overshot the requested total.
  let total = broad + niche + specific;
  const counts = { broad, niche, specific };
  while (total > count) {
    const largest = ['broad', 'niche', 'specific'].reduce((a, b) =>
      counts[a] >= counts[b] ? a : b,
    );
    if (counts[largest] <= 1) break;
    counts[largest] -= 1;
    total -= 1;
  }
  return counts;
}

/**
 * Generate a tiered hashtag set for an upload.
 *
 * @param {{hook?:string, hookText?:string, topic?:string, niche?:string,
 *   platform?:string, count?:number}} input
 * @returns {{broad:string[], niche:string[], specific:string[], all:string[],
 *   recommendedCount:{min:number,max:number}, flags:Array}}
 */
export function generateHashtags(input = {}) {
  const opts = typeof input === 'string' ? { hook: input } : (input ?? {});
  const platform = getPlatform(opts.platform ?? 'instagram-reels');
  const { niche, known } = normalizeNiche(opts.niche);
  const flags = [];
  if (!known) {
    flags.push(flag(
      'unknown-niche', 'info',
      `Unknown niche ${JSON.stringify(opts.niche)} — fell back to the general hashtag bank.`,
      `Use a known niche (${Object.keys(NICHE_BANKS).join(', ')}) for tighter tags.`,
    ));
  }

  const recommendedCount = { ...platform.hashtagRecommended };
  let count;
  if (opts.count === undefined || opts.count === null) {
    // Mid-recommended for Reels, top of the tight Shorts range.
    count = platform.id === 'youtube-shorts'
      ? recommendedCount.max
      : Math.round((recommendedCount.min + recommendedCount.max) / 2);
  } else {
    count = Math.floor(Number(opts.count));
    if (!Number.isFinite(count) || count < 1) count = recommendedCount.min;
    if (count > platform.hashtagMax) {
      flags.push(flag(
        'hashtag-count-clamped', 'warn',
        `Requested ${count} hashtags but ${platform.label} allows at most ${platform.hashtagMax} — clamped.`,
        `Ask for at most ${platform.hashtagMax} hashtags on ${platform.label}.`,
      ));
      count = platform.hashtagMax;
    } else if (count > recommendedCount.max) {
      flags.push(flag(
        'hashtag-count-above-recommended', 'info',
        `${count} hashtags is above the recommended ${recommendedCount.min}–${recommendedCount.max} for ${platform.label}.`,
        `Aim for ${recommendedCount.min}–${recommendedCount.max} focused hashtags instead of filling the limit.`,
      ));
    }
  }

  const bank = NICHE_BANKS[niche];
  const hook = opts.hook ?? opts.hookText ?? '';
  const pools = {
    specific: [...keywordTags(hook, opts.topic, niche), ...bank.specific],
    niche: [...bank.niche],
    broad: [...bank.broad],
  };
  if (!hook && !opts.topic) {
    flags.push(flag(
      'no-keyword-source', 'info',
      'No hook or topic given, so specific tags come from the niche bank only.',
      'Pass the hook or topic so specific tags can match this exact video.',
    ));
  }

  const wanted = tierCounts(count);
  const used = new Set();
  const tiers = { broad: [], niche: [], specific: [] };
  // Fill specific first (most valuable), then niche, then broad; if a pool
  // runs dry, later tiers' leftovers backfill so `all` still hits `count`.
  for (const tier of ['specific', 'niche', 'broad']) {
    for (const tag of pools[tier]) {
      if (tiers[tier].length >= wanted[tier]) break;
      if (!isUsableTag(tag) || used.has(tag)) continue;
      used.add(tag);
      tiers[tier].push(tag);
    }
  }
  let total = tiers.broad.length + tiers.niche.length + tiers.specific.length;
  if (total < count) {
    for (const tier of ['specific', 'niche', 'broad']) {
      for (const tag of pools[tier]) {
        if (total >= count) break;
        if (!isUsableTag(tag) || used.has(tag)) continue;
        used.add(tag);
        tiers[tier].push(tag);
        total += 1;
      }
      if (total >= count) break;
    }
  }
  if (total < count) {
    flags.push(flag(
      'fewer-tags-than-requested', 'info',
      `Only ${total} relevant hashtags available for niche "${niche}", fewer than the ${count} requested.`,
      'Add a topic or hook so more specific tags can be derived.',
    ));
  }

  return {
    broad: tiers.broad,
    niche: tiers.niche,
    specific: tiers.specific,
    all: [...tiers.broad, ...tiers.niche, ...tiers.specific],
    recommendedCount,
    flags,
  };
}

function parseHashtagInput(input) {
  if (Array.isArray(input)) {
    return input.map((entry) => String(entry).trim()).filter(Boolean);
  }
  if (typeof input === 'string') {
    // Pull #tokens out of a caption or a plain tag string; trailing
    // sentence punctuation is not part of the tag.
    return (input.match(/#\S+/g) ?? []).map((tag) => tag.replace(/[,.!?;:]+$/, ''));
  }
  return [];
}

/**
 * Check an existing hashtag set against platform guidance.
 *
 * @param {string|string[]} input caption/tag string or array of tags
 * @param {{platform?:string}} [options]
 * @returns {{tags:string[], count:number, score:number, flags:Array, fixes:string[]}}
 */
export function checkHashtags(input, options = {}) {
  const platform = getPlatform(options?.platform ?? 'instagram-reels');
  const tags = parseHashtagInput(input);
  const flags = [];
  const count = tags.length;
  const { min, max } = platform.hashtagRecommended;

  if (count === 0) {
    flags.push(flag(
      'no-hashtags', 'info',
      'No hashtags found.',
      `Add ${min}–${max} relevant hashtags (broad + niche + specific) so the platform can categorize the video.`,
    ));
    return { tags, count, score: 40, flags, fixes: fixesFrom(flags) };
  }

  let penalty = 0;

  const invalid = tags.filter((tag) => !/^#[\p{L}\p{N}_]+$/u.test(tag));
  if (invalid.length > 0) {
    penalty += Math.min(30, invalid.length * 10);
    flags.push(flag(
      'invalid-hashtag-format', 'warn',
      `Invalid hashtag format: ${invalid.join(', ')} — hashtags cannot contain spaces or punctuation.`,
      'Use one word per hashtag with only letters, numbers, and underscores, e.g. #robloxtips.',
    ));
  }

  const seen = new Set();
  const duplicates = [];
  for (const tag of tags) {
    const key = tag.toLowerCase();
    if (seen.has(key) && !duplicates.includes(key)) duplicates.push(key);
    seen.add(key);
  }
  if (duplicates.length > 0) {
    penalty += Math.min(24, duplicates.length * 8);
    flags.push(flag(
      'duplicate-hashtags', 'warn',
      `Duplicate hashtags: ${duplicates.join(', ')}.`,
      'Remove the repeats and spend those slots on different specific tags.',
    ));
  }

  const spam = tags.filter((tag) => SPAM_TAGS.has(tag.toLowerCase()));
  if (spam.length > 0) {
    penalty += Math.min(48, spam.length * 12);
    flags.push(flag(
      'spammy-hashtags', spam.length >= 3 ? 'fail' : 'warn',
      `Spam-chain hashtags (${spam.join(', ')}) describe the algorithm, not the video, and crowd out tags that match viewer intent.`,
      'Replace generic tags like #fyp/#viral with niche and specific tags about this exact video.',
    ));
  }

  if (count > platform.hashtagMax) {
    penalty += 40;
    flags.push(flag(
      'too-many-hashtags', 'fail',
      `${count} hashtags exceeds the ${platform.label} maximum of ${platform.hashtagMax} — extra tags may be ignored or the caption rejected.`,
      `Cut down to at most ${platform.hashtagMax} hashtags, ideally ${min}–${max}.`,
    ));
  } else if (count > max) {
    penalty += 15;
    flags.push(flag(
      'hashtags-above-recommended', 'warn',
      `${count} hashtags is above the recommended ${min}–${max} for ${platform.label}; unfocused tag blocks dilute categorization.`,
      `Trim to the ${min}–${max} most relevant hashtags.`,
    ));
  } else if (count < min) {
    penalty += 10;
    flags.push(flag(
      'too-few-hashtags', 'info',
      `Only ${count} hashtag${count === 1 ? '' : 's'} — ${platform.label} guidance is ${min}–${max}.`,
      `Add tags across broad, niche, and specific tiers to reach ${min}–${max}.`,
    ));
  }

  const tooLong = tags.filter((tag) => tag.length > 31);
  if (tooLong.length > 0) {
    penalty += Math.min(15, tooLong.length * 5);
    flags.push(flag(
      'hashtag-too-long', 'info',
      `Very long hashtags (${tooLong.join(', ')}) are unlikely to match any search or topic.`,
      'Shorten hashtags to the phrase a viewer would actually search.',
    ));
  }

  return {
    tags,
    count,
    score: Math.max(0, Math.min(100, Math.round(100 - penalty))),
    flags,
    fixes: fixesFrom(flags),
  };
}
