/**
 * Matching exercise names from another app's export to our library, so imported history lands on
 * the right exercise (with its muscle group and chart) instead of becoming a nameless custom one.
 */

/** "Triceps Push-down" and "tricep pushdown" are the same exercise. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/triceps/g, 'tricep')
    .replace(/biceps/g, 'bicep')
    .replace(/[^a-z0-9]/g, '');
}

/** The words of a name, order and plurals ignored: "Dumbbell Row" and "Row (Dumbbell)" are the same set. */
function wordKey(name: string, extra = ''): string {
  const words = `${name} ${extra}`
    .toLowerCase()
    .replace(/push[\s-]?ups?/g, 'pushup')
    .replace(/pull[\s-]?ups?/g, 'pullup')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
  return [...new Set(words)].sort().join(' ');
}

/** Names Hevy uses that differ from ours in more than word order. Left: theirs. Right: ours. */
const ALIASES: [string, string][] = [
  ['Butterfly (Pec Deck)', 'Pec Deck (Machine)'],
  ['Cable Fly Crossovers', 'Cable Crossover'],
  ['Low Cable Fly Crossovers', 'Cable Fly - Low To High'],
  ['Shoulder Press (Dumbbell)', 'Overhead Press - Seated (Dumbbell)'],
  ['Seated Shoulder Press (Machine)', 'Shoulder Press (Machine)'],
  ['Rear Delt Reverse Fly (Machine)', 'Rear Delt Fly (Machine)'],
  ['Rear Delt Reverse Fly (Dumbbell)', 'Rear Delt Fly (Dumbbell)'],
  ['Rear Delt Reverse Fly (Cable)', 'Rear Delt Fly (Cable)'],
  ['Seated Cable Row - V Grip (Cable)', 'Seated Row (Cable)'],
  ['Dumbbell Row', 'Single Arm Row (Dumbbell)'],
  ['Chest Supported Incline Row (Dumbbell)', 'Chest Supported Row (Dumbbell)'],
  ['EZ Bar Biceps Curl', 'EZ Bar Curl'],
  ['Seated Incline Curl (Dumbbell)', 'Incline Curl (Dumbbell)'],
  ['Triceps Extension (Dumbbell)', 'Overhead Triceps Extension (Dumbbell)'],
  ['Triceps Dip', 'Dip'],
  ['Triceps Dip (Assisted)', 'Dip (Assisted)'],
  ['Triceps Dip (Weighted)', 'Dip (Weighted)'],
  ['Close Grip Bench Press', 'Bench Press - Close Grip (Barbell)'],
  ['Crunch (Machine)', 'Ab Crunch (Machine)'],
  ['Ab Wheel', 'Ab Wheel Rollout'],
  ['Back Extension (Hyperextension)', 'Back Extension'],
  ['Stair Machine (Steps)', 'Stair Machine'],
  ['Straight Arm Lat Pulldown (Cable)', 'Straight Arm Pulldown (Cable)'],
  ['Rope Straight Arm Pulldown', 'Straight Arm Pulldown (Cable)'],
  ['Zercher Squat', 'Squat - Zercher (Barbell)'],
  ['Seated Calf Raise', 'Calf Raise - Seated (Machine)'],
  ['Standing Calf Raise (Smith)', 'Calf Raise (Smith Machine)'],
  ['Single Arm Lat Pulldown', 'Lat Pulldown - Single Arm (Cable)'],
];
export const ALIAS_TARGETS = ALIASES.map(([, ours]) => ours);

/** When a name does not say what it is done with, these are tried in this order. */
const IMPLIED = ['barbell', 'dumbbell', 'cable', 'machine'];

export class ExerciseMatcher {
  private readonly exact = new Map<string, number>();
  /** Word-set matches; null marks a set that two different exercises share, which is no match. */
  private readonly words = new Map<string, number | null>();

  /** Later entries win an exact-name clash, so add built-ins first and the user's own after. */
  add(name: string, id: number): void {
    this.exact.set(nameKey(name), id);
    const key = wordKey(name);
    const had = this.words.get(key);
    this.words.set(key, had === undefined || had === id ? id : null);
  }

  find(name: string): number | undefined {
    const direct = this.exact.get(nameKey(name));
    if (direct) return direct;
    const alias = ALIASES.find(([theirs]) => nameKey(theirs) === nameKey(name));
    if (alias) {
      const id = this.exact.get(nameKey(alias[1]));
      if (id) return id;
    }
    const same = this.words.get(wordKey(name));
    if (same) return same;
    if (!name.includes('(')) {
      for (const equipment of IMPLIED) {
        const id = this.words.get(wordKey(name, equipment));
        if (id) return id;
      }
    }
    return undefined;
  }
}

const MUSCLE_HINTS: [RegExp, string][] = [
  [
    /rear delt|reverse fly|face pull|lateral raise|front raise|shoulder|overhead press|military|arnold|upright row|y raise/,
    'shoulders',
  ],
  [/tricep|skull ?crusher|push ?down|jm press/, 'triceps'],
  [/(leg|hamstring|nordic).*curl|romanian|stiff leg|rdl/, 'hamstrings'],
  [/wrist|forearm|gripper|farmer/, 'forearms'],
  [/curl|bicep|chin ?up/, 'biceps'],
  [/pull ?down|pull ?up|lat\b|lats\b|pullover/, 'lats'],
  [/shrug/, 'traps'],
  [/\brow\b|rows\b/, 'upper_back'],
  [
    /deadlift|good morning|back extension|hyperextension|rack pull/,
    'lower_back',
  ],
  [/hip thrust|glute|bridge/, 'glutes'],
  [/calf|calves/, 'calves'],
  [/abduct/, 'abductors'],
  [/adduct/, 'adductors'],
  [/squat|leg press|leg extension|lunge|step ?up|quad/, 'quadriceps'],
  [/bench|chest|fly|pec|push ?up|dip|press ?up/, 'chest'],
  [
    /crunch|plank|sit ?up|leg raise|knee raise|twist|roll ?out|\babs?\b|core|v up|toes to bar/,
    'abdominals',
  ],
  [
    /run|jog|sprint|treadmill|cycling|bike|spin|elliptical|rowing|stair|walk|hik|swim|jump rope|skipping|cardio|hiit/,
    'cardio',
  ],
  [/clean|snatch|thruster|burpee|sled|carry|swing/, 'full_body'],
  [/press/, 'shoulders'],
];
const EQUIPMENT_HINTS: [RegExp, string][] = [
  [/barbell|ez bar|trap bar|landmine/, 'barbell'],
  [/dumbbell/, 'dumbbell'],
  [/kettlebell/, 'kettlebell'],
  [/band/, 'resistance_band'],
  [/cable|rope|pull ?down|push ?down/, 'cable'],
  [/machine|smith|pec deck|leg press/, 'machine'],
  [/plate|weighted/, 'plate'],
  [/suspension|trx|ring/, 'suspension'],
];

/** A best guess at muscle group and equipment for an exercise we have never heard of, from its name alone. */
export function guessFromName(name: string): {
  primaryMuscle: string;
  equipment: string;
} {
  const text = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return {
    primaryMuscle:
      MUSCLE_HINTS.find(([hint]) => hint.test(text))?.[1] ?? 'other',
    equipment:
      EQUIPMENT_HINTS.find(([hint]) => hint.test(text))?.[1] ?? 'other',
  };
}
