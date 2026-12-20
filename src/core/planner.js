/**
 * HookForge posting planner — deterministic, offline starting-point
 * posting windows per niche.
 *
 * Honesty note: these are generic audience-routine heuristics, not
 * platform data and not an algorithm guarantee. The right window is
 * the one your own analytics prove out.
 */

const NOTE =
  'These windows are generic starting points based on typical audience routines, ' +
  'not platform data. There is no algorithm guarantee: post consistently for a few ' +
  'weeks, then test against your own analytics (when your viewers are actually online) ' +
  'and keep the windows that earn watch time for your channel.';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const NICHE_ALIASES = {
  game: 'gaming',
  games: 'gaming',
  education: 'study',
  exam: 'study',
  exams: 'study',
  student: 'study',
  gym: 'fitness',
  workout: 'fitness',
  health: 'fitness',
  food: 'cooking',
  recipe: 'cooking',
  recipes: 'cooking',
  programming: 'coding',
  tech: 'coding',
  developer: 'coding',
  money: 'finance',
  investing: 'finance',
  business: 'finance',
  funny: 'comedy',
  humour: 'comedy',
  humor: 'comedy',
};

function normalizeNiche(niche) {
  const key = String(niche ?? 'general').trim().toLowerCase().replace(/[\s_]+/g, '-');
  const first = key.split('-')[0];
  if (PLANS[key]) return key;
  if (NICHE_ALIASES[key]) return NICHE_ALIASES[key];
  if (PLANS[first]) return first;
  if (NICHE_ALIASES[first]) return NICHE_ALIASES[first];
  return 'general';
}

/**
 * Per-niche windows. `weekday`/`weekend` windows feed the weekly
 * calendar; `focus` rotates content intent across the week.
 */
