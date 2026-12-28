import type { BodyPart, Equipment, Exercise, Routine, SetTag, WorkoutType } from '../types/fitness';

export const BODY_PART_LABELS: Record<BodyPart, string> = {
  chest: '胸',
  back: '背',
  legs: '腿',
  glutes: '臀',
  shoulders: '肩',
  biceps: '二頭',
  triceps: '三頭',
  core: '核心',
  cardio: '有氧',
  full_body: '全身',
  other: '其他',
};

export const BODY_PART_ORDER: BodyPart[] = [
  'chest',
  'back',
  'legs',
  'glutes',
  'shoulders',
  'biceps',
  'triceps',
  'core',
  'cardio',
  'full_body',
  'other',
];

export const BODY_PART_COLORS: Record<BodyPart, string> = {
  chest: '#3b82f6',
  back: '#10b981',
  legs: '#f59e0b',
  glutes: '#ec4899',
  shoulders: '#8b5cf6',
  biceps: '#06b6d4',
  triceps: '#6366f1',
  core: '#14b8a6',
  cardio: '#f97316',
  full_body: '#ef4444',
  other: '#64748b',
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: '槓鈴',
  dumbbell: '啞鈴',
  machine: '機械',
  cable: '繩索',
  bodyweight: '徒手',
  kettlebell: '壺鈴',
  band: '彈力帶',
  other: '其他',
};

export const EQUIPMENT_ORDER: Equipment[] = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
];

export const WORKOUT_TYPE_LABELS: Record<WorkoutType, string> = {
  strength: '重訓',
  cardio: '有氧',
  interval: '計時／間歇',
};

