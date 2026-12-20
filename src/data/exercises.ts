import type { LoadType, LogType } from '@/db/types';

/**
 * Built-in exercise library. Bump SEED_VERSION whenever this list changes so existing installs
 * pick up the edits (see seedExercises in src/db/schema.ts). Slugs are permanent ids: never
 * rename or reuse one, or history and backups will point at the wrong exercise.
 *
 * Content is general guidance, not medical advice.
 */
export const SEED_VERSION = 9;

export type Muscle =
  | 'chest'
  | 'lats'
  | 'upper_back'
  | 'lower_back'
  | 'shoulders'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'traps'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'adductors'
  | 'abductors'
  | 'cardio';

export type MuscleGroup = 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Legs' | 'Core' | 'Cardio';

export const MUSCLE_GROUP: Record<Muscle, MuscleGroup> = {
  chest: 'Chest',
  lats: 'Back',
  upper_back: 'Back',
  lower_back: 'Back',
  traps: 'Back',
  shoulders: 'Shoulders',
  rear_delts: 'Shoulders',
  biceps: 'Arms',
  triceps: 'Arms',
  forearms: 'Arms',
  abs: 'Core',
  obliques: 'Core',
  quads: 'Legs',
  hamstrings: 'Legs',
  glutes: 'Legs',
  calves: 'Legs',
  adductors: 'Legs',
  abductors: 'Legs',
  cardio: 'Cardio',
};

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Chest',
  lats: 'Lats',
  upper_back: 'Upper back',
  lower_back: 'Lower back',
  shoulders: 'Shoulders',
  rear_delts: 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  traps: 'Traps',
  abs: 'Abs',
  obliques: 'Obliques',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  adductors: 'Adductors',
  abductors: 'Abductors',
  cardio: 'Cardio',
};

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'ez_bar'
  | 'smith'
  | 'kettlebell'
  | 'sandbag'
  | 'cardio_machine'
  | 'other';

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  cable: 'Cable',
  machine: 'Machine',
  bodyweight: 'Bodyweight',
  ez_bar: 'EZ bar',
  smith: 'Smith machine',
  kettlebell: 'Kettlebell',
  sandbag: 'Sandbag',
  cardio_machine: 'Cardio machine',
  other: 'Other',
};

export interface SeedExercise {
  slug: string;
  name: string;
  primary: Muscle;
  secondary?: Muscle[];
  equipment: Equipment;
  logType?: LogType;
  steps?: string[];
  cues?: string[];
  mistakes?: string[];
}

export function seedExerciseId(slug: string): string {
  return `seed:${slug}`;
}

