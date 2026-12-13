import type { LoadType, LogType } from '@/db/types';

/**
 * Built-in exercise library. Bump SEED_VERSION whenever this list changes so existing installs
 * pick up the edits (see seedExercises in src/db/schema.ts). Slugs are permanent ids: never
 * rename or reuse one, or history and backups will point at the wrong exercise.
 *
 * Content is general guidance, not medical advice.
 */
export const SEED_VERSION = 2;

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
  { slug: 'decline-bench-press', name: 'Decline Bench Press (Barbell)', primary: 'chest', secondary: ['triceps'], equipment: 'barbell', cues: ['Lower to your lower chest', 'Hook your feet securely before unracking'] },
  { slug: 'pec-deck', name: 'Pec Deck', primary: 'chest', equipment: 'machine', cues: ['Slight elbow bend throughout', 'Pause and squeeze at the middle'] },
  { slug: 'dumbbell-fly', name: 'Fly (Dumbbell)', primary: 'chest', equipment: 'dumbbell', cues: ['Wide arc, soft elbows', 'Stop at a comfortable stretch'] },
  { slug: 'smith-bench-press', name: 'Bench Press (Smith Machine)', primary: 'chest', secondary: ['triceps', 'shoulders'], equipment: 'smith', cues: ['Set the bench so the bar touches your lower chest', 'Use the safety stops'] },

  // ───────────── Back ─────────────
  {
    slug: 'deadlift',
    name: 'Deadlift (Barbell)',
    primary: 'lower_back',
    secondary: ['glutes', 'hamstrings', 'upper_back', 'forearms'],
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
    secondary: ['biceps'],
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
    slug: 'barbell-row',
    name: 'Bent Over Row (Barbell)',
    primary: 'upper_back',
    secondary: ['lats', 'biceps', 'lower_back'],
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
    secondary: ['upper_back', 'biceps'],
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
    secondary: ['lats', 'biceps'],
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
    secondary: ['lats', 'biceps'],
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
  { slug: 'assisted-pull-up', name: 'Assisted Pull-Up (Machine)', primary: 'lats', secondary: ['biceps'], equipment: 'machine', cues: ['Log the assistance weight — lower is harder', 'Full hang at the bottom'] },
  { slug: 'straight-arm-pulldown', name: 'Straight-Arm Pulldown (Cable)', primary: 'lats', equipment: 'cable', cues: ['Arms nearly straight', 'Sweep the bar to your thighs'] },
  { slug: 'chest-supported-row', name: 'Chest-Supported Row (Dumbbell)', primary: 'upper_back', secondary: ['lats', 'biceps'], equipment: 'dumbbell', cues: ['Chest stays on the pad', 'Squeeze shoulder blades together'] },
  { slug: 'machine-row', name: 'Row (Machine)', primary: 'upper_back', secondary: ['lats', 'biceps'], equipment: 'machine', cues: ['Chest against the pad', 'Pause at the squeeze'] },
  { slug: 'rack-pull', name: 'Rack Pull', primary: 'lower_back', secondary: ['glutes', 'traps', 'upper_back'], equipment: 'barbell', cues: ['Same setup as a deadlift', 'Lock out with your glutes'] },
  { slug: 'back-extension', name: 'Back Extension', primary: 'lower_back', secondary: ['glutes', 'hamstrings'], equipment: 'bodyweight', logType: 'bodyweight_reps', cues: ['Hinge at the hips', "Don't hyperextend at the top"] },
  { slug: 'dumbbell-shrug', name: 'Shrug (Dumbbell)', primary: 'traps', equipment: 'dumbbell', cues: ['Straight up toward your ears', 'Pause at the top, no rolling'] },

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
  { slug: 'arnold-press', name: 'Arnold Press (Dumbbell)', primary: 'shoulders', secondary: ['triceps'], equipment: 'dumbbell', cues: ['Rotate palms out as you press', 'Smooth, controlled rotation'] },
  { slug: 'machine-shoulder-press', name: 'Shoulder Press (Machine)', primary: 'shoulders', secondary: ['triceps'], equipment: 'machine', cues: ['Handles start around ear height', "Don't lock out hard"] },
  { slug: 'cable-lateral-raise', name: 'Lateral Raise (Cable)', primary: 'shoulders', equipment: 'cable', cues: ['Cable crosses in front of your body', 'Raise to shoulder height'] },
  { slug: 'front-raise', name: 'Front Raise (Dumbbell)', primary: 'shoulders', equipment: 'dumbbell', cues: ['Raise to eye level', 'No swinging'] },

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
  { slug: 'preacher-curl', name: 'Preacher Curl (EZ Bar)', primary: 'biceps', equipment: 'ez_bar', cues: ['Upper arms flat on the pad', "Don't drop the bottom of the rep"] },
  { slug: 'incline-dumbbell-curl', name: 'Incline Curl (Dumbbell)', primary: 'biceps', equipment: 'dumbbell', cues: ['Arms hang straight down', 'Keep your shoulders back'] },
  { slug: 'cable-curl', name: 'Bicep Curl (Cable)', primary: 'biceps', equipment: 'cable', cues: ['Elbows still', 'Constant tension'] },
  { slug: 'concentration-curl', name: 'Concentration Curl', primary: 'biceps', equipment: 'dumbbell', cues: ['Elbow braced on your inner thigh', 'Squeeze at the top'] },
  { slug: 'close-grip-bench-press', name: 'Close-Grip Bench Press', primary: 'triceps', secondary: ['chest'], equipment: 'barbell', cues: ['Hands about shoulder width', 'Elbows tucked close'] },
  { slug: 'dumbbell-overhead-extension', name: 'Overhead Triceps Extension (Dumbbell)', primary: 'triceps', equipment: 'dumbbell', cues: ['Hold one dumbbell with both hands', 'Elbows point forward'] },
  { slug: 'bench-dip', name: 'Bench Dip', primary: 'triceps', equipment: 'bodyweight', logType: 'bodyweight_reps', cues: ['Hips close to the bench', 'Stop at about 90° elbows'] },

  // ───────────── Legs ─────────────
  {
    slug: 'back-squat',
    name: 'Squat (Barbell)',
    primary: 'quads',
    secondary: ['glutes', 'adductors', 'lower_back'],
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
    secondary: ['glutes', 'hamstrings'],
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
  { slug: 'hack-squat', name: 'Hack Squat (Machine)', primary: 'quads', secondary: ['glutes'], equipment: 'machine', cues: ['Back flat on the pad', 'Controlled depth'] },
  { slug: 'goblet-squat', name: 'Goblet Squat (Dumbbell)', primary: 'quads', secondary: ['glutes'], equipment: 'dumbbell', cues: ['Hold the dumbbell at your chest', 'Elbows inside your knees at the bottom'] },
  { slug: 'smith-squat', name: 'Squat (Smith Machine)', primary: 'quads', secondary: ['glutes'], equipment: 'smith', cues: ['Feet slightly in front of the bar', 'Set the safety stops'] },
  { slug: 'sumo-deadlift', name: 'Sumo Deadlift (Barbell)', primary: 'glutes', secondary: ['adductors', 'quads', 'lower_back'], equipment: 'barbell', cues: ['Wide stance, toes out', 'Push your knees out over your toes'] },
  { slug: 'trap-bar-deadlift', name: 'Trap Bar Deadlift', primary: 'quads', secondary: ['glutes', 'hamstrings', 'lower_back'], equipment: 'other', cues: ['Stand in the middle of the bar', 'Push the floor away'] },
  { slug: 'good-morning', name: 'Good Morning (Barbell)', primary: 'hamstrings', secondary: ['lower_back', 'glutes'], equipment: 'barbell', cues: ['Light weight, flat back', 'Hips back, soft knees'] },
  { slug: 'hip-abduction', name: 'Hip Abduction (Machine)', primary: 'abductors', secondary: ['glutes'], equipment: 'machine', cues: ['Push out with your knees', 'Pause at the widest point'] },
  { slug: 'hip-adduction', name: 'Hip Adduction (Machine)', primary: 'adductors', equipment: 'machine', cues: ['Squeeze together under control', 'Comfortable starting stretch'] },
  { slug: 'seated-calf-raise', name: 'Seated Calf Raise (Machine)', primary: 'calves', equipment: 'machine', cues: ['Full stretch at the bottom', 'Pause at the top'] },
  { slug: 'step-up', name: 'Step-Up (Dumbbell)', primary: 'quads', secondary: ['glutes'], equipment: 'dumbbell', cues: ['Drive through the top foot', "Don't push off the bottom leg"] },
  { slug: 'lying-leg-curl', name: 'Lying Leg Curl (Machine)', primary: 'hamstrings', equipment: 'machine', cues: ['Hips pressed into the pad', 'Slow lowering'] },

  // ───────────── Single-arm / single-leg ─────────────
  { slug: 'single-arm-cable-row', name: 'Single-Arm Row (Cable)', primary: 'lats', secondary: ['upper_back', 'biceps'], equipment: 'cable', cues: ['Reach forward for a full stretch', 'Pull your elbow to your hip', "Don't twist your torso to finish"] },
  { slug: 'single-arm-lat-pulldown', name: 'Single-Arm Lat Pulldown (Cable)', primary: 'lats', secondary: ['biceps'], equipment: 'cable', cues: ['Pull your elbow down to your side', 'Let the shoulder rise at the top for a stretch'] },
  { slug: 'single-arm-lateral-raise', name: 'Single-Arm Lateral Raise (Dumbbell)', primary: 'shoulders', equipment: 'dumbbell', cues: ['Hold something with your free hand for balance', 'Raise to shoulder height, no swinging'] },
  { slug: 'single-arm-cable-curl', name: 'Single-Arm Curl (Cable)', primary: 'biceps', equipment: 'cable', cues: ['Elbow stays by your side', 'Squeeze at the top'] },
  { slug: 'single-arm-pushdown', name: 'Single-Arm Triceps Pushdown (Cable)', primary: 'triceps', equipment: 'cable', cues: ['Elbow pinned to your side', 'Full lockout at the bottom'] },
  { slug: 'single-leg-extension', name: 'Single-Leg Extension (Machine)', primary: 'quads', equipment: 'machine', cues: ['Same seat setup as two legs', 'Pause at the top'] },
  { slug: 'single-leg-curl', name: 'Single-Leg Curl (Machine)', primary: 'hamstrings', equipment: 'machine', cues: ['Hips stay down on the pad', 'Slow on the way back'] },
  { slug: 'single-leg-press', name: 'Single-Leg Press (Machine)', primary: 'quads', secondary: ['glutes'], equipment: 'machine', cues: ['Foot in the middle of the platform', "Don't let your lower back round at the bottom"] },
  { slug: 'single-leg-rdl', name: 'Single-Leg Romanian Deadlift (Dumbbell)', primary: 'hamstrings', secondary: ['glutes', 'lower_back'], equipment: 'dumbbell', cues: ['Hips stay square to the floor', 'Hold something for balance if needed'] },
  { slug: 'single-leg-calf-raise', name: 'Single-Leg Calf Raise (Dumbbell)', primary: 'calves', equipment: 'dumbbell', cues: ['Full stretch at the bottom', 'Hold a rail for balance'] },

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
  { slug: 'ab-wheel', name: 'Ab Wheel Rollout', primary: 'abs', equipment: 'other', logType: 'bodyweight_reps', cues: ['Ribs down, no sagging hips', 'Only go as far as you can control'] },
  { slug: 'russian-twist', name: 'Russian Twist', primary: 'obliques', secondary: ['abs'], equipment: 'bodyweight', logType: 'bodyweight_reps', cues: ['Rotate your torso, not just your arms', 'Count each side as one rep'] },
  { slug: 'side-plank', name: 'Side Plank', primary: 'obliques', secondary: ['abs'], equipment: 'bodyweight', logType: 'duration', cues: ['Hips high', 'Log one side per set'] },
  { slug: 'dead-bug', name: 'Dead Bug', primary: 'abs', equipment: 'bodyweight', logType: 'bodyweight_reps', cues: ['Lower back pressed to the floor', 'Slow, opposite arm and leg'] },

  // ───────────── Cardio ─────────────
  { slug: 'treadmill-run', name: 'Running (Treadmill)', primary: 'cardio', equipment: 'cardio_machine', logType: 'distance_duration', cues: ['1% incline roughly matches outdoor running'] },
  { slug: 'outdoor-run', name: 'Running (Outdoor)', primary: 'cardio', equipment: 'other', logType: 'distance_duration' },
  { slug: 'incline-walk', name: 'Incline Walk (Treadmill)', primary: 'cardio', secondary: ['glutes', 'calves'], equipment: 'cardio_machine', logType: 'distance_duration', cues: ["Don't hold the rails"] },
  { slug: 'stationary-bike', name: 'Cycling (Stationary)', primary: 'cardio', secondary: ['quads'], equipment: 'cardio_machine', logType: 'distance_duration' },
  { slug: 'rowing-machine', name: 'Rowing Machine', primary: 'cardio', secondary: ['upper_back', 'quads'], equipment: 'cardio_machine', logType: 'distance_duration', cues: ['Legs, then back, then arms', 'Reverse on the return'] },
  { slug: 'stair-climber', name: 'Stair Climber', primary: 'cardio', secondary: ['glutes', 'quads'], equipment: 'cardio_machine', logType: 'duration', cues: ['Stand tall, light grip on the rails'] },
  { slug: 'elliptical', name: 'Elliptical', primary: 'cardio', equipment: 'cardio_machine', logType: 'distance_duration' },
  { slug: 'jump-rope', name: 'Jump Rope', primary: 'cardio', secondary: ['calves'], equipment: 'other', logType: 'duration' },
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
]);