export const SET_TAG_LABELS: Record<SetTag, { short: string; label: string; colorClass: string }> = {
  normal: { short: '', label: '正式組', colorClass: 'text-slate-500 dark:text-slate-400' },
  warmup: { short: 'W', label: '熱身組', colorClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' },
  drop: { short: 'D', label: '遞減組', colorClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30' },
  failure: { short: 'F', label: '力竭組', colorClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' },
};

export const ROUTINE_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#ef4444',
];

export const DEFAULT_EXERCISES: Exercise[] = [
  // 胸 Chest
  { id: 'ex-barbell-bench-press', name: '槓鈴平板臥推', type: 'strength', bodyPart: 'chest', equipment: 'barbell', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-barbell-incline-bench', name: '槓鈴上斜臥推', type: 'strength', bodyPart: 'chest', equipment: 'barbell', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-dumbbell-bench-press', name: '啞鈴平板臥推', type: 'strength', bodyPart: 'chest', equipment: 'dumbbell', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-dumbbell-incline-press', name: '啞鈴上斜臥推', type: 'strength', bodyPart: 'chest', equipment: 'dumbbell', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-machine-chest-press', name: '機械坐姿胸推', type: 'strength', bodyPart: 'chest', equipment: 'machine', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-pec-deck-fly', name: '蝴蝶機夾胸', type: 'strength', bodyPart: 'chest', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-cable-fly', name: '滑輪夾胸', type: 'strength', bodyPart: 'chest', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-chest-dip', name: '雙槓撐體（胸）', type: 'strength', bodyPart: 'chest', equipment: 'bodyweight', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-push-up', name: '伏地挺身', type: 'strength', bodyPart: 'chest', equipment: 'bodyweight', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-smith-incline-press', name: '史密斯上斜臥推', type: 'strength', bodyPart: 'chest', equipment: 'machine', defaultRestSeconds: 90, isCustom: false },

  // 背 Back
  { id: 'ex-pull-up', name: '引體向上', type: 'strength', bodyPart: 'back', equipment: 'bodyweight', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-lat-pulldown', name: '滑輪下拉', type: 'strength', bodyPart: 'back', equipment: 'cable', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-barbell-row', name: '槓鈴划船', type: 'strength', bodyPart: 'back', equipment: 'barbell', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-seated-cable-row', name: '坐姿滑輪划船', type: 'strength', bodyPart: 'back', equipment: 'cable', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-one-arm-db-row', name: '單臂啞鈴划船', type: 'strength', bodyPart: 'back', equipment: 'dumbbell', defaultRestSeconds: 75, isCustom: false },
  { id: 'ex-t-bar-row', name: 'T 槓划船', type: 'strength', bodyPart: 'back', equipment: 'machine', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-machine-row', name: '機械水平划船', type: 'strength', bodyPart: 'back', equipment: 'machine', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-conventional-deadlift', name: '傳統硬舉', type: 'strength', bodyPart: 'back', equipment: 'barbell', defaultRestSeconds: 150, isCustom: false },
  { id: 'ex-straight-arm-pulldown', name: '直臂下壓', type: 'strength', bodyPart: 'back', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-assisted-pull-up', name: '機械輔助引體向上', type: 'strength', bodyPart: 'back', equipment: 'machine', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-back-extension', name: '羅馬椅背伸展', type: 'strength', bodyPart: 'back', equipment: 'bodyweight', defaultRestSeconds: 60, isCustom: false },

  // 腿 Legs
  { id: 'ex-barbell-squat', name: '槓鈴深蹲', type: 'strength', bodyPart: 'legs', equipment: 'barbell', defaultRestSeconds: 150, isCustom: false },
  { id: 'ex-front-squat', name: '槓鈴前蹲舉', type: 'strength', bodyPart: 'legs', equipment: 'barbell', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-hack-squat', name: '哈克深蹲', type: 'strength', bodyPart: 'legs', equipment: 'machine', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-leg-press', name: '腿推機', type: 'strength', bodyPart: 'legs', equipment: 'machine', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-bulgarian-split-squat', name: '保加利亞分腿蹲', type: 'strength', bodyPart: 'legs', equipment: 'dumbbell', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-goblet-squat', name: '高腳杯深蹲', type: 'strength', bodyPart: 'legs', equipment: 'dumbbell', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-romanian-deadlift', name: '羅馬尼亞硬舉（RDL）', type: 'strength', bodyPart: 'legs', equipment: 'barbell', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-db-rdl', name: '啞鈴羅馬尼亞硬舉', type: 'strength', bodyPart: 'legs', equipment: 'dumbbell', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-leg-extension', name: '坐姿腿伸展', type: 'strength', bodyPart: 'legs', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-lying-leg-curl', name: '俯臥腿後勾', type: 'strength', bodyPart: 'legs', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-seated-leg-curl', name: '坐姿腿後勾', type: 'strength', bodyPart: 'legs', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-walking-lunge', name: '啞鈴弓箭步', type: 'strength', bodyPart: 'legs', equipment: 'dumbbell', defaultRestSeconds: 75, isCustom: false },
  { id: 'ex-standing-calf-raise', name: '站姿提踵', type: 'strength', bodyPart: 'legs', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },

  // 臀 Glutes
  { id: 'ex-barbell-hip-thrust', name: '槓鈴臀推', type: 'strength', bodyPart: 'glutes', equipment: 'barbell', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-hip-abduction', name: '坐姿髖外展機', type: 'strength', bodyPart: 'glutes', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-cable-kickback', name: '滑輪後踢腿', type: 'strength', bodyPart: 'glutes', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-sumo-deadlift', name: '相撲硬舉', type: 'strength', bodyPart: 'glutes', equipment: 'barbell', defaultRestSeconds: 150, isCustom: false },

  // 肩 Shoulders
  { id: 'ex-overhead-press', name: '槓鈴站姿肩推', type: 'strength', bodyPart: 'shoulders', equipment: 'barbell', defaultRestSeconds: 120, isCustom: false },
  { id: 'ex-db-shoulder-press', name: '啞鈴坐姿肩推', type: 'strength', bodyPart: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-machine-shoulder-press', name: '機械坐姿肩推', type: 'strength', bodyPart: 'shoulders', equipment: 'machine', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-db-lateral-raise', name: '啞鈴側平舉', type: 'strength', bodyPart: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-cable-lateral-raise', name: '滑輪單臂側平舉', type: 'strength', bodyPart: 'shoulders', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-face-pull', name: '繩索臉拉（Face Pull）', type: 'strength', bodyPart: 'shoulders', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-reverse-pec-deck', name: '反向蝴蝶機（後束）', type: 'strength', bodyPart: 'shoulders', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-dumbbell-fly', name: '啞鈴飛鳥', type: 'strength', bodyPart: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-db-rear-delt-fly', name: '俯身啞鈴飛鳥（後束）', type: 'strength', bodyPart: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-arnold-press', name: '阿諾肩推', type: 'strength', bodyPart: 'shoulders', equipment: 'dumbbell', defaultRestSeconds: 90, isCustom: false },

  // 二頭 Biceps
  { id: 'ex-barbell-curl', name: '槓鈴二頭彎舉', type: 'strength', bodyPart: 'biceps', equipment: 'barbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-ez-bar-curl', name: 'W 槓二頭彎舉', type: 'strength', bodyPart: 'biceps', equipment: 'barbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-db-bicep-curl', name: '啞鈴二頭彎舉', type: 'strength', bodyPart: 'biceps', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-hammer-curl', name: '啞鈴錘式彎舉', type: 'strength', bodyPart: 'biceps', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-incline-db-curl', name: '上斜啞鈴彎舉', type: 'strength', bodyPart: 'biceps', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-cable-curl', name: '滑輪二頭彎舉', type: 'strength', bodyPart: 'biceps', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-preacher-curl', name: '牧師椅彎舉', type: 'strength', bodyPart: 'biceps', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },

  // 三頭 Triceps
  { id: 'ex-cable-tricep-pushdown', name: '繩索三頭下壓', type: 'strength', bodyPart: 'triceps', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-overhead-cable-ext', name: '滑輪過頭三頭伸展', type: 'strength', bodyPart: 'triceps', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-skull-crusher', name: '仰臥槓鈴臂屈伸', type: 'strength', bodyPart: 'triceps', equipment: 'barbell', defaultRestSeconds: 75, isCustom: false },
  { id: 'ex-db-overhead-ext', name: '啞鈴過頭三頭伸展', type: 'strength', bodyPart: 'triceps', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-close-grip-bench', name: '窄握槓鈴臥推', type: 'strength', bodyPart: 'triceps', equipment: 'barbell', defaultRestSeconds: 90, isCustom: false },
  { id: 'ex-tricep-dip-machine', name: '機械三頭下壓機', type: 'strength', bodyPart: 'triceps', equipment: 'machine', defaultRestSeconds: 60, isCustom: false },

  // 核心 Core
  { id: 'ex-hanging-leg-raise', name: '懸吊舉腿', type: 'strength', bodyPart: 'core', equipment: 'bodyweight', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-cable-crunch', name: '跪姿滑輪捲腹', type: 'strength', bodyPart: 'core', equipment: 'cable', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-ab-wheel', name: '健腹輪', type: 'strength', bodyPart: 'core', equipment: 'other', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-plank', name: '棒式支撐', type: 'interval', bodyPart: 'core', equipment: 'bodyweight', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-russian-twist', name: '俄羅斯轉體', type: 'strength', bodyPart: 'core', equipment: 'bodyweight', defaultRestSeconds: 45, isCustom: false },
  { id: 'ex-dead-bug', name: '死蟲式核心', type: 'strength', bodyPart: 'core', equipment: 'bodyweight', defaultRestSeconds: 45, isCustom: false },

  // 有氧 Cardio
  { id: 'ex-treadmill', name: '跑步機', type: 'cardio', bodyPart: 'cardio', equipment: 'machine', isCustom: false },
  { id: 'ex-outdoor-run', name: '戶外慢跑', type: 'cardio', bodyPart: 'cardio', equipment: 'bodyweight', isCustom: false },
  { id: 'ex-incline-walk', name: '跑步機坡度快走', type: 'cardio', bodyPart: 'cardio', equipment: 'machine', isCustom: false },
  { id: 'ex-stationary-bike', name: '飛輪／室內腳踏車', type: 'cardio', bodyPart: 'cardio', equipment: 'machine', isCustom: false },
  { id: 'ex-elliptical', name: '滑步機', type: 'cardio', bodyPart: 'cardio', equipment: 'machine', isCustom: false },
  { id: 'ex-rowing-machine', name: '划船機', type: 'cardio', bodyPart: 'cardio', equipment: 'machine', isCustom: false },
  { id: 'ex-stair-climber', name: '登階機', type: 'cardio', bodyPart: 'cardio', equipment: 'machine', isCustom: false },

  // 全身 / 間歇 Full Body & Interval
  { id: 'ex-kettlebell-swing', name: '壺鈴擺盪', type: 'interval', bodyPart: 'full_body', equipment: 'kettlebell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-battle-rope', name: '戰繩間歇', type: 'interval', bodyPart: 'full_body', equipment: 'other', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-farmers-walk', name: '農夫走路', type: 'interval', bodyPart: 'full_body', equipment: 'dumbbell', defaultRestSeconds: 60, isCustom: false },
  { id: 'ex-burpee', name: '波比跳間歇', type: 'interval', bodyPart: 'full_body', equipment: 'bodyweight', defaultRestSeconds: 60, isCustom: false },
];

export const DEFAULT_ROUTINES: Routine[] = [
  {
    id: 'routine-push-default',
    name: '推日 Push',
    description: '胸肌・前中束肩膀・三頭肌',
    color: '#3b82f6',
    sortOrder: 0,
    updatedAt: Date.now(),
    exercises: [
      { id: 're-1', exerciseId: 'ex-barbell-bench-press', targetSets: 4, defaultRestSeconds: 120 },
      { id: 're-2', exerciseId: 'ex-dumbbell-incline-press', targetSets: 3, defaultRestSeconds: 90 },
      { id: 're-3', exerciseId: 'ex-db-shoulder-press', targetSets: 3, defaultRestSeconds: 90 },
      { id: 're-4', exerciseId: 'ex-db-lateral-raise', targetSets: 4, defaultRestSeconds: 60 },
      { id: 're-5', exerciseId: 'ex-cable-tricep-pushdown', targetSets: 3, defaultRestSeconds: 60 },
    ],
  },
  {
    id: 'routine-pull-default',
    name: '拉日 Pull',
    description: '闊背肌・上背・後束・二頭肌',
    color: '#10b981',
    sortOrder: 1,
    updatedAt: Date.now(),
    exercises: [
      { id: 're-6', exerciseId: 'ex-lat-pulldown', targetSets: 4, defaultRestSeconds: 90 },
      { id: 're-7', exerciseId: 'ex-seated-cable-row', targetSets: 4, defaultRestSeconds: 90 },
      { id: 're-8', exerciseId: 'ex-one-arm-db-row', targetSets: 3, defaultRestSeconds: 75 },
      { id: 're-9', exerciseId: 'ex-face-pull', targetSets: 3, defaultRestSeconds: 60 },
      { id: 're-10', exerciseId: 'ex-db-bicep-curl', targetSets: 3, defaultRestSeconds: 60 },
    ],
  },
  {
    id: 'routine-legs-default',
    name: '腿日 Legs',
    description: '股四頭肌・腿後側・臀部・核心',
    color: '#f59e0b',
    sortOrder: 2,
    updatedAt: Date.now(),
    exercises: [
      { id: 're-11', exerciseId: 'ex-barbell-squat', targetSets: 4, defaultRestSeconds: 150 },
      { id: 're-12', exerciseId: 'ex-romanian-deadlift', targetSets: 3, defaultRestSeconds: 120 },
      { id: 're-13', exerciseId: 'ex-leg-press', targetSets: 3, defaultRestSeconds: 120 },
      { id: 're-14', exerciseId: 'ex-lying-leg-curl', targetSets: 3, defaultRestSeconds: 60 },
      { id: 're-15', exerciseId: 'ex-cable-crunch', targetSets: 3, defaultRestSeconds: 60 },
    ],
  },
];