export const SEED_EXERCISES: SeedExercise[] = [
  // ───────────── Chest ─────────────
  {
    slug: 'barbell-bench-press',
    name: 'Bench Press (Barbell)',
    primary: 'chest',
    secondary: ['triceps', 'shoulders'],
    equipment: 'barbell',
    steps: [
      'Lie on the bench with your eyes under the bar and feet flat on the floor.',
      'Grip the bar slightly wider than shoulder width and unrack it over your shoulders.',
      'Lower the bar under control to your lower chest, elbows about 45–70° from your body.',
      'Press back up and slightly back toward your face until your arms are straight.',
    ],
    cues: [
      'Shoulder blades squeezed together and down',
      'Keep your feet planted and drive through the floor',
      'Touch the same spot on your chest every rep',
    ],
    mistakes: [
      'Bouncing the bar off your chest',
      'Flaring elbows straight out to 90°',
      'Lifting your hips off the bench',
    ],
  },
  {
    slug: 'incline-barbell-bench-press',
    name: 'Incline Bench Press (Barbell)',
    primary: 'chest',
    secondary: ['shoulders', 'triceps'],
    equipment: 'barbell',
    steps: [
      'Set the bench to about 30°. Lie back with eyes under the bar.',
      'Unrack with a grip slightly wider than shoulder width.',
      'Lower to your upper chest, just below the collarbones.',
      'Press up until your arms are straight over your shoulders.',
    ],
    cues: ['Keep shoulder blades pinned back', 'Bar path ends over your shoulders', 'Control the descent'],
    mistakes: ['Bench too steep (turns it into a shoulder press)', 'Lowering to the mid-chest'],
  },
  {
    slug: 'dumbbell-bench-press',
    name: 'Bench Press (Dumbbell)',
    primary: 'chest',
    secondary: ['triceps', 'shoulders'],
    equipment: 'dumbbell',
    steps: [
      'Sit with dumbbells on your thighs, then lie back and kick them up to chest level.',
      'Start with arms extended above your chest, palms facing your feet.',
      'Lower the dumbbells to the sides of your chest with elbows slightly tucked.',
      'Press back up, bringing the dumbbells close together at the top.',
    ],
    cues: ['Shoulder blades back and down', 'Deep stretch at the bottom, under control', 'Wrists stacked over elbows'],
    mistakes: ['Dropping the dumbbells to the floor while still lying down', 'Cutting the range of motion short'],
  },
  {
    slug: 'incline-dumbbell-press',
    name: 'Incline Press (Dumbbell)',
    primary: 'chest',
    secondary: ['shoulders', 'triceps'],
    equipment: 'dumbbell',
    steps: [
      'Set the bench to 30–45° and kick the dumbbells up to shoulder level.',
      'Press the dumbbells up until your arms are straight over your upper chest.',
      'Lower slowly until the dumbbells are beside your upper chest.',
      'Press back up.',
    ],
    cues: ['Elbows slightly in front of your torso', 'Keep your chest up', 'Smooth, controlled lowering'],
    mistakes: ['Arching hard to turn it into a flat press', 'Clanking the dumbbells together at the top'],
  },
  {
    slug: 'push-up',
    name: 'Push-Up',
    primary: 'chest',
    secondary: ['triceps', 'shoulders', 'abs'],
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Start in a high plank with hands slightly wider than shoulder width.',
      'Brace your core and glutes so your body is a straight line.',
      'Lower until your chest is just above the floor, elbows about 45° from your body.',
      'Push the floor away to return to the top.',
    ],
    cues: ['Body moves as one plank', 'Screw your hands into the floor', 'Full lockout at the top'],
    mistakes: ['Hips sagging or piking up', 'Half reps', 'Head dropping toward the floor'],
  },
  {
    slug: 'cable-fly',
    name: 'Cable Fly',
    primary: 'chest',
    secondary: ['shoulders'],
    equipment: 'cable',
    steps: [
      'Set both pulleys around shoulder height and grab a handle in each hand.',
      'Step forward into a split stance with a slight bend in your elbows.',
      'Bring your hands together in front of your chest in a hugging arc.',
      'Return slowly until you feel a stretch across your chest.',
    ],
    cues: ['Keep the elbow bend fixed', 'Squeeze your chest at the finish', 'Lead with your elbows, not your hands'],
    mistakes: ['Turning it into a press by bending the elbows more', 'Going too heavy and losing the stretch'],
  },
  {
    slug: 'high-to-low-cable-fly',
    name: 'High-to-Low Cable Fly',
    primary: 'chest',
    secondary: ['shoulders'],
    equipment: 'cable',
    steps: [
      'Set both pulleys above head height and grab a handle in each hand.',
      'Step forward into a split stance with a slight bend in your elbows, arms out wide and high.',
      'Sweep your hands down and together in an arc until they meet in front of your hips.',
      'Return slowly until you feel a stretch across your chest.',
    ],
    cues: ['Hands finish around hip height', 'Keep the elbow bend fixed', 'Works the lower chest most'],
    mistakes: ['Pulling down with your lats like a pulldown', 'Bending your elbows more to press', 'Leaning so far forward the cables lose tension'],
  },
  {
    slug: 'low-to-high-cable-fly',
    name: 'Low-to-High Cable Fly',
    primary: 'chest',
    secondary: ['shoulders'],
    equipment: 'cable',
    steps: [
      'Set both pulleys at the bottom and grab a handle in each hand.',
      'Step forward into a split stance with a slight bend in your elbows, arms low and out to the sides.',
      'Sweep your hands up and together in an arc until they meet at about chin height.',
      'Return slowly until you feel a stretch across your chest.',
    ],
    cues: ['Palms face up a little', 'Hands finish around chin height', 'Works the upper chest most'],
    mistakes: ['Turning it into a front raise with straight arms', 'Shrugging as the hands come up', 'Going too heavy and swinging'],
  },
  {
    slug: 'machine-chest-press',
    name: 'Chest Press (Machine)',
    primary: 'chest',
    secondary: ['triceps', 'shoulders'],
    equipment: 'machine',
    steps: [
      'Adjust the seat so the handles line up with your mid-chest.',
      'Sit with your back against the pad and grab the handles.',
      'Press forward until your arms are nearly straight.',
      'Return slowly until you feel a stretch in your chest.',
    ],
    cues: ['Shoulder blades against the pad', "Don't let your shoulders roll forward", 'Control the return'],
    mistakes: ['Seat too high or low', 'Letting the stack slam between reps'],
  },
  {
    slug: 'dips',
    name: 'Dips',
    primary: 'chest',
    secondary: ['triceps', 'shoulders'],
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Support yourself on the parallel bars with arms straight.',
      'Lean your torso slightly forward and bend your elbows to lower yourself.',
      'Descend until your shoulders are slightly below your elbows, or as far as is comfortable.',
      'Press back up to straight arms.',
    ],
    cues: ['Shoulders down, away from your ears', 'Slight forward lean for chest', 'Controlled depth'],
    mistakes: ['Dropping too deep and straining the shoulders', 'Swinging the legs for momentum'],
  },
  {
    slug: 'decline-bench-press',
    name: 'Decline Bench Press (Barbell)',
    primary: 'chest',
    secondary: ['triceps'],
    equipment: 'barbell',
    steps: [
      'Hook your feet under the pads and lie back with your eyes under the bar.',
      'Grip slightly wider than shoulder width and unrack with straight arms over your chest.',
      'Lower the bar under control to your lower chest.',
      'Press back up over your chest until your arms are straight.',
    ],
    cues: [
      'Hook your feet in before you unrack',
      'Lower to your lower chest, not your neck',
      'Shoulder blades squeezed together',
    ],
    mistakes: [
      'Letting the bar drift toward your neck',
      'Bouncing the bar off your chest',
      'Unracking without a spotter on heavy sets',
    ],
  },
  {
    slug: 'pec-deck',
    name: 'Pec Deck',
    primary: 'chest',
    equipment: 'machine',
    steps: [
      'Set the seat so the handles are at chest height.',
      'Sit with your back flat on the pad and take the handles with a slight bend in your elbows.',
      'Bring the handles together in front of your chest in a wide arc.',
      'Pause and squeeze, then let them open slowly to a comfortable stretch.',
    ],
    cues: [
      'Slight elbow bend throughout',
      'Pause and squeeze at the middle',
      'Chest up, shoulders down',
    ],
    mistakes: [
      'Pushing with your hands instead of hugging with your arms',
      'Letting the weight yank your arms back too far',
      'Shoulders rolling forward',
    ],
  },
  {
    slug: 'dumbbell-fly',
    name: 'Fly (Dumbbell)',
    primary: 'chest',
    equipment: 'dumbbell',
    steps: [
      'Lie on a flat bench holding the dumbbells above your chest, palms facing each other.',
      'With a slight bend in your elbows, lower the dumbbells out to the sides in a wide arc.',
      'Stop at a comfortable stretch, about level with your chest.',
      'Bring them back up along the same arc until they meet over your chest.',
    ],
    cues: [
      'Wide arc, soft elbows',
      'Stop at a comfortable stretch',
      'Think of hugging a tree',
    ],
    mistakes: [
      'Bending your elbows so it turns into a press',
      'Going too heavy and dropping too deep',
      'Clanging the dumbbells at the top',
    ],
  },
  {
    slug: 'smith-bench-press',
    name: 'Bench Press (Smith Machine)',
    primary: 'chest',
    secondary: ['triceps', 'shoulders'],
    equipment: 'smith',
    steps: [
      'Set the bench so the bar comes down to your lower chest, and set the safety stops just below that.',
      'Lie down, grip slightly wider than shoulder width and twist the bar to unhook it.',
      'Lower the bar under control to your lower chest.',
      'Press back up until your arms are straight, then twist to rehook.',
    ],
    cues: [
      'Set the bench so the bar touches your lower chest',
      'Use the safety stops',
      'Shoulder blades squeezed together',
    ],
    mistakes: [
      'Bench in the wrong spot so the bar lands on your neck or belly',
      'Bouncing off your chest',
      'Forgetting the safety stops',
    ],
  },

  // ───────────── Back ─────────────
  {
    slug: 'deadlift',
    name: 'Deadlift (Barbell)',
    primary: 'glutes',
    secondary: ['hamstrings', 'lower_back', 'upper_back', 'forearms'],
    equipment: 'barbell',
    steps: [
      'Stand with mid-foot under the bar, feet about hip-width apart.',
      'Hinge down and grip the bar just outside your legs.',
      'Bend your knees until your shins touch the bar, then lift your chest and flatten your back.',
      'Push the floor away and stand up, keeping the bar against your legs.',
      'Lower by pushing your hips back first, then bending your knees once the bar passes them.',
    ],
    cues: ['Brace your core hard before each rep', 'Bar stays in contact with your legs', 'Hips and shoulders rise together'],
    mistakes: ['Rounding the lower back', 'Jerking the bar off the floor', 'Leaning back excessively at lockout'],
  },
  {
    slug: 'pull-up',
    name: 'Pull-Up',
    primary: 'lats',
    secondary: ['biceps', 'upper_back'],
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Hang from the bar with an overhand grip slightly wider than shoulder width.',
      'Pull your shoulder blades down, then drive your elbows toward your ribs.',
      'Pull until your chin clears the bar.',
      'Lower under control to a full hang.',
    ],
    cues: ['Chest up toward the bar', 'Elbows down and back', 'Full hang between reps'],
    mistakes: ['Kipping or swinging', 'Half reps that stop short of the bottom'],
  },
  {
    slug: 'chin-up',
    name: 'Chin-Up',
    primary: 'lats',
    secondary: ['biceps', 'upper_back'],
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Hang from the bar with an underhand grip about shoulder width.',
      'Pull your elbows down toward your sides.',
      'Pull until your chin clears the bar.',
      'Lower slowly to a full hang.',
    ],
    cues: ['Squeeze your biceps and lats together', 'Keep your legs still', 'Control the negative'],
    mistakes: ['Craning the neck to get the chin over', 'Swinging'],
  },
  {
    slug: 'lat-pulldown',
    name: 'Lat Pulldown (Cable)',
    primary: 'lats',
    secondary: ['biceps', 'upper_back'],
    equipment: 'cable',
    steps: [
      'Set the knee pad so your thighs are locked in.',
      'Grab the bar slightly wider than shoulder width.',
      'Lean back slightly and pull the bar to your upper chest.',
      'Let the bar rise under control until your arms are straight.',
    ],
    cues: ['Drive your elbows to your back pockets', 'Chest up to meet the bar', 'Full stretch at the top'],
    mistakes: ['Leaning far back and rowing the weight', 'Pulling behind the neck', 'Using momentum'],
  },
  {
    slug: 'close-grip-lat-pulldown',
    name: 'Close-Grip Lat Pulldown (Cable)',
    primary: 'lats',
    secondary: ['biceps', 'upper_back'],
    equipment: 'cable',
    steps: [
      'Clip a V-handle or close neutral-grip bar to the high pulley and set the knee pad so your thighs are locked in.',
      'Take the handle with your palms facing each other and lean back slightly.',
      'Pull the handle to your upper chest, driving your elbows down and into your sides.',
      'Let it rise under control until your arms are straight and your lats are stretched.',
    ],
    cues: ['Elbows down and close to your ribs', 'Chest up to meet the handle', 'Full stretch at the top'],
    mistakes: ['Leaning far back and rowing the weight', 'Cutting the stretch short', 'Shrugging toward your ears'],
  },
  {
    slug: 'barbell-row',
    name: 'Bent Over Row (Barbell)',
    primary: 'upper_back',
    secondary: ['lats', 'rear_delts', 'biceps', 'lower_back'],
    equipment: 'barbell',
    steps: [
      'Hold the bar with an overhand grip, hands just outside your knees.',
      'Hinge at the hips until your torso is roughly 30–45° above the floor, back flat.',
      'Row the bar to your lower ribs.',
      'Lower until your arms are straight, keeping your torso still.',
    ],
    cues: ['Flat back, braced core', 'Pull with your elbows', 'Torso angle stays fixed'],
    mistakes: ['Standing up as you row', 'Rounding the back', 'Jerking the weight'],
  },
  {
    slug: 'dumbbell-row',
    name: 'One-Arm Row (Dumbbell)',
    primary: 'lats',
    secondary: ['upper_back', 'rear_delts', 'biceps'],
    equipment: 'dumbbell',
    steps: [
      'Place one knee and hand on a bench, other foot on the floor.',
      'Hold the dumbbell with your free arm hanging straight down.',
      'Row the dumbbell toward your hip.',
      'Lower until your arm is fully straight.',
    ],
    cues: ['Pull toward your hip, not your armpit', 'Keep your shoulders square', 'Stretch at the bottom'],
    mistakes: ['Twisting the torso to lift more', 'Shrugging the weight up'],
  },
  {
    slug: 'seated-cable-row',
    name: 'Seated Row (Cable)',
    primary: 'upper_back',
    secondary: ['lats', 'rear_delts', 'biceps'],
    equipment: 'cable',
    steps: [
      'Sit with feet on the platform and knees slightly bent.',
      'Grab the handle with arms straight and torso upright.',
      'Row the handle to your stomach, squeezing your shoulder blades together.',
      'Let your arms extend forward under control.',
    ],
    cues: ['Chest tall', 'Squeeze your shoulder blades at the end', 'Keep the torso mostly still'],
    mistakes: ['Rocking back and forth', 'Shrugging toward the ears'],
  },
  {
    slug: 't-bar-row',
    name: 'T-Bar Row',
    primary: 'upper_back',
    secondary: ['lats', 'rear_delts', 'biceps'],
    equipment: 'barbell',
    steps: [
      'Straddle the bar and grab the handle with both hands.',
      'Hinge forward with a flat back and soft knees.',
      'Row the weight to your chest.',
      'Lower until your arms are straight.',
    ],
    cues: ['Chest up, back flat', 'Elbows drive back', 'Controlled lowering'],
    mistakes: ['Using the legs to heave the weight', 'Rounding the back'],
  },
  {
    slug: 'face-pull',
    name: 'Face Pull (Cable)',
    primary: 'rear_delts',
    secondary: ['upper_back', 'traps'],
    equipment: 'cable',
    steps: [
      'Set a rope at upper-chest to face height.',
      'Grab the rope with palms facing each other and step back.',
      'Pull the rope toward your face, separating your hands beside your ears.',
      'Return slowly to straight arms.',
    ],
    cues: ['Elbows high', 'Rotate your hands back at the end', 'Light weight, strict form'],
    mistakes: ['Going too heavy and leaning back', 'Pulling to the chest instead of the face'],
  },
  {
    slug: 'assisted-pull-up',
    name: 'Assisted Pull-Up (Machine)',
    primary: 'lats',
    secondary: ['biceps', 'upper_back'],
    equipment: 'machine',
    steps: [
      'Set the assistance weight. More assistance makes it easier.',
      'Kneel or stand on the pad and grip the handles slightly wider than your shoulders.',
      'Pull your chest up toward the handles, driving your elbows down.',
      'Lower slowly to a full hang with straight arms.',
    ],
    cues: [
      'Log the assistance weight: lower is harder',
      'Full hang at the bottom',
      'Elbows drive down to your sides',
    ],
    mistakes: [
      'Cutting the bottom half of the rep',
      'Swinging or kicking',
      'Shrugging your shoulders to your ears',
    ],
  },
  {
    slug: 'straight-arm-pulldown',
    name: 'Straight-Arm Pulldown (Cable)',
    primary: 'lats',
    equipment: 'cable',
    steps: [
      'Set a straight bar or rope high on the cable and stand facing it, a step back.',
      'Hinge forward slightly and hold the bar with arms nearly straight at head height.',
      'Sweep the bar down in an arc to your thighs, keeping your arms straight.',
      'Let it rise slowly back to head height.',
    ],
    cues: [
      'Arms nearly straight',
      'Sweep the bar to your thighs',
      'Feel it in your lats, not your triceps',
    ],
    mistakes: [
      'Bending your elbows so it becomes a pushdown',
      'Rocking your whole body',
      'Letting the stack slam at the top',
    ],
  },
  {
    slug: 'chest-supported-row',
    name: 'Chest-Supported Row (Dumbbell)',
    primary: 'upper_back',
    secondary: ['lats', 'rear_delts', 'biceps'],
    equipment: 'dumbbell',
    steps: [
      'Set an incline bench to about 30–45° and lie face down with your chest on the pad.',
      'Let the dumbbells hang straight down, palms facing each other.',
      'Row them up toward your hips, squeezing your shoulder blades together.',
      'Lower slowly to a full stretch.',
    ],
    cues: [
      'Chest stays on the pad',
      'Squeeze shoulder blades together',
      'Elbows drive back toward your hips',
    ],
    mistakes: [
      'Lifting your chest off the pad to heave the weight',
      'Shrugging instead of rowing',
      'Cutting the stretch short',
    ],
  },
  {
    slug: 'machine-row',
    name: 'Row (Machine)',
    primary: 'upper_back',
    secondary: ['lats', 'rear_delts', 'biceps'],
    equipment: 'machine',
    steps: [
      'Set the seat so the handles line up with your lower chest.',
      "Sit with your chest against the pad and take the handles at arm's length.",
      'Pull the handles toward you, driving your elbows back.',
      'Pause, then let them go forward slowly until your arms are straight.',
    ],
    cues: [
      'Chest against the pad',
      'Pause at the squeeze',
      'Shoulders down, away from your ears',
    ],
    mistakes: [
      'Leaning back to move the weight',
      'Short, jerky reps',
      'Shrugging the handles up',
    ],
  },
  {
    slug: 'plate-loaded-chest-supported-row',
    name: 'Chest-Supported Row (Plate-Loaded)',
    primary: 'upper_back',
    secondary: ['lats', 'rear_delts', 'biceps'],
    equipment: 'machine',
    steps: [
      'Set the chest pad so the handles are within reach with your arms straight, and load the plates.',
      'Lie or sit with your chest firmly on the pad and take the handles.',
      'Row the handles back, driving your elbows toward your hips and squeezing your shoulder blades together.',
      'Return slowly to a full stretch without letting the plates rest.',
    ],
    cues: ['Chest stays on the pad', 'Squeeze shoulder blades together', 'Control the plates on the way back'],
    mistakes: ['Lifting your chest off the pad to heave the weight', 'Shrugging instead of rowing', 'Letting the plates drop between reps'],
  },
  {
    slug: 'rack-pull',
    name: 'Rack Pull',
    primary: 'lower_back',
    secondary: ['glutes', 'traps', 'upper_back'],
    equipment: 'barbell',
    steps: [
      'Set the bar on the rack pins or blocks, usually just below or above your knees.',
      'Stand with feet hip width, grip just outside your legs, and brace your back flat.',
      'Drive your hips forward and stand up tall with the bar.',
      'Lower it back to the pins under control.',
    ],
    cues: [
      'Same setup as a deadlift',
      'Lock out with your glutes',
      'Bar stays against your legs',
    ],
    mistakes: [
      'Leaning back at the top',
      'Rounding your back to reach the bar',
      'Dropping the bar on the pins',
    ],
  },
  {
    slug: 'back-extension',
    name: 'Back Extension',
    primary: 'lower_back',
    secondary: ['glutes', 'hamstrings'],
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Set the pad just below your hip bones and hook your heels under the foot pads.',
      'Cross your arms over your chest (or hold a plate) and start with your body straight.',
      'Hinge at the hips and lower your chest toward the floor.',
      'Raise back up until your body is in a straight line.',
    ],
    cues: [
      'Hinge at the hips',
      'Squeeze your glutes to come up',
      'Stop when your body is straight',
    ],
    mistakes: [
      'Hyperextending at the top',
      'Pad too high so you bend at the waist',
      'Jerking up with momentum',
    ],
  },
  {
    slug: 'dumbbell-shrug',
    name: 'Shrug (Dumbbell)',
    primary: 'traps',
    equipment: 'dumbbell',
    steps: [
      'Stand tall holding a dumbbell in each hand at your sides.',
      'Lift your shoulders straight up toward your ears.',
      'Pause at the top.',
      'Lower slowly back down.',
    ],
    cues: [
      'Straight up toward your ears',
      'Pause at the top, no rolling',
      'Arms stay straight',
    ],
    mistakes: [
      'Rolling your shoulders in circles',
      'Bending your elbows to curl it up',
      'Bouncing through tiny reps',
    ],
  },

  // ───────────── Shoulders ─────────────
  {
    slug: 'overhead-press',
    name: 'Overhead Press (Barbell)',
    primary: 'shoulders',
    secondary: ['triceps', 'traps'],
    equipment: 'barbell',
    steps: [
      'Hold the bar at your upper chest with a grip just outside shoulder width.',
      'Squeeze your glutes and brace your core.',
      'Press the bar straight up, moving your head back slightly to clear it.',
      'Lock out overhead with the bar over your mid-foot, then lower to your chest.',
    ],
    cues: ['Squeeze glutes so you do not lean back', 'Head through the window at the top', 'Forearms vertical'],
    mistakes: ['Excessive lower-back arch', 'Pressing the bar out in front instead of up'],
  },
  {
    slug: 'seated-dumbbell-press',
    name: 'Shoulder Press (Dumbbell, Seated)',
    primary: 'shoulders',
    secondary: ['triceps'],
    equipment: 'dumbbell',
    steps: [
      'Sit on an upright bench and bring the dumbbells to shoulder height.',
      'Press the dumbbells overhead until your arms are straight.',
      'Lower until the dumbbells are about ear level or slightly below.',
      'Press again.',
    ],
    cues: ['Back against the pad', 'Elbows slightly in front of your body', 'Control the lowering'],
    mistakes: ['Arching off the bench', 'Cutting the range short'],
  },
  {
    slug: 'lateral-raise',
    name: 'Lateral Raise (Dumbbell)',
    primary: 'shoulders',
    equipment: 'dumbbell',
    steps: [
      'Stand holding dumbbells at your sides with a slight bend in the elbows.',
      'Raise your arms out to the sides until they reach shoulder height.',
      'Pause briefly.',
      'Lower slowly.',
    ],
    cues: ['Lead with your elbows', 'Think "out", not "up"', 'No swinging'],
    mistakes: ['Shrugging the weight up with your traps', 'Using momentum from the hips'],
  },
  {
    slug: 'reverse-pec-deck',
    name: 'Rear Delt Fly (Machine)',
    primary: 'rear_delts',
    secondary: ['upper_back'],
    equipment: 'machine',
    steps: [
      'Sit facing the pad and set the handles to the rear-delt position.',
      'Grab the handles with arms straight out in front.',
      'Sweep your arms out and back until they are in line with your body.',
      'Return slowly.',
    ],
    cues: ['Keep a slight elbow bend', 'Chest against the pad', 'Move from the shoulders'],
    mistakes: ['Squeezing the shoulder blades too much (turns it into a row)', 'Going too heavy'],
  },
  {
    slug: 'arnold-press',
    name: 'Arnold Press (Dumbbell)',
    primary: 'shoulders',
    secondary: ['triceps'],
    equipment: 'dumbbell',
    steps: [
      'Sit on an upright bench holding dumbbells at shoulder height, palms facing you.',
      'Press up while rotating your palms to face forward.',
      'Finish with arms straight overhead.',
      'Lower along the same path, turning your palms back to face you.',
    ],
    cues: [
      'Rotate palms out as you press',
      'Smooth, controlled rotation',
      'Back against the pad',
    ],
    mistakes: [
      'Arching your lower back off the bench',
      'Rushing the rotation',
      'Going too heavy to control it',
    ],
  },
  {
    slug: 'machine-shoulder-press',
    name: 'Shoulder Press (Machine)',
    primary: 'shoulders',
    secondary: ['triceps'],
    equipment: 'machine',
    steps: [
      'Set the seat so the handles start around ear height.',
      'Sit with your back against the pad and grip the handles.',
      'Press up until your arms are nearly straight.',
      'Lower slowly back to the start.',
    ],
    cues: [
      'Handles start around ear height',
      "Don't lock out hard",
      'Back against the pad',
    ],
    mistakes: [
      'Seat too low so you start too deep',
      'Arching off the pad',
      'Letting the stack slam between reps',
    ],
  },
  {
    slug: 'cable-lateral-raise',
    name: 'Lateral Raise (Cable)',
    primary: 'shoulders',
    equipment: 'cable',
    steps: [
      'Set the cable at its lowest point and stand side-on to it.',
      'Take the handle in the far hand, so the cable crosses in front of your body.',
      'With a slight bend in your elbow, raise your arm out to the side to shoulder height.',
      'Lower slowly. Do all reps on one side, then switch.',
    ],
    cues: [
      'Cable crosses in front of your body',
      'Raise to shoulder height',
      'Lead with your elbow',
    ],
    mistakes: [
      'Leaning far away to swing it up',
      'Shrugging as you lift',
      'Raising well above shoulder height',
    ],
  },
  {
    slug: 'front-raise',
    name: 'Front Raise (Dumbbell)',
    primary: 'shoulders',
    equipment: 'dumbbell',
    steps: [
      'Stand tall holding dumbbells in front of your thighs.',
      'With a slight bend in your elbows, raise them straight in front of you.',
      'Stop at about eye level.',
      'Lower slowly back down.',
    ],
    cues: [
      'Raise to eye level',
      'No swinging',
      'Ribs down, stand tall',
    ],
    mistakes: [
      'Leaning back to swing the weight',
      'Going too heavy',
      'Dropping the weight on the way down',
    ],
  },

  // ───────────── Arms ─────────────
  {
    slug: 'barbell-curl',
    name: 'Bicep Curl (Barbell)',
    primary: 'biceps',
    secondary: ['forearms'],
    equipment: 'barbell',
    steps: [
      'Stand holding the bar with an underhand, shoulder-width grip.',
      'Keep your elbows at your sides and curl the bar toward your shoulders.',
      'Squeeze at the top.',
      'Lower until your arms are fully straight.',
    ],
    cues: ['Elbows pinned to your sides', 'Full extension at the bottom', 'No hip swing'],
    mistakes: ['Swinging the weight up', 'Elbows drifting forward'],
  },
  {
    slug: 'dumbbell-curl',
    name: 'Bicep Curl (Dumbbell)',
    primary: 'biceps',
    secondary: ['forearms'],
    equipment: 'dumbbell',
    steps: [
      'Stand with dumbbells at your sides, palms forward.',
      'Curl the dumbbells up while keeping your elbows still.',
      'Squeeze at the top.',
      'Lower slowly to straight arms.',
    ],
    cues: ['Control the negative', 'Turn your pinky up slightly at the top', 'Stay tall'],
    mistakes: ['Rocking the torso', 'Partial reps'],
  },
  {
    slug: 'hammer-curl',
    name: 'Hammer Curl (Dumbbell)',
    primary: 'biceps',
    secondary: ['forearms'],
    equipment: 'dumbbell',
    steps: [
      'Hold dumbbells at your sides with palms facing each other.',
      'Curl up while keeping palms facing in.',
      'Squeeze at the top.',
      'Lower under control.',
    ],
    cues: ['Thumbs up the whole time', 'Elbows stay at your sides'],
    mistakes: ['Swinging', 'Letting the elbows drift forward'],
  },
  {
    slug: 'tricep-pushdown',
    name: 'Triceps Pushdown (Cable)',
    primary: 'triceps',
    equipment: 'cable',
    steps: [
      'Attach a bar or rope to a high pulley.',
      'Stand tall with elbows tucked at your sides.',
      'Push down until your arms are fully straight.',
      'Let your forearms rise until your elbows are bent about 90°, then repeat.',
    ],
    cues: ['Only your forearms move', 'Full lockout at the bottom', 'Elbows glued to your sides'],
    mistakes: ['Leaning over the weight', 'Elbows flaring out'],
  },
  {
    slug: 'skull-crusher',
    name: 'Skull Crusher (EZ Bar)',
    primary: 'triceps',
    equipment: 'ez_bar',
    steps: [
      'Lie on a bench holding the EZ bar with arms extended over your chest.',
      'Bend your elbows to lower the bar toward your forehead or just behind your head.',
      'Keep your upper arms still.',
      'Extend your elbows to return to the start.',
    ],
    cues: ['Upper arms angled slightly back', 'Controlled lowering', 'Elbows pointing up, not out'],
    mistakes: ['Elbows flaring wide', 'Turning it into a press'],
  },
  {
    slug: 'overhead-cable-extension',
    name: 'Overhead Triceps Extension (Cable)',
    primary: 'triceps',
    equipment: 'cable',
    steps: [
      'Attach a rope to a low or mid pulley and face away from the machine.',
      'Hold the rope behind your head with elbows pointing forward.',
      'Extend your arms until they are straight overhead.',
      'Return slowly until you feel a deep stretch.',
    ],
    cues: ['Elbows stay in place', 'Deep stretch at the bottom', 'Brace your core'],
    mistakes: ['Elbows flaring', 'Arching the lower back'],
  },
  {
    slug: 'preacher-curl',
    name: 'Preacher Curl (EZ Bar)',
    primary: 'biceps',
    equipment: 'ez_bar',
    steps: [
      'Adjust the seat so your upper arms lie flat on the pad and your armpits are snug at the top.',
      'Hold the EZ bar with an underhand grip, arms nearly straight.',
      'Curl the bar up until your forearms are vertical.',
      'Lower slowly until your arms are almost straight.',
    ],
    cues: [
      'Upper arms flat on the pad',
      "Don't drop the bottom of the rep",
      'Squeeze at the top',
    ],
    mistakes: [
      'Letting the bar drop fast at the bottom',
      'Lifting your elbows off the pad',
      'Cutting the range short',
    ],
  },
  {
    slug: 'incline-dumbbell-curl',
    name: 'Incline Curl (Dumbbell)',
    primary: 'biceps',
    equipment: 'dumbbell',
    steps: [
      'Set a bench to about 45–60° and sit back with a dumbbell in each hand.',
      'Let your arms hang straight down, palms forward.',
      'Curl the dumbbells up without moving your upper arms.',
      'Lower slowly to a full stretch.',
    ],
    cues: [
      'Arms hang straight down',
      'Keep your shoulders back',
      'Elbows stay still',
    ],
    mistakes: [
      'Swinging your elbows forward',
      'Lifting your head and shoulders off the bench',
      'Rushing the lowering',
    ],
  },
  {
    slug: 'cable-curl',
    name: 'Bicep Curl (Cable)',
    primary: 'biceps',
    equipment: 'cable',
    steps: [
      'Set a straight bar or EZ handle at the bottom of the cable and stand facing it.',
      'Hold it with an underhand grip, elbows at your sides.',
      'Curl the bar up toward your shoulders.',
      'Lower slowly until your arms are straight.',
    ],
    cues: [
      'Elbows still',
      'Constant tension',
      'Squeeze at the top',
    ],
    mistakes: [
      'Leaning back to swing it',
      'Elbows drifting forward',
      'Letting the stack slam',
    ],
  },
  {
    slug: 'concentration-curl',
    name: 'Concentration Curl',
    primary: 'biceps',
    equipment: 'dumbbell',
    steps: [
      'Sit on a bench, feet wide, holding a dumbbell in one hand.',
      'Brace the back of that elbow against your inner thigh, arm hanging straight.',
      'Curl the dumbbell up toward your shoulder.',
      'Lower slowly. Do all reps, then switch arms.',
    ],
    cues: [
      'Elbow braced on your inner thigh',
      'Squeeze at the top',
      'Slow on the way down',
    ],
    mistakes: [
      'Using your shoulder to lift',
      'Lifting the elbow off your thigh',
      'Half reps at the bottom',
    ],
  },
  {
    slug: 'close-grip-bench-press',
    name: 'Close-Grip Bench Press',
    primary: 'triceps',
    secondary: ['chest', 'shoulders'],
    equipment: 'barbell',
    steps: [
      'Lie on the bench and grip the bar about shoulder width apart.',
      'Unrack over your shoulders with your elbows tucked.',
      'Lower the bar to your lower chest, elbows close to your sides.',
      'Press back up until your arms are straight.',
    ],
    cues: [
      'Hands about shoulder width',
      'Elbows tucked close',
      'Touch your lower chest',
    ],
    mistakes: [
      'Grip so narrow it hurts your wrists',
      'Flaring your elbows out',
      'Bouncing off your chest',
    ],
  },
  {
    slug: 'dumbbell-overhead-extension',
    name: 'Overhead Triceps Extension (Dumbbell)',
    primary: 'triceps',
    equipment: 'dumbbell',
    steps: [
      'Sit or stand tall holding one dumbbell with both hands under the top plate.',
      'Press it overhead, arms straight.',
      'Lower it behind your head by bending your elbows.',
      'Straighten your arms to lift it back up.',
    ],
    cues: [
      'Hold one dumbbell with both hands',
      'Elbows point forward',
      'Ribs down, no arching',
    ],
    mistakes: [
      'Elbows flaring wide',
      'Arching your lower back',
      'Cutting the stretch short',
    ],
  },
  {
    slug: 'bench-dip',
    name: 'Bench Dip',
    primary: 'triceps',
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Sit on the edge of a bench, hands beside your hips, fingers forward.',
      'Walk your feet out and slide your hips off the bench, arms straight.',
      'Bend your elbows to lower your hips toward the floor.',
      'Stop at about 90° and push back up.',
    ],
    cues: [
      'Hips close to the bench',
      'Stop at about 90° elbows',
      'Shoulders down, chest up',
    ],
    mistakes: [
      'Going so deep your shoulders hurt',
      'Drifting away from the bench',
      'Shrugging your shoulders up',
    ],
  },

  // ───────────── Legs ─────────────
  {
    slug: 'back-squat',
    name: 'Squat (Barbell)',
    primary: 'quads',
    secondary: ['glutes', 'adductors'],
    equipment: 'barbell',
    steps: [
      'Set the bar on your upper back, step out and place feet about shoulder width, toes slightly out.',
      'Take a big breath and brace your core.',
      'Sit down between your hips, knees tracking over your toes.',
      'Descend to at least parallel, or as deep as you can keep a neutral back.',
      'Drive up through your whole foot to stand.',
    ],
    cues: ['Brace before every rep', 'Knees follow your toes', 'Chest up, whole foot planted'],
    mistakes: ['Knees caving inward', 'Heels lifting', 'Rounding the lower back at the bottom'],
  },
  {
    slug: 'front-squat',
    name: 'Front Squat (Barbell)',
    primary: 'quads',
    secondary: ['glutes', 'abs'],
    equipment: 'barbell',
    steps: [
      'Rest the bar on the front of your shoulders with elbows high.',
      'Brace your core and keep your torso upright.',
      'Squat down while keeping your elbows up.',
      'Drive back up to standing.',
    ],
    cues: ['Elbows high the whole time', 'Upright torso', 'Sit straight down'],
    mistakes: ['Elbows dropping, causing the bar to roll forward', 'Leaning forward'],
  },
  {
    slug: 'romanian-deadlift',
    name: 'Romanian Deadlift (Barbell)',
    primary: 'hamstrings',
    secondary: ['glutes', 'lower_back'],
    equipment: 'barbell',
    steps: [
      'Stand tall holding the bar at your thighs with an overhand grip.',
      'With soft knees, push your hips back and slide the bar down your thighs.',
      'Lower until you feel a strong hamstring stretch, usually around mid-shin.',
      'Drive your hips forward to stand back up.',
    ],
    cues: ['Hips back, not down', 'Bar stays close to your legs', 'Flat back throughout'],
    mistakes: ['Squatting the weight down', 'Rounding the back to reach lower'],
  },
  {
    slug: 'leg-press',
    name: 'Leg Press (Machine)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'machine',
    steps: [
      'Sit in the machine with your back flat and feet shoulder width on the platform.',
      'Release the safeties and lower the platform toward your chest.',
      'Go as deep as you can without your lower back lifting off the pad.',
      'Press back up without locking your knees hard.',
    ],
    cues: ['Lower back stays on the pad', 'Knees track over toes', 'Controlled depth'],
    mistakes: ['Lower back rounding off the pad', 'Locking out the knees violently'],
  },
  {
    slug: 'bulgarian-split-squat',
    name: 'Bulgarian Split Squat (Dumbbell)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'dumbbell',
    steps: [
      'Stand a stride in front of a bench and rest the top of your back foot on it.',
      'Hold dumbbells at your sides.',
      'Lower until your back knee nearly touches the floor.',
      'Drive through your front foot to stand.',
    ],
    cues: ['Most weight on the front foot', 'Torso tall or slightly forward', 'Control the bottom'],
    mistakes: ['Front foot too close to the bench', 'Front knee caving in'],
  },
  {
    slug: 'walking-lunge',
    name: 'Walking Lunge (Dumbbell)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'dumbbell',
    steps: [
      'Hold dumbbells at your sides and stand tall.',
      'Step forward and lower until both knees are about 90°.',
      'Drive through the front foot and step the back foot forward into the next lunge.',
      'Count each leg as one rep, or log total steps consistently.',
    ],
    cues: ['Long enough stride', 'Upright torso', 'Front knee over the foot'],
    mistakes: ['Short choppy steps', 'Back knee slamming the floor'],
  },
  {
    slug: 'leg-extension',
    name: 'Leg Extension (Machine)',
    primary: 'quads',
    equipment: 'machine',
    steps: [
      'Adjust the seat so your knees line up with the machine pivot.',
      'Place the pad just above your ankles.',
      'Extend your legs until straight and squeeze your quads.',
      'Lower slowly.',
    ],
    cues: ['Pause at the top', 'Slow lowering', 'Hold the handles to stay seated'],
    mistakes: ['Swinging the weight', 'Pivot misaligned with the knee'],
  },
  {
    slug: 'leg-curl',
    name: 'Leg Curl (Machine)',
    primary: 'hamstrings',
    equipment: 'machine',
    steps: [
      'Adjust the machine so your knees line up with the pivot.',
      'Place the pad just above your heels.',
      'Curl your heels toward your glutes.',
      'Return slowly until your legs are nearly straight.',
    ],
    cues: ['Hips stay down on the pad', 'Squeeze at full contraction', 'Control the return'],
    mistakes: ['Hips lifting', 'Using momentum'],
  },
  {
    slug: 'hip-thrust',
    name: 'Hip Thrust (Barbell)',
    primary: 'glutes',
    secondary: ['hamstrings'],
    equipment: 'barbell',
    steps: [
      'Sit with your upper back against a bench and a padded bar over your hips.',
      'Plant your feet about hip width so your shins are vertical at the top.',
      'Drive through your heels to lift your hips until your body is flat from shoulders to knees.',
      'Squeeze your glutes, then lower under control.',
    ],
    cues: ['Chin tucked, ribs down', 'Shins vertical at the top', 'Squeeze glutes, not lower back'],
    mistakes: ['Hyperextending the lower back at the top', 'Feet too far forward'],
  },
  {
    slug: 'standing-calf-raise',
    name: 'Standing Calf Raise (Machine)',
    primary: 'calves',
    equipment: 'machine',
    steps: [
      'Stand with the balls of your feet on the platform and shoulders under the pads.',
      'Lower your heels for a full stretch.',
      'Rise onto your toes as high as possible.',
      'Pause, then lower slowly.',
    ],
    cues: ['Full stretch at the bottom', 'Pause at the top', 'Knees straight but not locked'],
    mistakes: ['Bouncing', 'Tiny range of motion'],
  },
  {
    slug: 'hack-squat',
    name: 'Hack Squat (Machine)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'machine',
    steps: [
      'Stand on the platform with your back flat on the pad, feet about shoulder width.',
      'Release the safety handles.',
      'Bend your knees and lower under control as deep as you can keep your back on the pad.',
      'Push through your whole foot to stand back up.',
    ],
    cues: [
      'Back flat on the pad',
      'Controlled depth',
      'Knees track over your toes',
    ],
    mistakes: [
      'Heels lifting',
      'Locking your knees hard at the top',
      'Half reps with heavy weight',
    ],
  },
  {
    slug: 'goblet-squat',
    name: 'Goblet Squat (Dumbbell)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'dumbbell',
    steps: [
      'Hold one dumbbell upright at your chest, both hands under the top plate.',
      'Stand with feet a little wider than shoulder width, toes slightly out.',
      'Squat down between your knees, keeping your chest up.',
      'Drive through your whole foot to stand up.',
    ],
    cues: [
      'Hold the dumbbell at your chest',
      'Elbows inside your knees at the bottom',
      'Chest up',
    ],
    mistakes: [
      'Knees caving in',
      'Heels lifting',
      'Rounding forward and dropping the dumbbell away from you',
    ],
  },
  {
    slug: 'smith-squat',
    name: 'Squat (Smith Machine)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'smith',
    steps: [
      'Set the bar at upper chest height and the safety stops just below your bottom position.',
      'Step under the bar so it rests on your upper back, feet slightly in front of it.',
      'Twist to unhook, then squat down under control.',
      'Drive back up to standing and twist to rehook.',
    ],
    cues: [
      'Feet slightly in front of the bar',
      'Set the safety stops',
      'Brace before every rep',
    ],
    mistakes: [
      'Feet directly under the bar so your knees take all the load',
      'Forgetting the safety stops',
      'Cutting depth short',
    ],
  },
  {
    slug: 'sumo-deadlift',
    name: 'Sumo Deadlift (Barbell)',
    primary: 'glutes',
    secondary: ['adductors', 'quads', 'lower_back'],
    equipment: 'barbell',
    steps: [
      'Stand with a wide stance, toes pointed out, shins close to the bar.',
      'Grip the bar inside your knees with straight arms.',
      'Brace, push your knees out and drive the floor away to stand up.',
      'Lower the bar along your legs back to the floor.',
    ],
    cues: [
      'Wide stance, toes out',
      'Push your knees out over your toes',
      'Chest up, back flat',
    ],
    mistakes: [
      'Knees caving in',
      'Hips shooting up first',
      "Stance so wide you can't keep your knees out",
    ],
  },
  {
    slug: 'trap-bar-deadlift',
    name: 'Trap Bar Deadlift',
    primary: 'quads',
    secondary: ['glutes', 'hamstrings', 'lower_back'],
    equipment: 'other',
    steps: [
      'Stand in the middle of the bar, feet hip width.',
      'Bend down and grip the handles at their centre.',
      'Brace your back flat and push the floor away to stand up tall.',
      'Lower the bar back down under control.',
    ],
    cues: [
      'Stand in the middle of the bar',
      'Push the floor away',
      'Back flat, chest up',
    ],
    mistakes: [
      'Standing off-centre so the bar tilts',
      'Rounding your back at the bottom',
      'Leaning back at the top',
    ],
  },
  {
    slug: 'good-morning',
    name: 'Good Morning (Barbell)',
    primary: 'hamstrings',
    secondary: ['lower_back', 'glutes'],
    equipment: 'barbell',
    steps: [
      'Rest a light bar on your upper back, feet hip width, knees soft.',
      'Brace and push your hips back, lowering your chest toward the floor.',
      'Stop when you feel a strong hamstring stretch, about parallel or higher.',
      'Drive your hips forward to stand back up.',
    ],
    cues: [
      'Light weight, flat back',
      'Hips back, soft knees',
      'Bar stays over your mid-foot',
    ],
    mistakes: [
      'Rounding your back',
      'Going too heavy',
      'Bending your knees so it becomes a squat',
    ],
  },
  {
    slug: 'hip-abduction',
    name: 'Hip Abduction (Machine)',
    primary: 'abductors',
    secondary: ['glutes'],
    equipment: 'machine',
    steps: [
      'Sit in the machine with your back against the pad and the pads on the outside of your knees.',
      'Push your knees out against the pads as wide as is comfortable.',
      'Pause at the widest point.',
      'Let them come back together slowly.',
    ],
    cues: [
      'Push out with your knees',
      'Pause at the widest point',
      'Slow on the way back',
    ],
    mistakes: [
      'Letting the weight slam together',
      'Rocking your body',
      'Tiny, fast reps',
    ],
  },
  {
    slug: 'hip-adduction',
    name: 'Hip Adduction (Machine)',
    primary: 'adductors',
    equipment: 'machine',
    steps: [
      'Sit in the machine with your back against the pad and the pads on the inside of your knees.',
      'Set a comfortable starting width.',
      'Squeeze your knees together against the pads.',
      'Let them open slowly back to the start.',
    ],
    cues: [
      'Squeeze together under control',
      'Comfortable starting stretch',
      'Pause when the pads meet',
    ],
    mistakes: [
      'Starting too wide and straining your groin',
      'Letting the weight snap open',
      'Rocking your hips',
    ],
  },
  {
    slug: 'seated-calf-raise',
    name: 'Seated Calf Raise (Machine)',
    primary: 'calves',
    equipment: 'machine',
    steps: [
      'Sit with the balls of your feet on the platform and the pad snug on your lower thighs.',
      'Release the safety and let your heels drop for a full stretch.',
      'Push up onto your toes as high as you can.',
      'Pause, then lower slowly back to the stretch.',
    ],
    cues: [
      'Full stretch at the bottom',
      'Pause at the top',
      'Slow reps, no bouncing',
    ],
    mistakes: [
      'Bouncing at the bottom',
      'Half reps',
      'Going too fast',
    ],
  },
  {
    slug: 'step-up',
    name: 'Step-Up (Dumbbell)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'dumbbell',
    steps: [
      'Hold a dumbbell in each hand and stand facing a box or bench about knee height.',
      'Put one whole foot on the box.',
      'Drive through that foot to step up until you stand tall on the box.',
      'Step back down under control. Do all reps on one leg, then switch.',
    ],
    cues: [
      'Drive through the top foot',
      "Don't push off the bottom leg",
      'Stand tall at the top',
    ],
    mistakes: [
      'Pushing off the floor leg',
      'Box too high',
      'Knee caving in on the way up',
    ],
  },
  {
    slug: 'lying-leg-curl',
    name: 'Lying Leg Curl (Machine)',
    primary: 'hamstrings',
    equipment: 'machine',
    steps: [
      'Lie face down with the pad just above your heels and your knees just off the bench.',
      'Hold the handles and press your hips into the pad.',
      'Curl your heels toward your glutes.',
      'Lower slowly until your legs are almost straight.',
    ],
    cues: [
      'Hips pressed into the pad',
      'Slow lowering',
      'Squeeze at the top',
    ],
    mistakes: [
      'Hips lifting off the pad',
      'Swinging the weight up',
      'Letting it drop on the way down',
    ],
  },

  // ───────────── Single-arm / single-leg ─────────────
  {
    slug: 'single-arm-cable-row',
    name: 'Single-Arm Row (Cable)',
    primary: 'lats',
    secondary: ['upper_back', 'rear_delts', 'biceps'],
    equipment: 'cable',
    steps: [
      'Set a single handle at chest height (or low, seated) and take it in one hand.',
      'Step back so your arm is straight and you feel a stretch in your back.',
      'Pull the handle toward your hip, driving your elbow back.',
      'Let it go forward slowly. Do all reps, then switch sides.',
    ],
    cues: [
      'Reach forward for a full stretch',
      'Pull your elbow to your hip',
      "Don't twist your torso to finish",
    ],
    mistakes: [
      'Twisting to move the weight',
      'Shrugging the handle up',
      'Short range of motion',
    ],
  },
  {
    slug: 'single-arm-lat-pulldown',
    name: 'Single-Arm Lat Pulldown (Cable)',
    primary: 'lats',
    secondary: ['biceps', 'upper_back'],
    equipment: 'cable',
    steps: [
      'Attach a single handle to a high cable and kneel or sit under it.',
      'Hold the handle with your arm straight overhead.',
      'Pull your elbow down to your side.',
      'Let the handle rise slowly back to a full stretch. Then switch sides.',
    ],
    cues: [
      'Pull your elbow down to your side',
      'Let the shoulder rise at the top for a stretch',
      'Torso stays still',
    ],
    mistakes: [
      'Leaning over to the side to pull',
      'Pulling with your biceps only',
      'Cutting the stretch short',
    ],
  },
  {
    slug: 'single-arm-lateral-raise',
    name: 'Single-Arm Lateral Raise (Dumbbell)',
    primary: 'shoulders',
    equipment: 'dumbbell',
    steps: [
      'Stand side-on to a rack and hold it with your free hand.',
      'Hold the dumbbell at your side with a slight bend in your elbow.',
      'Raise your arm out to the side to shoulder height.',
      'Lower slowly. Do all reps, then switch arms.',
    ],
    cues: [
      'Hold something with your free hand for balance',
      'Raise to shoulder height, no swinging',
      'Lead with your elbow',
    ],
    mistakes: [
      'Swinging your body',
      'Shrugging',
      'Going too heavy',
    ],
  },
  {
    slug: 'single-arm-cable-curl',
    name: 'Single-Arm Curl (Cable)',
    primary: 'biceps',
    equipment: 'cable',
    steps: [
      'Set a single handle at the bottom of the cable and stand facing it.',
      'Hold the handle with an underhand grip, elbow by your side.',
      'Curl the handle up toward your shoulder.',
      'Lower slowly until your arm is straight. Then switch arms.',
    ],
    cues: [
      'Elbow stays by your side',
      'Squeeze at the top',
      'Constant tension',
    ],
    mistakes: [
      'Elbow drifting forward',
      'Twisting your body',
      'Letting the stack slam',
    ],
  },
  {
    slug: 'single-arm-pushdown',
    name: 'Single-Arm Triceps Pushdown (Cable)',
    primary: 'triceps',
    equipment: 'cable',
    steps: [
      'Set a single handle high on the cable and stand facing it.',
      'Hold the handle with your elbow pinned to your side.',
      'Push down until your arm is straight.',
      'Let it rise slowly until your forearm is about parallel to the floor. Then switch arms.',
    ],
    cues: [
      'Elbow pinned to your side',
      'Full lockout at the bottom',
      'Slow on the way up',
    ],
    mistakes: [
      'Elbow drifting forward and back',
      'Leaning over the handle',
      'Short reps',
    ],
  },
  {
    slug: 'single-leg-extension',
    name: 'Single-Leg Extension (Machine)',
    primary: 'quads',
    equipment: 'machine',
    steps: [
      'Set the machine as for two legs: knee in line with the pivot, pad above your ankle.',
      'Put one leg behind the pad and hold the handles.',
      'Straighten that leg until it is fully extended.',
      'Pause, then lower slowly. Do all reps, then switch legs.',
    ],
    cues: [
      'Same seat setup as two legs',
      'Pause at the top',
      'Slow on the way down',
    ],
    mistakes: [
      'Kicking the weight up',
      'Lifting your hips off the seat',
      'Letting it drop',
    ],
  },
  {
    slug: 'single-leg-curl',
    name: 'Single-Leg Curl (Machine)',
    primary: 'hamstrings',
    equipment: 'machine',
    steps: [
      'Set the machine as for two legs and put one leg on the pad.',
      'Keep your hips down on the seat or bench.',
      'Curl your heel toward your glutes.',
      'Lower slowly until your leg is almost straight. Then switch legs.',
    ],
    cues: [
      'Hips stay down on the pad',
      'Slow on the way back',
      'Squeeze at the top',
    ],
    mistakes: [
      'Hips lifting',
      'Swinging the weight',
      'Cutting the stretch short',
    ],
  },
  {
    slug: 'single-leg-press',
    name: 'Single-Leg Press (Machine)',
    primary: 'quads',
    secondary: ['glutes'],
    equipment: 'machine',
    steps: [
      'Sit in the leg press with your back flat and one foot in the middle of the platform.',
      'Release the safeties.',
      'Lower the platform by bending your knee as far as your lower back stays on the pad.',
      'Push through your whole foot to straighten your leg without locking it. Then switch legs.',
    ],
    cues: [
      'Foot in the middle of the platform',
      "Don't let your lower back round at the bottom",
      'Knee tracks over your toes',
    ],
    mistakes: [
      'Going too deep so your hips roll up',
      'Locking your knee hard',
      'Knee caving in',
    ],
  },
  {
    slug: 'single-leg-rdl',
    name: 'Single-Leg Romanian Deadlift (Dumbbell)',
    primary: 'hamstrings',
    secondary: ['glutes', 'lower_back'],
    equipment: 'dumbbell',
    steps: [
      'Stand on one leg, holding a dumbbell in the opposite hand. Hold a rack with the other if needed.',
      'With a soft knee, hinge forward and let your free leg float back.',
      'Lower until you feel a strong hamstring stretch, back flat.',
      'Drive your hips forward to stand tall. Do all reps, then switch.',
    ],
    cues: [
      'Hips stay square to the floor',
      'Hold something for balance if needed',
      'Back flat, long spine',
    ],
    mistakes: [
      'Opening your hips to the side',
      'Rounding your back to reach lower',
      'Locking the standing knee',
    ],
  },
  {
    slug: 'single-leg-calf-raise',
    name: 'Single-Leg Calf Raise (Dumbbell)',
    primary: 'calves',
    equipment: 'dumbbell',
    steps: [
      'Stand on a step on the ball of one foot, holding a dumbbell in the same-side hand.',
      'Hold a rail with your free hand for balance.',
      'Let your heel drop for a full stretch, then rise up onto your toes.',
      'Pause at the top and lower slowly. Then switch legs.',
    ],
    cues: [
      'Full stretch at the bottom',
      'Hold a rail for balance',
      'Pause at the top',
    ],
    mistakes: [
      'Bouncing',
      'Bending your knee to help',
      'Half reps',
    ],
  },

  // ───────────── Machine, Smith and other equipment options ─────────────
  // Equipment swaps for movements above (see MOVEMENTS). No figures yet: backlog.

  // Chest
  {
    slug: 'machine-incline-press',
    name: 'Incline Press (Machine)',
    primary: 'chest',
    secondary: ['shoulders', 'triceps'],
    equipment: 'machine',
    steps: [
      'Adjust the seat so the handles line up with your upper chest.',
      'Sit with your back against the pad and grab the handles.',
      'Press up and forward until your arms are nearly straight.',
      'Return slowly until you feel a stretch across your upper chest.',
    ],
    cues: ['Shoulder blades against the pad', 'Handles start at upper-chest height', 'Control the return'],
    mistakes: ['Seat so low the handles start at your shoulders', 'Shoulders rolling forward at the top', 'Letting the stack slam between reps'],
  },
  {
    slug: 'smith-incline-press',
    name: 'Incline Bench Press (Smith Machine)',
    primary: 'chest',
    secondary: ['shoulders', 'triceps'],
    equipment: 'smith',
    steps: [
      'Set an incline bench to about 30° under the bar so it comes down to your upper chest. Set the safety stops just below that.',
      'Lie back, grip slightly wider than shoulder width and twist the bar to unhook it.',
      'Lower the bar under control to just below your collarbones.',
      'Press up until your arms are straight, then twist to rehook.',
    ],
    cues: ['Bar lands just below the collarbones', 'Use the safety stops', 'Shoulder blades pinned back'],
    mistakes: ['Bench too steep (turns it into a shoulder press)', 'Bench in the wrong spot so the bar lands on your neck', 'Bouncing off your chest'],
  },

  // Back
  {
    slug: 'machine-pullover',
    name: 'Pullover (Machine)',
    primary: 'lats',
    equipment: 'machine',
    steps: [
      'Set the seat so your shoulders line up with the machine\'s pivot.',
      'Sit with your back against the pad and place your upper arms or elbows on the pads.',
      'Sweep your arms down in an arc until the bar reaches your stomach.',
      'Let it rise slowly until you feel a stretch along your sides.',
    ],
    cues: ['Drive with your elbows', 'Back stays on the pad', 'Full stretch at the top'],
    mistakes: ['Pushing with your hands so your arms do the work', 'Arching off the pad', 'Cutting the stretch short'],
  },
  {
    slug: 'cable-rear-delt-fly',
    name: 'Rear Delt Fly (Cable)',
    primary: 'rear_delts',
    secondary: ['upper_back'],
    equipment: 'cable',
    steps: [
      'Set one pulley at about shoulder height with a single handle, and stand side-on to the stack.',
      'Take the handle with the hand farthest from the stack, so the cable runs across your body.',
      'Sweep that arm out and back until it is in line with your shoulder.',
      'Return slowly across your body, then switch sides.',
    ],
    cues: ['Keep a slight elbow bend', 'Move from the shoulder, not the wrist', 'Light weight, strict form'],
    mistakes: ['Bending your elbow so it becomes a row', 'Twisting your torso to move more weight', 'Swinging the arm'],
  },
  {
    slug: 'machine-lat-pulldown',
    name: 'Lat Pulldown (Machine)',
    primary: 'lats',
    secondary: ['biceps', 'upper_back'],
    equipment: 'machine',
    steps: [
      'Set the seat and thigh pad so your legs are locked in and you can just reach the handles.',
      'Grab the handles with arms straight overhead.',
      'Pull the handles down toward your upper chest, driving your elbows down and back.',
      'Let the handles rise slowly until your arms are straight again.',
    ],
    cues: ['Lead with your elbows', 'Chest up, slight lean back', 'Full stretch at the top'],
    mistakes: ['Swinging your body to move the weight', 'Stopping short of a full stretch', 'Shrugging your shoulders up to your ears'],
  },
  {
    slug: 'barbell-shrug',
    name: 'Shrug (Barbell)',
    primary: 'traps',
    equipment: 'barbell',
    steps: [
      'Stand tall holding a barbell in front of your thighs, hands just outside your hips.',
      'Lift your shoulders straight up toward your ears.',
      'Pause at the top.',
      'Lower slowly back down.',
    ],
    cues: ['Straight up toward your ears', 'Pause at the top, no rolling', 'Arms stay straight'],
    mistakes: ['Rolling your shoulders in circles', 'Bending your elbows to curl it up', 'Leaning back to heave the bar'],
  },
  {
    slug: 'smith-shrug',
    name: 'Shrug (Smith Machine)',
    primary: 'traps',
    equipment: 'smith',
    steps: [
      'Set the bar at mid-thigh height and stand close to it.',
      'Grip just outside your hips and twist the bar to unhook it.',
      'Lift your shoulders straight up toward your ears and pause.',
      'Lower slowly, then twist to rehook after the last rep.',
    ],
    cues: ['Straight up toward your ears', 'Pause at the top', 'Stand tall, arms straight'],
    mistakes: ['Rolling your shoulders in circles', 'Standing too far from the bar', 'Bouncing through tiny reps'],
  },
  {
    slug: 'machine-shrug',
    name: 'Shrug (Machine)',
    primary: 'traps',
    equipment: 'machine',
    steps: [
      'Set the pads or handles so you start with your arms straight and shoulders relaxed down.',
      'Grip the handles and stand or sit tall.',
      'Lift your shoulders straight up toward your ears and pause.',
      'Lower slowly back down.',
    ],
    cues: ['Straight up toward your ears', 'Pause at the top', 'Arms stay straight'],
    mistakes: ['Rolling your shoulders in circles', 'Bending your elbows', 'Bouncing through tiny reps'],
  },

  // Shoulders
  {
    slug: 'smith-overhead-press',
    name: 'Shoulder Press (Smith Machine)',
    primary: 'shoulders',
    secondary: ['triceps'],
    equipment: 'smith',
    steps: [
      'Set a bench upright under the bar so it comes down in front of your face to about chin height. Set the safety stops there.',
      'Sit with your back against the pad, grip just wider than shoulder width and twist the bar to unhook it.',
      'Lower the bar under control to about chin height.',
      'Press up until your arms are straight, then twist to rehook.',
    ],
    cues: ['Bar passes in front of your face', 'Back against the pad', 'Use the safety stops'],
    mistakes: ['Bench in the wrong spot so the bar hits your nose or forehead', 'Arching off the pad', 'Lowering behind your neck'],
  },
  {
    slug: 'machine-lateral-raise',
    name: 'Lateral Raise (Machine)',
    primary: 'shoulders',
    equipment: 'machine',
    steps: [
      "Set the seat so your shoulders line up with the machine's pivot points.",
      'Sit with your chest against the pad and the arm pads on the outside of your elbows or forearms.',
      'Raise your arms out to the sides until they are about shoulder height.',
      'Lower slowly back to the start.',
    ],
    cues: ['Shoulders level with the pivots', 'Lead with your elbows', 'Stop at shoulder height'],
    mistakes: ['Seat too high or low so the pads drag', 'Shrugging the weight up', 'Letting the stack slam between reps'],
  },
  {
    slug: 'reverse-dumbbell-fly',
    name: 'Rear Delt Fly (Dumbbell)',
    primary: 'rear_delts',
    secondary: ['upper_back'],
    equipment: 'dumbbell',
    steps: [
      'Hold a dumbbell in each hand and hinge forward until your chest is nearly level with the floor, or lie chest-down on an incline bench.',
      'Let the dumbbells hang under your shoulders with a slight bend in your elbows.',
      'Raise your arms out to the sides until they are level with your body.',
      'Lower slowly back down.',
    ],
    cues: ['Elbows slightly bent and fixed', 'Lead with the backs of your hands', 'Light weight, slow reps'],
    mistakes: ['Standing up as you lift', 'Squeezing the shoulder blades instead of moving the arms', 'Going too heavy and swinging'],
  },

  // Arms
  {
    slug: 'machine-curl',
    name: 'Bicep Curl (Machine)',
    primary: 'biceps',
    equipment: 'machine',
    steps: [
      'Set the seat so the backs of your upper arms rest flat on the pad and your elbows line up with the pivot.',
      'Grab the handles with arms nearly straight.',
      'Curl the handles up toward your shoulders.',
      'Lower slowly until your arms are nearly straight again.',
    ],
    cues: ['Elbows in line with the pivot', 'Upper arms stay on the pad', 'Full stretch at the bottom'],
    mistakes: ['Seat set so your elbows sit off the pivot', 'Lifting your elbows off the pad', 'Cutting the bottom of the rep short'],
  },
  {
    slug: 'machine-preacher-curl',
    name: 'Preacher Curl (Machine)',
    primary: 'biceps',
    equipment: 'machine',
    steps: [
      'Set the seat so your armpits are snug against the top of the pad.',
      'Grab the handles with your upper arms flat on the pad.',
      'Curl the handles up toward your shoulders.',
      'Lower slowly until your arms are nearly straight.',
    ],
    cues: ['Armpits snug on the pad', 'Upper arms stay down', 'Slow on the way down'],
    mistakes: ['Lifting your elbows off the pad', 'Dropping the weight fast at the bottom', 'Seat too low'],
  },
  {
    slug: 'dumbbell-preacher-curl',
    name: 'Preacher Curl (Dumbbell)',
    primary: 'biceps',
    equipment: 'dumbbell',
    steps: [
      'Sit at a preacher bench with one arm over the pad, the back of your upper arm flat on it.',
      'Hold a dumbbell with your arm nearly straight, palm up.',
      'Curl the dumbbell up toward your shoulder.',
      'Lower slowly until your arm is nearly straight. Finish the set, then switch arms.',
    ],
    cues: ['Upper arm stays flat on the pad', 'Palm up the whole time', 'Slow on the way down'],
    mistakes: ['Lifting your elbow off the pad', 'Letting the dumbbell drop at the bottom', 'Twisting your torso to help'],
  },
  {
    slug: 'machine-triceps-extension',
    name: 'Triceps Extension (Machine)',
    primary: 'triceps',
    equipment: 'machine',
    steps: [
      'Set the seat so your elbows line up with the pivot and the backs of your upper arms rest on the pad.',
      'Grab the handles with elbows bent.',
      'Straighten your arms to push the handles down and away.',
      'Return slowly until your elbows are fully bent.',
    ],
    cues: ['Elbows in line with the pivot', 'Upper arms stay on the pad', 'Squeeze at the bottom'],
    mistakes: ['Elbows drifting off the pad', 'Leaning forward to push with your body', 'Letting the stack slam between reps'],
  },
  {
    slug: 'seated-dip-machine',
    name: 'Seated Dip (Machine)',
    primary: 'triceps',
    secondary: ['chest', 'shoulders'],
    equipment: 'machine',
    steps: [
      'Set the seat so the handles start a little below chest height with your elbows bent.',
      'Sit tall with your back against the pad and grip the handles.',
      'Push the handles down until your arms are straight.',
      'Let them rise slowly back to the start.',
    ],
    cues: ['Elbows point back, not out', 'Shoulders down, away from your ears', 'Stay tall in the seat'],
    mistakes: ['Shrugging up at the start of each rep', 'Flaring your elbows out wide', 'Rising off the seat to push'],
  },
  {
    slug: 'assisted-dip',
    name: 'Assisted Dip (Machine)',
    primary: 'chest',
    secondary: ['triceps', 'shoulders'],
    equipment: 'machine',
    steps: [
      'Choose the assistance weight: more weight makes it easier.',
      'Kneel or stand on the platform and grip the dip handles with your arms straight.',
      'Lower yourself until your upper arms are about level with the floor.',
      'Push back up until your arms are straight.',
    ],
    cues: ['Lean slightly forward for more chest', 'Shoulders down, away from your ears', 'Control the bottom'],
    mistakes: ['Going so deep your shoulders hurt', 'Bouncing out of the bottom', 'Typing the assistance as if it were added weight'],
  },

  // Legs
  {
    slug: 'machine-hip-thrust',
    name: 'Hip Thrust (Machine)',
    primary: 'glutes',
    secondary: ['hamstrings'],
    equipment: 'machine',
    steps: [
      'Sit with your upper back against the pad and the hip pad or belt across your hips.',
      'Place your feet flat, about hip width, so your shins are vertical at the top.',
      'Drive through your heels to lift your hips until your body is straight from shoulders to knees.',
      'Squeeze your glutes, then lower slowly.',
    ],
    cues: ['Chin tucked, ribs down', 'Shins vertical at the top', 'Squeeze and pause at the top'],
    mistakes: ['Arching your lower back instead of extending your hips', 'Feet too far out (turns it into a hamstring move)', 'Rushing the top'],
  },
  {
    slug: 'smith-hip-thrust',
    name: 'Hip Thrust (Smith Machine)',
    primary: 'glutes',
    secondary: ['hamstrings'],
    equipment: 'smith',
    steps: [
      'Sit on the floor with your upper back against a bench placed across the Smith machine, with the bar over your hips. Use a pad.',
      'Twist the bar to unhook it, feet flat about hip width.',
      'Drive through your heels to lift your hips until your body is straight from shoulders to knees.',
      'Squeeze your glutes, lower slowly, and rehook after the last rep.',
    ],
    cues: ['Bar pad across your hip crease', 'Shins vertical at the top', 'Squeeze and pause at the top'],
    mistakes: ['Arching your lower back instead of extending your hips', 'Bench too far from the bar path', 'Skipping the pad'],
  },
  {
    slug: 'dumbbell-romanian-deadlift',
    name: 'Romanian Deadlift (Dumbbell)',
    primary: 'hamstrings',
    secondary: ['glutes', 'lower_back'],
    equipment: 'dumbbell',
    steps: [
      'Stand tall with a dumbbell in each hand in front of your thighs.',
      'With a slight bend in your knees, push your hips back and lower the dumbbells along your legs.',
      'Go down until you feel a strong stretch in your hamstrings, usually around mid-shin.',
      'Drive your hips forward to stand back up.',
    ],
    cues: ['Hips back, not down', 'Dumbbells stay close to your legs', 'Flat back the whole time'],
    mistakes: ['Rounding your back to reach lower', 'Bending your knees into a squat', 'Letting the dumbbells drift forward'],
  },
  {
    slug: 'smith-romanian-deadlift',
    name: 'Romanian Deadlift (Smith Machine)',
    primary: 'hamstrings',
    secondary: ['glutes', 'lower_back'],
    equipment: 'smith',
    steps: [
      'Set the bar at mid-thigh height and set the safety stops around mid-shin.',
      'Stand close, grip just outside your legs and twist the bar to unhook it.',
      'With a slight bend in your knees, push your hips back and lower the bar along your legs.',
      'Stop at a strong hamstring stretch, then drive your hips forward to stand up.',
    ],
    cues: ['Hips back, not down', 'Stand close so the bar stays near your legs', 'Flat back the whole time'],
    mistakes: ['Rounding your back to reach lower', 'Standing too far from the bar', 'Bending your knees into a squat'],
  },
  {
    slug: 'smith-split-squat',
    name: 'Bulgarian Split Squat (Smith Machine)',
    primary: 'quads',
    secondary: ['glutes', 'adductors'],
    equipment: 'smith',
    steps: [
      'Set a bench behind the Smith machine and the bar at shoulder height. Set the safety stops below your lowest point.',
      'Step under the bar, unhook it, and rest the top of your back foot on the bench with your front foot forward.',
      'Lower straight down until your back knee nearly touches the floor.',
      'Drive through your front foot to stand up. Finish the set, then switch legs.',
    ],
    cues: ['Front foot far enough forward that your heel stays down', 'Straight down, straight up', 'Most of your weight on the front leg'],
    mistakes: ['Front foot too close to the bench', 'Pushing off the back foot', 'Front knee caving inward'],
  },
  {
    slug: 'smith-calf-raise',
    name: 'Calf Raise (Smith Machine)',
    primary: 'calves',
    equipment: 'smith',
    steps: [
      'Put a step or plate under the bar and set the bar on your upper back as for a squat.',
      'Stand with the balls of your feet on the step and your heels hanging off.',
      'Rise onto your toes as high as you can and pause.',
      'Lower slowly until you feel a stretch in your calves.',
    ],
    cues: ['Full stretch at the bottom', 'Pause at the top', 'Knees straight but not locked'],
    mistakes: ['Bouncing out of the bottom', 'Bending your knees to help', 'Tiny half reps'],
  },
  {
    slug: 'leg-press-calf-raise',
    name: 'Calf Raise (Leg Press)',
    primary: 'calves',
    equipment: 'machine',
    steps: [
      'Sit in the leg press and put the balls of your feet on the bottom edge of the platform.',
      'Press the platform up with straight legs, keeping the safety catches in reach.',
      'Push the platform away by pointing your toes as far as you can.',
      'Let it come back slowly until you feel a stretch in your calves.',
    ],
    cues: ['Only your ankles move', 'Full stretch at the bottom', 'Pause at the top'],
    mistakes: ['Bending your knees to move the sled', 'Feet slipping off the edge', 'Bouncing through tiny reps'],
  },

  // Core
  {
    slug: 'machine-crunch',
    name: 'Crunch (Machine)',
    primary: 'abs',
    equipment: 'machine',
    steps: [
      'Set the seat so the pads or handles sit at your chest or over your shoulders.',
      'Sit with your feet hooked under the foot pads if there are any.',
      'Curl your chest down toward your hips by rounding your spine.',
      'Return slowly until your abs are stretched.',
    ],
    cues: ["Round your spine, don't hinge at the hips", 'Exhale as you crunch', 'Slow on the way back'],
    mistakes: ['Pulling with your arms', 'Going too heavy and using your hips', 'Letting the stack slam between reps'],
  },
  {
    slug: 'rotary-torso-machine',
    name: 'Rotary Torso (Machine)',
    primary: 'obliques',
    secondary: ['abs'],
    equipment: 'machine',
    steps: [
      'Set the seat and range stop so you start with your torso turned slightly to one side, and sit with your hips firmly against the pad.',
      'Hold the handles or brace your arms against the pads, knees against the leg pads.',
      'Rotate your torso to the other side using your obliques, keeping your hips still.',
      'Return slowly under control. Count each side as one rep, or do all the reps on one side, then switch.',
    ],
    cues: ['Turn from your ribs, not your arms', 'Hips stay still', 'Slow on the way back'],
    mistakes: ['Using momentum', 'Going too heavy and twisting your lower back', 'Letting the stack slam between reps'],
  },

  {
    slug: 'farmers-carry',
    name: "Farmer's Carry (Dumbbell)",
    primary: 'forearms',
    secondary: ['traps', 'abs', 'obliques'],
    equipment: 'dumbbell',
    logType: 'weight_duration',
    steps: [
      'Stand between two heavy dumbbells, hinge down and pick them up with a strong grip, like a deadlift.',
      'Stand tall with the dumbbells at your sides, shoulders back and down.',
      'Walk with short, steady steps, turning carefully at the end of your space, until your grip or posture starts to go.',
      'Set the dumbbells down the same way you picked them up. Log the weight in one hand and how long you walked.',
    ],
    cues: ['Stand tall, ribs down', 'Crush the handles', 'Short, quick, steady steps'],
    mistakes: ['Leaning to one side or forward', 'Shrugging your shoulders up to your ears', 'Picking the weights up with a rounded back'],
  },
  {
    slug: 'kettlebell-farmers-carry',
    name: "Farmer's Carry (Kettlebell)",
    primary: 'forearms',
    secondary: ['traps', 'abs', 'obliques'],
    equipment: 'kettlebell',
    logType: 'weight_duration',
    steps: [
      'Stand between two kettlebells, hinge down and grip each handle in the middle.',
      'Stand up tall with the kettlebells at your sides, shoulders back and down.',
      'Walk with short, steady steps, turning carefully at the end of your space, until your grip or posture starts to go.',
      'Set the kettlebells down the same way you picked them up. Log the weight of one kettlebell and how long you walked.',
    ],
    cues: ['Grip the middle of the handle', 'Stand tall, ribs down', 'Keep the bells from swinging'],
    mistakes: ['Letting the bells bang against your legs', 'Leaning to one side', 'Shrugging your shoulders up'],
  },
  {
    slug: 'sandbag-carry',
    name: 'Sandbag Carry (Bear Hug)',
    primary: 'upper_back',
    secondary: ['abs', 'forearms', 'glutes', 'quads'],
    equipment: 'sandbag',
    logType: 'weight_duration',
    steps: [
      'Squat down to the sandbag, wrap your arms around it and lift it to your chest.',
      'Hug it tight against your chest and stand tall.',
      'Walk with short, steady steps, turning carefully at the end of your space, until your hold or posture starts to go.',
      'Lower the bag by squatting down with it. Log the bag\'s weight and how long you walked.',
    ],
    cues: ['Squeeze the bag hard against your chest', 'Stand tall, don\'t lean back', 'Breathe in short breaths, brace between them'],
    mistakes: ['Leaning far back to balance the bag', 'Letting the bag slide down to your belly', 'Lifting it off the floor with a rounded back'],
  },


  // ───────────── Core ─────────────
  {
    slug: 'plank',
    name: 'Plank',
    primary: 'abs',
    secondary: ['obliques'],
    equipment: 'bodyweight',
    logType: 'duration',
    steps: [
      'Place your forearms on the floor with elbows under your shoulders.',
      'Step your feet back so your body forms a straight line.',
      'Squeeze your glutes and brace your abs.',
      'Hold for time while breathing steadily.',
    ],
    cues: ['Ribs down, glutes tight', 'Straight line from head to heels', 'Breathe, do not hold your breath'],
    mistakes: ['Hips sagging', 'Hips piked high'],
  },
  {
    slug: 'hanging-leg-raise',
    name: 'Hanging Leg Raise',
    primary: 'abs',
    secondary: ['obliques'],
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Hang from a pull-up bar with arms straight.',
      'Brace your core and raise your legs by curling your pelvis up.',
      'Lift until your legs are at least parallel to the floor.',
      'Lower slowly without swinging.',
    ],
    cues: ['Curl your pelvis, not just your legs', 'No swinging', 'Slow on the way down'],
    mistakes: ['Using momentum', 'Only lifting with the hip flexors'],
  },
  {
    slug: 'cable-crunch',
    name: 'Cable Crunch',
    primary: 'abs',
    equipment: 'cable',
    steps: [
      'Kneel facing a high pulley holding a rope beside your head.',
      'Keep your hips still.',
      'Crunch down by curling your ribs toward your pelvis.',
      'Return slowly to the start.',
    ],
    cues: ['Round your spine, not your hips', 'Exhale as you crunch', 'Hips stay stacked over knees'],
    mistakes: ['Sitting back onto your heels', 'Pulling with your arms'],
  },
  {
    slug: 'ab-wheel',
    name: 'Ab Wheel Rollout',
    primary: 'abs',
    equipment: 'other',
    logType: 'bodyweight_reps',
    steps: [
      'Kneel on a mat holding the ab wheel under your shoulders.',
      'Brace your abs and tuck your hips slightly.',
      'Roll the wheel forward slowly as far as you can without your lower back sagging.',
      'Pull back to the start using your abs.',
    ],
    cues: [
      'Ribs down, no sagging hips',
      'Only go as far as you can control',
      'Squeeze your glutes',
    ],
    mistakes: [
      'Letting your lower back arch',
      'Rolling out too far too soon',
      'Pulling back with your hips first',
    ],
  },
  {
    slug: 'russian-twist',
    name: 'Russian Twist',
    primary: 'obliques',
    secondary: ['abs'],
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Sit on the floor with knees bent and lean back slightly, back straight.',
      'Lift your feet off the floor if you can, or keep heels down to make it easier.',
      'Rotate your torso to one side, then the other, hands together (or holding a weight).',
      'Count each side as one rep.',
    ],
    cues: [
      'Rotate your torso, not just your arms',
      'Count each side as one rep',
      'Chest up, back straight',
    ],
    mistakes: [
      'Rounding your back',
      'Swinging only your arms',
      'Going fast and sloppy',
    ],
  },
  {
    slug: 'side-plank',
    name: 'Side Plank',
    primary: 'obliques',
    secondary: ['abs'],
    equipment: 'bodyweight',
    logType: 'duration',
    steps: [
      'Lie on your side with your elbow under your shoulder and legs stacked.',
      'Lift your hips so your body forms a straight line from head to feet.',
      'Hold, breathing steadily.',
      'Lower and switch sides. Log one side per set.',
    ],
    cues: [
      'Hips high',
      'Log one side per set',
      'Elbow under your shoulder',
    ],
    mistakes: [
      'Hips sagging',
      'Rolling forward or back',
      'Holding your breath',
    ],
  },
  {
    slug: 'dead-bug',
    name: 'Dead Bug',
    primary: 'abs',
    equipment: 'bodyweight',
    logType: 'bodyweight_reps',
    steps: [
      'Lie on your back with arms straight up and knees bent at 90° over your hips.',
      'Press your lower back into the floor.',
      'Slowly lower one arm overhead and the opposite leg toward the floor.',
      'Bring them back and repeat on the other side.',
    ],
    cues: [
      'Lower back pressed to the floor',
      'Slow, opposite arm and leg',
      'Breathe out as you reach',
    ],
    mistakes: [
      'Lower back arching off the floor',
      'Moving too fast',
      'Same-side arm and leg',
    ],
  },

  // ───────────── Cardio ─────────────
  {
    slug: 'treadmill-run',
    name: 'Running (Treadmill)',
    primary: 'cardio',
    equipment: 'cardio_machine',
    logType: 'distance_duration',
    steps: [
      'Start the belt at a walk and step on from the side rails.',
      'Raise the speed to an easy running pace you could hold a conversation at.',
      'Set the incline you want (1% roughly matches outdoor running).',
      'Slow to a walk for a few minutes to cool down before stopping.',
    ],
    cues: [
      '1% incline roughly matches outdoor running',
      'Run tall, relaxed shoulders',
      'Short, quick steps',
    ],
    mistakes: [
      'Holding the rails',
      'Overstriding and landing hard on your heels',
      'Starting too fast',
    ],
  },
  {
    slug: 'outdoor-run',
    name: 'Running (Outdoor)',
    primary: 'cardio',
    equipment: 'other',
    logType: 'distance_duration',
    steps: [
      'Warm up with 5 minutes of walking or very easy jogging.',
      'Run at a pace you could hold a conversation at for most runs.',
      'Keep your stride short and land under your hips.',
      'Walk for a few minutes at the end to cool down.',
    ],
    cues: [
      'Easy pace most of the time',
      'Run tall, relaxed shoulders',
      'Short, quick steps',
    ],
    mistakes: [
      'Every run at full effort',
      'Adding distance too fast (more than about 10% a week)',
      'Overstriding',
    ],
  },
  {
    slug: 'incline-walk',
    name: 'Incline Walk (Treadmill)',
    primary: 'cardio',
    secondary: ['glutes', 'calves'],
    equipment: 'cardio_machine',
    logType: 'distance_duration',
    steps: [
      'Start the belt at a slow walk.',
      'Raise the incline gradually (10–15% is common) and set a brisk walking speed.',
      'Walk tall with your arms swinging naturally.',
      'Lower the incline and speed for a few minutes to cool down.',
    ],
    cues: [
      "Don't hold the rails",
      'Walk tall, lean slightly into the hill',
      'Push through your whole foot',
    ],
    mistakes: [
      'Hanging on the rails, which takes away most of the work',
      'Speed too high so you have to hold on',
      'Leaning far back',
    ],
  },
  {
    slug: 'stationary-bike',
    name: 'Cycling (Stationary)',
    primary: 'cardio',
    secondary: ['quads'],
    equipment: 'cardio_machine',
    logType: 'distance_duration',
    steps: [
      'Set the seat so your knee is slightly bent at the bottom of the pedal stroke.',
      'Start pedalling at low resistance for a few minutes.',
      'Raise the resistance to the effort you want.',
      'Ease off for a few minutes at the end to cool down.',
    ],
    cues: [
      'Slight knee bend at the bottom',
      'Smooth, round pedal strokes',
      'Relaxed upper body',
    ],
    mistakes: [
      'Seat too low, which strains your knees',
      'Bouncing in the saddle at low resistance',
      'Gripping the bars hard',
    ],
  },
  {
    slug: 'rowing-machine',
    name: 'Rowing Machine',
    primary: 'cardio',
    secondary: ['upper_back', 'quads'],
    equipment: 'cardio_machine',
    logType: 'distance_duration',
    steps: [
      'Strap your feet in so the strap crosses the widest part of your foot. Set the damper around 3–5.',
      'Start at the catch: knees bent, shins vertical, arms straight, leaning slightly forward.',
      'Drive with your legs, then lean back slightly, then pull the handle to your lower ribs.',
      'Return in reverse: arms, then lean forward, then bend your knees.',
    ],
    cues: [
      'Legs, then back, then arms',
      'Reverse on the return',
      'Most of the power comes from your legs',
    ],
    mistakes: [
      'Pulling with your arms first',
      "Damper on 10, which isn't harder rowing, just slower",
      'Rushing the return',
    ],
  },
  {
    slug: 'stair-climber',
    name: 'Stair Climber',
    primary: 'cardio',
    secondary: ['glutes', 'quads'],
    equipment: 'cardio_machine',
    logType: 'duration',
    steps: [
      'Step on and hold the rails lightly to start.',
      'Set a level you can keep a steady rhythm at.',
      'Step through your whole foot, standing tall.',
      'Lower the level for a few minutes to cool down.',
    ],
    cues: [
      'Stand tall, light grip on the rails',
      'Whole foot on each step',
      'Steady rhythm',
    ],
    mistakes: [
      'Leaning on the rails with your full weight',
      'Tiny steps on your toes',
      'Hunching over',
    ],
  },
  {
    slug: 'elliptical',
    name: 'Elliptical',
    primary: 'cardio',
    equipment: 'cardio_machine',
    logType: 'distance_duration',
    steps: [
      'Step onto the pedals and hold the handles.',
      'Start striding at low resistance for a few minutes.',
      'Raise the resistance to the effort you want, pushing and pulling with your arms.',
      'Ease off for a few minutes at the end.',
    ],
    cues: [
      'Stand tall',
      'Push through your heels',
      'Use your arms as well as your legs',
    ],
    mistakes: [
      'Leaning on the handles',
      'Resistance so low you just spin',
      'Staying on your toes',
    ],
  },
  {
    slug: 'jump-rope',
    name: 'Jump Rope',
    primary: 'cardio',
    secondary: ['calves'],
    equipment: 'other',
    logType: 'duration',
    steps: [
      'Stand on the middle of the rope: the handles should reach about your armpits.',
      'Hold the handles at hip height, elbows close to your sides.',
      'Turn the rope with your wrists and jump just high enough to clear it.',
      'Land softly on the balls of your feet.',
    ],
    cues: [
      'Turn with your wrists, not your arms',
      'Small, quick jumps',
      'Land softly',
    ],
    mistakes: [
      'Jumping too high',
      'Big arm circles',
      'Landing flat-footed',
    ],
  },
  {
    slug: 'outdoor-walk',
    name: 'Walking (Outdoor)',
    primary: 'cardio',
    secondary: ['calves'],
    equipment: 'other',
    logType: 'distance_duration',
    steps: [
      'Start at an easy pace for the first few minutes.',
      'Pick up to a brisk pace: breathing harder, but you can still talk.',
      'Walk tall with your arms swinging naturally.',
      'Slow down for the last few minutes.',
    ],
    cues: [
      'Brisk enough that talking takes a little effort',
      'Walk tall',
      'Comfortable shoes',
    ],
    mistakes: [
      'Looking down at your phone the whole way',
      'Overstriding',
      'Ignoring sore feet or shins',
    ],
  },
  {
    slug: 'outdoor-cycle',
    name: 'Cycling (Outdoor)',
    primary: 'cardio',
    secondary: ['quads'],
    equipment: 'other',
    logType: 'distance_duration',
    steps: [
      'Check your tyres and brakes, and wear a helmet.',
      'Set the saddle so your knee is slightly bent at the bottom of the pedal stroke.',
      'Start in an easy gear and spin for a few minutes.',
      'Change gears to keep a steady cadence on hills.',
    ],
    cues: [
      'Steady cadence, shift gears early',
      'Relaxed grip and shoulders',
      'Saddle at the right height',
    ],
    mistakes: [
      'Saddle too low',
      'Grinding a big gear uphill',
      'Riding without lights in low light',
    ],
  },
  {
    slug: 'swimming',
    name: 'Swimming',
    primary: 'cardio',
    secondary: ['lats', 'shoulders'],
    equipment: 'other',
    logType: 'distance_duration',
    steps: [
      'Warm up with a few easy lengths.',
      'Swim at a steady pace, breathing in a regular rhythm.',
      'Rest at the wall between sets as needed.',
      'Finish with a few easy lengths.',
    ],
    cues: [
      'Long, relaxed strokes',
      'Breathe out underwater',
      'Head in line with your spine',
    ],
    mistakes: [
      'Holding your breath',
      'Lifting your head to breathe, which sinks your legs',
      'Going all out on the first length',
    ],
  },
  {
    slug: 'hiking',
    name: 'Hiking',
    primary: 'cardio',
    secondary: ['glutes', 'calves'],
    equipment: 'other',
    logType: 'distance_duration',
    steps: [
      'Pick a route that suits your fitness and check the weather.',
      'Start slow for the first 10–15 minutes.',
      'Shorten your steps on climbs and keep a steady breathing rhythm.',
      'Take care on descents: small steps, knees soft.',
    ],
    cues: [
      'Short steps uphill',
      'Soft knees downhill',
      'Drink and eat on longer hikes',
    ],
    mistakes: [
      'Starting too fast',
      'Locking your knees on descents',
      'Not carrying water',
    ],
  },
  {
    slug: 'ski-erg',
    name: 'Ski Erg',
    primary: 'cardio',
    secondary: ['lats', 'triceps', 'abs'],
    equipment: 'cardio_machine',
    logType: 'distance_duration',
    steps: [
      'Stand facing the machine, feet hip width, and set the damper around 3–5.',
      'Reach up and hold the handles with your arms nearly straight.',
      'Pull down by hinging at the hips and bending your knees slightly, driving the handles past your thighs.',
      'Stand back up and let the handles rise to the start.',
    ],
    cues: [
      'Hinge at the hips, crunch your abs',
      'Arms stay nearly straight',
      'Finish with your hands past your thighs',
    ],
    mistakes: [
      'Pulling with only your arms',
      'Squatting down too low',
      'Rounding your back',
    ],
  },
  {
    slug: 'air-bike',
    name: 'Air Bike',
    primary: 'cardio',
    secondary: ['quads', 'shoulders'],
    equipment: 'cardio_machine',
    logType: 'duration',
    steps: [
      'Set the seat so your knee is slightly bent at the bottom of the pedal stroke.',
      'Hold the moving handles and start pedalling easily.',
      'Push and pull the handles while you pedal. The harder you go, the more resistance you get.',
      'Ease off for a few minutes at the end.',
    ],
    cues: [
      'Arms and legs together',
      'Pace yourself: it gets hard fast',
      'Sit tall',
    ],
    mistakes: [
      'Going all out from the first second',
      'Seat too low',
      'Gripping too hard',
    ],
  },
  {
    slug: 'battle-ropes',
    name: 'Battle Ropes',
    primary: 'cardio',
    secondary: ['shoulders', 'abs'],
    equipment: 'other',
    logType: 'duration',
    steps: [
      'Hold one rope end in each hand, standing in an athletic stance with knees soft.',
      'Make waves by moving your arms up and down, alternating or together.',
      'Keep the waves going all the way to the anchor.',
      'Rest between rounds.',
    ],
    cues: [
      'Athletic stance, knees soft',
      'Power from your hips and core',
      'Waves reach the anchor',
    ],
    mistakes: [
      'Standing up straight with locked knees',
      'Tiny waves that die halfway',
      'Holding your breath',
    ],
  },
  {
    slug: 'sled-push',
    name: 'Sled Push',
    primary: 'cardio',
    secondary: ['quads', 'glutes', 'calves'],
    equipment: 'other',
    logType: 'duration',
    steps: [
      'Load the sled and hold the posts with straight or slightly bent arms.',
      'Lean in so your body is at about 45°.',
      'Drive with short, powerful steps, pushing through the balls of your feet.',
      'Keep your back flat and head neutral.',
    ],
    cues: [
      'Lean in at about 45°',
      'Short, powerful steps',
      'Back flat',
    ],
    mistakes: [
      'Standing too upright',
      'Long, slow strides',
      'Rounding your back',
    ],
  },
  {
    slug: 'burpees',
    name: 'Burpees',
    primary: 'cardio',
    secondary: ['chest', 'quads'],
    equipment: 'bodyweight',
    logType: 'duration',
    steps: [
      'Stand with feet hip width.',
      'Squat down and put your hands on the floor.',
      'Jump or step your feet back into a plank, then back to your hands.',
      'Stand up and finish with a small jump.',
    ],
    cues: [
      'Keep a steady pace',
      'Step back instead of jumping to make it easier',
      'Brace in the plank',
    ],
    mistakes: [
      'Hips sagging in the plank',
      'Landing heavily',
      'Going so fast form falls apart',
    ],
  },
  {
    slug: 'mountain-climbers',
    name: 'Mountain Climbers',
    primary: 'cardio',
    secondary: ['abs', 'shoulders'],
    equipment: 'bodyweight',
    logType: 'duration',
    steps: [
      'Start in a high plank with your hands under your shoulders.',
      'Drive one knee toward your chest.',
      'Switch legs quickly, like running in place.',
      'Keep your hips level with your shoulders.',
    ],
    cues: [
      'Hips level',
      'Hands under your shoulders',
      'Quick feet, steady breathing',
    ],
    mistakes: [
      'Hips piking up',
      'Shoulders drifting behind your hands',
      'Bouncing your hips',
    ],
  },
  {
    slug: 'sprint-intervals',
    name: 'Sprint Intervals',
    primary: 'cardio',
    secondary: ['quads', 'hamstrings', 'glutes'],
    equipment: 'other',
    logType: 'duration',
    steps: [
      'Warm up for 5–10 minutes with easy jogging or cycling.',
      'Sprint hard for a short burst (about 10–30 seconds).',
      'Recover with easy movement for 1–3 minutes.',
      'Repeat for the planned rounds, then cool down.',
    ],
    cues: [
      'Warm up properly first',
      'Hard bursts, easy recoveries',
      'Stop if your form breaks down',
    ],
    mistakes: [
      'Skipping the warm-up',
      'Recoveries too short to sprint hard again',
      'Doing them every day',
    ],
  },
];