/** One side at a time: logged as separate left and right reps. */
export const UNILATERAL_SLUGS = new Set<string>([
  'dumbbell-row', 'concentration-curl', 'cable-lateral-raise', 'bulgarian-split-squat', 'walking-lunge', 'step-up',
  'single-arm-cable-row', 'single-arm-lat-pulldown', 'single-arm-lateral-raise', 'single-arm-cable-curl',
  'single-arm-pushdown', 'single-leg-extension', 'single-leg-curl', 'single-leg-press', 'single-leg-rdl',
  'single-leg-calf-raise',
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
  // Body weight plus optional added weight (belt, vest, plate).
  'push-up': 'bodyweight_plus',
  dips: 'bodyweight_plus',
  'pull-up': 'bodyweight_plus',
  'chin-up': 'bodyweight_plus',
  'bench-dip': 'bodyweight_plus',
  'back-extension': 'bodyweight_plus',
  // Assistance is subtracted from body weight.
  'assisted-pull-up': 'assisted',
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
  { name: 'Incline press', options: [{ label: 'Barbell', slug: 'incline-barbell-bench-press' }, { label: 'Dumbbell', slug: 'incline-dumbbell-press' }] },
  { name: 'Chest fly', options: [{ label: 'Cable', slug: 'cable-fly' }, { label: 'Machine', slug: 'pec-deck' }, { label: 'Dumbbell', slug: 'dumbbell-fly' }] },
  { name: 'Vertical pull', options: [{ label: 'Cable', slug: 'lat-pulldown' }, { label: 'Bodyweight', slug: 'pull-up' }, { label: 'Assisted machine', slug: 'assisted-pull-up' }] },
  { name: 'Row', options: [{ label: 'Barbell', slug: 'barbell-row' }, { label: 'Dumbbell', slug: 'dumbbell-row' }, { label: 'Cable', slug: 'seated-cable-row' }, { label: 'T-bar', slug: 't-bar-row' }, { label: 'Chest-supported', slug: 'chest-supported-row' }, { label: 'Machine', slug: 'machine-row' }] },
  { name: 'Overhead press', options: [{ label: 'Barbell', slug: 'overhead-press' }, { label: 'Dumbbell', slug: 'seated-dumbbell-press' }, { label: 'Machine', slug: 'machine-shoulder-press' }] },
  { name: 'Lateral raise', options: [{ label: 'Dumbbell', slug: 'lateral-raise' }, { label: 'Cable', slug: 'cable-lateral-raise' }, { label: 'One-arm dumbbell', slug: 'single-arm-lateral-raise' }] },
  { name: 'Rear delt', options: [{ label: 'Cable', slug: 'face-pull' }, { label: 'Machine', slug: 'reverse-pec-deck' }] },
  { name: 'Biceps curl', options: [{ label: 'Barbell', slug: 'barbell-curl' }, { label: 'Dumbbell', slug: 'dumbbell-curl' }, { label: 'Cable', slug: 'cable-curl' }, { label: 'EZ bar (preacher)', slug: 'preacher-curl' }] },
  { name: 'Overhead triceps extension', options: [{ label: 'Cable', slug: 'overhead-cable-extension' }, { label: 'Dumbbell', slug: 'dumbbell-overhead-extension' }, { label: 'EZ bar (lying)', slug: 'skull-crusher' }] },
  { name: 'Triceps pushdown', options: [{ label: 'Cable', slug: 'tricep-pushdown' }, { label: 'One-arm cable', slug: 'single-arm-pushdown' }] },
  { name: 'Squat', options: [{ label: 'Barbell', slug: 'back-squat' }, { label: 'Smith machine', slug: 'smith-squat' }, { label: 'Hack squat', slug: 'hack-squat' }, { label: 'Leg press', slug: 'leg-press' }, { label: 'Dumbbell (goblet)', slug: 'goblet-squat' }] },
  { name: 'Deadlift', options: [{ label: 'Barbell', slug: 'deadlift' }, { label: 'Trap bar', slug: 'trap-bar-deadlift' }, { label: 'Sumo', slug: 'sumo-deadlift' }] },
  { name: 'Calf raise', options: [{ label: 'Standing machine', slug: 'standing-calf-raise' }, { label: 'Seated machine', slug: 'seated-calf-raise' }, { label: 'One-leg dumbbell', slug: 'single-leg-calf-raise' }] },
  { name: 'Leg curl', options: [{ label: 'Seated machine', slug: 'leg-curl' }, { label: 'Lying machine', slug: 'lying-leg-curl' }, { label: 'One-leg machine', slug: 'single-leg-curl' }] },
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