const PLANS = {
  gaming: {
    windows: [
      { day: 'Weekdays', timeRange: '19:00–22:00', label: 'Evening gaming session', reason: 'Players are home, done with school/work, and settling in to play or watch.' },
      { day: 'Saturday', timeRange: '11:00–14:00', label: 'Weekend late morning', reason: 'Weekend sessions start earlier; viewers browse before long play sessions.' },
      { day: 'Sunday', timeRange: '16:00–20:00', label: 'Sunday evening wind-down', reason: 'Last big leisure block before the week; strong catch-up viewing.' },
      { day: 'Friday', timeRange: '20:00–23:00', label: 'Friday night', reason: 'No early alarm tomorrow — late-night gaming content over-indexes.' },
    ],
    weekday: '19:00–22:00',
    weekend: '11:00–14:00',
    focus: ['Clip / highlight', 'Tutorial or tip', 'Challenge', 'Update / patch reaction', 'Community pick', 'Longer gameplay cut', 'Best-of recap'],
  },
  study: {
    windows: [
      { day: 'Weekdays', timeRange: '06:30–08:30', label: 'Morning revision', reason: 'Students skim quick revision and motivation before school/college.' },
      { day: 'Weekdays', timeRange: '19:00–21:30', label: 'Evening study block', reason: 'Homework and self-study hours; save-worthy explainers perform here.' },
      { day: 'Sunday', timeRange: '10:00–12:00', label: 'Sunday planning', reason: 'Week-ahead planning and catch-up revision.' },
    ],
    weekday: '19:00–21:30',
    weekend: '10:00–12:00',
    focus: ['Concept in 60s', 'Exam tip', 'Common mistake', 'Formula / shortcut', 'Revision checklist', 'Practice question', 'Week plan'],
  },
  fitness: {
    windows: [
      { day: 'Weekdays', timeRange: '05:30–07:30', label: 'Early morning workout', reason: 'People check form and workout ideas right before training.' },
      { day: 'Weekdays', timeRange: '17:30–19:30', label: 'After-work session', reason: 'Second training wave; gym-goers plan the evening session.' },
      { day: 'Saturday', timeRange: '08:00–10:00', label: 'Weekend morning', reason: 'Longer weekend workouts start a little later.' },
    ],
    weekday: '05:30–07:30',
    weekend: '08:00–10:00',
    focus: ['Form check', 'Workout of the day', 'Myth bust', 'Meal / protein tip', 'Progress check', 'Mobility routine', 'Rest-day advice'],
  },
  cooking: {
    windows: [
      { day: 'Weekdays', timeRange: '11:30–13:30', label: 'Lunch scroll', reason: 'Viewers decide what to cook/eat and save recipes on their break.' },
      { day: 'Weekdays', timeRange: '17:30–20:00', label: 'Dinner decision', reason: 'Home cooks look for tonight\u2019s recipe before cooking.' },
      { day: 'Sunday', timeRange: '10:00–13:00', label: 'Weekend cooking', reason: 'Bigger, slower weekend recipes and meal prep.' },
    ],
    weekday: '17:30–20:00',
    weekend: '10:00–13:00',
    focus: ['15-minute recipe', 'Lunchbox idea', 'Ingredient hack', 'Budget meal', 'Weekend special teaser', 'Baking / dessert', 'Meal prep'],
  },
  coding: {
    windows: [
      { day: 'Weekdays', timeRange: '19:00–22:00', label: 'Evening build time', reason: 'Developers and students code side projects after work/college.' },
      { day: 'Weekdays', timeRange: '12:30–13:30', label: 'Lunch-break learning', reason: 'Short tips get saved during the midday scroll.' },
      { day: 'Saturday', timeRange: '10:00–13:00', label: 'Weekend project time', reason: 'Longer tutorials and project builds land on free mornings.' },
    ],
    weekday: '19:00–22:00',
    weekend: '10:00–13:00',
    focus: ['One concept, one example', 'Bug fix walkthrough', 'Tool / shortcut', 'Interview question', 'Project snippet', 'Build in public', 'Weekly recap'],
  },
  finance: {
    windows: [
      { day: 'Weekdays', timeRange: '07:30–09:30', label: 'Pre-market morning', reason: 'Investors check news and ideas before markets/work start.' },
      { day: 'Weekdays', timeRange: '12:30–13:30', label: 'Lunch-break money check', reason: 'Personal-finance tips get saved for later action.' },
      { day: 'Sunday', timeRange: '11:00–13:00', label: 'Weekend money review', reason: 'Budgeting and portfolio reviews happen on slow Sundays.' },
    ],
    weekday: '07:30–09:30',
    weekend: '11:00–13:00',
    focus: ['Market explainer', 'Saving habit', 'Term of the day', 'Mistake to avoid', 'Week in review', 'Long-term concept', 'Budget check'],
  },
  comedy: {
    windows: [
      { day: 'Weekdays', timeRange: '19:00–22:00', label: 'Evening unwind', reason: 'People look for laughs after work/school; shares peak in group chats.' },
      { day: 'Weekdays', timeRange: '12:30–13:30', label: 'Lunch-break scroll', reason: 'Quick skits travel well in midday breaks.' },
      { day: 'Saturday', timeRange: '20:00–23:00', label: 'Saturday night', reason: 'Social, late scrolling with friends — highly shareable slot.' },
    ],
    weekday: '19:00–22:00',
    weekend: '20:00–23:00',
    focus: ['Relatable skit', 'POV bit', 'Trend remix', 'Character bit', 'Weekend teaser', 'Best-performing format', 'Callback / sequel'],
  },
  general: {
    windows: [
      { day: 'Weekdays', timeRange: '12:30–13:30', label: 'Lunch scroll', reason: 'A broad midday break when most audiences check their phones.' },
      { day: 'Weekdays', timeRange: '19:00–21:30', label: 'Evening prime time', reason: 'The biggest shared leisure block on weekdays.' },
      { day: 'Weekend', timeRange: '10:00–12:00', label: 'Weekend late morning', reason: 'Slow starts mean longer browsing sessions.' },
    ],
    weekday: '19:00–21:30',
    weekend: '10:00–12:00',
    focus: ['Strongest hook idea', 'Tutorial / tip', 'Story', 'Myth bust', 'Community question', 'Experiment', 'Recap / sequel'],
  },
};

/**
 * Build a posting plan for a niche.
 * @param {object} [input] {niche='general', timezone='Asia/Kolkata'}
 * Times are local clock ranges labelled with the given timezone;
 * no timezone conversion is performed.
 */
export function postingPlan(input = {}) {
  const niche = normalizeNiche(input?.niche);
  const timezone = String(input?.timezone ?? 'Asia/Kolkata').trim() || 'Asia/Kolkata';
  const plan = PLANS[niche];
  const weeklyCalendar = DAYS.map((day, i) => ({
    day,
    window: day === 'Saturday' || day === 'Sunday' ? plan.weekend : plan.weekday,
    focus: plan.focus[i],
  }));
  return {
    niche,
    timezone,
    note: NOTE,
    windows: plan.windows.map((w) => ({ ...w })),
    weeklyCalendar,
  };
}

/** Render a posting plan as Markdown (windows table + weekly calendar). */
export function formatPlanMarkdown(plan) {
  const p = plan ?? postingPlan();
  const lines = [
    `# Posting plan — ${p.niche} (${p.timezone})`,
    '',
    `> ${p.note}`,
    '',
    '## Best starting windows',
    '',
    '| Day | Time (' + p.timezone + ') | Window | Why |',
    '| --- | --- | --- | --- |',
    ...p.windows.map((w) => `| ${w.day} | ${w.timeRange} | ${w.label} | ${w.reason} |`),
    '',
    '## Weekly calendar',
    '',
    '| Day | Post window (' + p.timezone + ') | Focus |',
    '| --- | --- | --- |',
    ...p.weeklyCalendar.map((d) => `| ${d.day} | ${d.window} | ${d.focus} |`),
    '',
  ];
  return lines.join('\n');
}