/* ───────── Training flags ─────────
 * Kept as lists so they're easy to skim and correct. These are seed-owned: a seed update rewrites
 * them, but the user's own per-exercise overrides (compound_override, unilateral_override) survive.
 */

/** Multi-joint lifts. They get the "compound" scheme and failure window by default. */
export const COMPOUND_SLUGS = new Set<string>([
  'barbell-bench-press', 'incline-barbell-bench-press', 'dumbbell-bench-press', 'incline-dumbbell-press',
  'push-up', 'machine-chest-press', 'dips', 'decline-bench-press', 'smith-bench-press', 'close-grip-bench-press',
  'deadlift', 'rack-pull', 'pull-up', 'chin-up', 'lat-pulldown', 'assisted-pull-up', 'barbell-row', 'dumbbell-row',
  'seated-cable-row', 't-bar-row', 'chest-supported-row', 'machine-row', 'single-arm-cable-row', 'single-arm-lat-pulldown',
  'overhead-press', 'seated-dumbbell-press', 'arnold-press', 'machine-shoulder-press',
  'back-squat', 'front-squat', 'smith-squat', 'hack-squat', 'goblet-squat', 'leg-press', 'single-leg-press',
  'romanian-deadlift', 'single-leg-rdl', 'sumo-deadlift', 'trap-bar-deadlift', 'good-morning', 'hip-thrust',
  'bulgarian-split-squat', 'walking-lunge', 'step-up',
  'machine-incline-press', 'smith-incline-press', 'smith-overhead-press', 'machine-lat-pulldown', 'seated-dip-machine',
  'assisted-dip', 'machine-hip-thrust', 'smith-hip-thrust', 'dumbbell-romanian-deadlift', 'smith-romanian-deadlift',
  'smith-split-squat',
]);

/** One side at a time: logged as separate left and right reps. */
export const UNILATERAL_SLUGS = new Set<string>([
  'dumbbell-row', 'concentration-curl', 'cable-lateral-raise', 'bulgarian-split-squat', 'walking-lunge', 'step-up',
  'single-arm-cable-row', 'single-arm-lat-pulldown', 'single-arm-lateral-raise', 'single-arm-cable-curl',
  'single-arm-pushdown', 'single-leg-extension', 'single-leg-curl', 'single-leg-press', 'single-leg-rdl',
  'single-leg-calf-raise', 'dumbbell-preacher-curl', 'smith-split-squat', 'cable-rear-delt-fly',
]);

/** Load types that differ from the equipment default (dumbbell/kettlebell → per_hand, else total). */
const LOAD_TYPE_OVERRIDES: Record<string, LoadType> = {
  // One dumbbell, typed weight is the whole load.
  'goblet-squat': 'total',
  'dumbbell-overhead-extension': 'total',
  'dumbbell-row': 'total',
  'concentration-curl': 'total',
  'single-arm-lateral-raise': 'total',
  'single-leg-rdl': 'total',
  'single-leg-calf-raise': 'total',
  'dumbbell-preacher-curl': 'total',
  // Body weight plus optional added weight (belt, vest, plate).
  'push-up': 'bodyweight_plus',
  dips: 'bodyweight_plus',
  'pull-up': 'bodyweight_plus',
  'chin-up': 'bodyweight_plus',
  'bench-dip': 'bodyweight_plus',
  'back-extension': 'bodyweight_plus',
  // Assistance is subtracted from body weight.
  'assisted-pull-up': 'assisted',
  'assisted-dip': 'assisted',
};

export interface SeedFlags {
  isCompound: boolean;
  isUnilateral: boolean;
  loadType: LoadType;
}

export function seedFlags(ex: SeedExercise): SeedFlags {
  const byEquipment: LoadType = ex.equipment === 'dumbbell' || ex.equipment === 'kettlebell' ? 'per_hand' : 'total';
  return {
    isCompound: COMPOUND_SLUGS.has(ex.slug),
    isUnilateral: UNILATERAL_SLUGS.has(ex.slug),
    loadType: LOAD_TYPE_OVERRIDES[ex.slug] ?? byEquipment,
  };
}

/** Exported for tests: every slug a flag list mentions must exist. */
export const FLAGGED_SLUGS = [...COMPOUND_SLUGS, ...UNILATERAL_SLUGS, ...Object.keys(LOAD_TYPE_OVERRIDES)];

/* ───────── Equipment options ─────────
 * One movement, several tools. The movement stays fixed on the exercise card; the equipment is a
 * small dropdown, so a taken rack or machine is one tap. Each option is its own exercise (its
 * own history and weights), because dumbbell numbers don't carry over from a barbell.
 */
export interface Movement {
  name: string;
  options: { label: string; slug: string }[];
}

export const MOVEMENTS: Movement[] = [
  { name: 'Bench press', options: [{ label: 'Barbell', slug: 'barbell-bench-press' }, { label: 'Dumbbell', slug: 'dumbbell-bench-press' }, { label: 'Machine', slug: 'machine-chest-press' }, { label: 'Smith machine', slug: 'smith-bench-press' }] },
  { name: 'Incline press', options: [{ label: 'Barbell', slug: 'incline-barbell-bench-press' }, { label: 'Dumbbell', slug: 'incline-dumbbell-press' }, { label: 'Machine', slug: 'machine-incline-press' }, { label: 'Smith machine', slug: 'smith-incline-press' }] },
  { name: 'Chest fly', options: [{ label: 'Cable', slug: 'cable-fly' }, { label: 'Cable (high to low)', slug: 'high-to-low-cable-fly' }, { label: 'Cable (low to high)', slug: 'low-to-high-cable-fly' }, { label: 'Machine', slug: 'pec-deck' }, { label: 'Dumbbell', slug: 'dumbbell-fly' }] },
  { name: 'Vertical pull', options: [{ label: 'Cable', slug: 'lat-pulldown' }, { label: 'Cable (close grip)', slug: 'close-grip-lat-pulldown' }, { label: 'Bodyweight', slug: 'pull-up' }, { label: 'Machine', slug: 'machine-lat-pulldown' }, { label: 'Assisted machine', slug: 'assisted-pull-up' }] },
  { name: 'Row', options: [{ label: 'Barbell', slug: 'barbell-row' }, { label: 'Dumbbell', slug: 'dumbbell-row' }, { label: 'Cable', slug: 'seated-cable-row' }, { label: 'T-bar', slug: 't-bar-row' }, { label: 'Chest-supported', slug: 'chest-supported-row' }, { label: 'Machine', slug: 'machine-row' }, { label: 'Chest-supported (plate)', slug: 'plate-loaded-chest-supported-row' }] },
  { name: 'Overhead press', options: [{ label: 'Barbell', slug: 'overhead-press' }, { label: 'Dumbbell', slug: 'seated-dumbbell-press' }, { label: 'Machine', slug: 'machine-shoulder-press' }, { label: 'Smith machine', slug: 'smith-overhead-press' }] },
  { name: 'Lateral raise', options: [{ label: 'Dumbbell', slug: 'lateral-raise' }, { label: 'Cable', slug: 'cable-lateral-raise' }, { label: 'Machine', slug: 'machine-lateral-raise' }, { label: 'One-arm dumbbell', slug: 'single-arm-lateral-raise' }] },
  { name: 'Rear delt', options: [{ label: 'Cable (single arm)', slug: 'cable-rear-delt-fly' }, { label: 'Machine', slug: 'reverse-pec-deck' }, { label: 'Dumbbell', slug: 'reverse-dumbbell-fly' }, { label: 'Cable (face pull)', slug: 'face-pull' }] },
  { name: 'Pullover', options: [{ label: 'Machine', slug: 'machine-pullover' }, { label: 'Cable', slug: 'straight-arm-pulldown' }] },
  { name: 'Biceps curl', options: [{ label: 'Barbell', slug: 'barbell-curl' }, { label: 'Dumbbell', slug: 'dumbbell-curl' }, { label: 'Cable', slug: 'cable-curl' }, { label: 'Machine', slug: 'machine-curl' }] },
  { name: 'Preacher curl', options: [{ label: 'EZ bar', slug: 'preacher-curl' }, { label: 'Machine', slug: 'machine-preacher-curl' }, { label: 'One-arm dumbbell', slug: 'dumbbell-preacher-curl' }] },
  { name: 'Triceps extension', options: [{ label: 'Cable (overhead)', slug: 'overhead-cable-extension' }, { label: 'Dumbbell (overhead)', slug: 'dumbbell-overhead-extension' }, { label: 'EZ bar (lying)', slug: 'skull-crusher' }, { label: 'Machine', slug: 'machine-triceps-extension' }] },
  { name: 'Dip', options: [{ label: 'Bodyweight', slug: 'dips' }, { label: 'Assisted machine', slug: 'assisted-dip' }, { label: 'Seated machine', slug: 'seated-dip-machine' }] },
  { name: 'Triceps pushdown', options: [{ label: 'Cable', slug: 'tricep-pushdown' }, { label: 'One-arm cable', slug: 'single-arm-pushdown' }] },
  { name: 'Squat', options: [{ label: 'Barbell', slug: 'back-squat' }, { label: 'Smith machine', slug: 'smith-squat' }, { label: 'Hack squat', slug: 'hack-squat' }, { label: 'Leg press', slug: 'leg-press' }, { label: 'Dumbbell (goblet)', slug: 'goblet-squat' }] },
  { name: 'Deadlift', options: [{ label: 'Barbell', slug: 'deadlift' }, { label: 'Trap bar', slug: 'trap-bar-deadlift' }, { label: 'Sumo', slug: 'sumo-deadlift' }] },
  { name: 'Romanian deadlift', options: [{ label: 'Barbell', slug: 'romanian-deadlift' }, { label: 'Dumbbell', slug: 'dumbbell-romanian-deadlift' }, { label: 'Smith machine', slug: 'smith-romanian-deadlift' }, { label: 'One-leg dumbbell', slug: 'single-leg-rdl' }] },
  { name: 'Hip thrust', options: [{ label: 'Barbell', slug: 'hip-thrust' }, { label: 'Machine', slug: 'machine-hip-thrust' }, { label: 'Smith machine', slug: 'smith-hip-thrust' }] },
  { name: 'Split squat', options: [{ label: 'Dumbbell', slug: 'bulgarian-split-squat' }, { label: 'Smith machine', slug: 'smith-split-squat' }] },
  { name: 'Calf raise', options: [{ label: 'Standing machine', slug: 'standing-calf-raise' }, { label: 'Seated machine', slug: 'seated-calf-raise' }, { label: 'Leg press', slug: 'leg-press-calf-raise' }, { label: 'Smith machine', slug: 'smith-calf-raise' }, { label: 'One-leg dumbbell', slug: 'single-leg-calf-raise' }] },
  { name: 'Leg curl', options: [{ label: 'Seated machine', slug: 'leg-curl' }, { label: 'Lying machine', slug: 'lying-leg-curl' }, { label: 'One-leg machine', slug: 'single-leg-curl' }] },
  { name: 'Shrug', options: [{ label: 'Dumbbell', slug: 'dumbbell-shrug' }, { label: 'Barbell', slug: 'barbell-shrug' }, { label: 'Smith machine', slug: 'smith-shrug' }, { label: 'Machine', slug: 'machine-shrug' }] },
  { name: 'Crunch', options: [{ label: 'Cable', slug: 'cable-crunch' }, { label: 'Machine', slug: 'machine-crunch' }] },
  { name: 'Carry', options: [{ label: 'Dumbbell', slug: 'farmers-carry' }, { label: 'Kettlebell', slug: 'kettlebell-farmers-carry' }, { label: 'Sandbag (bear hug)', slug: 'sandbag-carry' }] },
  { name: 'Leg extension', options: [{ label: 'Machine', slug: 'leg-extension' }, { label: 'One-leg machine', slug: 'single-leg-extension' }] },
];

export interface EquipmentChoice {
  movement: string;
  /** The label of the exercise's own option, e.g. "Barbell". */
  current: string;
  options: { label: string; exerciseId: string }[];
}

/** The movement an exercise belongs to and its equipment options; null for custom or one-off exercises. */
export function equipmentChoice(exerciseId: string): EquipmentChoice | null {
  for (const m of MOVEMENTS) {
    const mine = m.options.find((o) => seedExerciseId(o.slug) === exerciseId);
    if (mine) {
      return { movement: m.name, current: mine.label, options: m.options.map((o) => ({ label: o.label, exerciseId: seedExerciseId(o.slug) })) };
    }
  }
  return null;
}

/** Exercise ids of the same movement on other equipment. */
export function variantIds(exerciseId: string): string[] {
  return (equipmentChoice(exerciseId)?.options ?? []).map((o) => o.exerciseId).filter((id) => id !== exerciseId);
}
