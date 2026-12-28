import type { BodyPart, Exercise, Workout, WorkoutType } from '@/types/fitness';
import { getExerciseUsageCounts } from './calculations';

/**
 * 常見台灣健身手動輸入名稱 -> 內建動作 ID 同義詞對照表
 * 涵蓋縮寫、不同語序與常見錯別字（例如 彎矩 -> 彎舉）
 */
export const EXERCISE_ALIAS_TO_ID: Record<string, string> = {
  // 胸
  槓鈴臥推: 'ex-barbell-bench-press',
  平板槓鈴臥推: 'ex-barbell-bench-press',
  臥推: 'ex-barbell-bench-press',
  上斜槓鈴臥推: 'ex-barbell-incline-bench',
  啞鈴臥推: 'ex-dumbbell-bench-press',
  平板啞鈴臥推: 'ex-dumbbell-bench-press',
  上斜啞鈴臥推: 'ex-dumbbell-incline-press',
  器械胸推: 'ex-machine-chest-press',
  坐姿胸推: 'ex-machine-chest-press',
  機械胸推: 'ex-machine-chest-press',
  雙槓撐體: 'ex-chest-dip',
  蝴蝶機: 'ex-pec-deck-fly',

  // 背
  輔助引體向上: 'ex-assisted-pull-up',
  輔助引體: 'ex-assisted-pull-up',
  單手啞鈴划船: 'ex-one-arm-db-row',
  單臂划船: 'ex-one-arm-db-row',
  硬舉: 'ex-conventional-deadlift',
  坐姿划船: 'ex-seated-cable-row',

  // 腿 & 臀
  深蹲: 'ex-barbell-squat',
  前蹲舉: 'ex-front-squat',
  後腳抬高分腿蹲: 'ex-bulgarian-split-squat',
  分腿蹲: 'ex-bulgarian-split-squat',
  羅馬尼亞硬舉: 'ex-romanian-deadlift',
  rdl: 'ex-romanian-deadlift',
  腿伸展: 'ex-leg-extension',
  腿推: 'ex-leg-press',
  臀推: 'ex-barbell-hip-thrust',

  // 肩
  槓鈴肩推: 'ex-overhead-press',
  站姿肩推: 'ex-overhead-press',
  啞鈴肩推: 'ex-db-shoulder-press',
  坐姿啞鈴肩推: 'ex-db-shoulder-press',
  器械肩推: 'ex-machine-shoulder-press',
  側平舉: 'ex-db-lateral-raise',
  臉拉: 'ex-face-pull',
  反向蝴蝶機: 'ex-reverse-pec-deck',

  // 手臂（舊版常歸類在 other）
  二頭彎舉: 'ex-db-bicep-curl',
  二頭彎矩: 'ex-db-bicep-curl',
  啞鈴彎舉: 'ex-db-bicep-curl',
  繩索二頭彎舉: 'ex-cable-curl',
  繩索二頭彎矩: 'ex-cable-curl',
  三頭下壓: 'ex-cable-tricep-pushdown',
  滑輪三頭下壓: 'ex-cable-tricep-pushdown',
  三頭過頭臂屈伸: 'ex-overhead-cable-ext',
  過頭三頭伸展: 'ex-overhead-cable-ext',
  錘式彎舉: 'ex-hammer-curl',

  // 有氧
  坡度走: 'ex-incline-walk',
  坡度快走: 'ex-incline-walk',
  慢跑: 'ex-outdoor-run',
  飛輪: 'ex-stationary-bike',
};

export function normalizeExerciseName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')');
}

/** 去除括號補充說明（如 `羅馬尼亞硬舉（RDL）` -> `羅馬尼亞硬舉`） */
export function stripParenthetical(name: string): string {
  return normalizeExerciseName(name).replace(/\([^)]*\)/g, '');
}

/**
 * 判斷兩個部位是否相容，避免跨部位誤合併（例如：胸部「啞鈴飛鳥」不應併入肩部「啞鈴飛鳥」）
 * 允許 legs <-> glutes 互通，以及 other 與任意部位互通（舊版手臂常標記為 other）
 */
export function areBodyPartsCompatible(a: BodyPart, b: BodyPart): boolean {
  if (a === b) return true;
  if (a === 'other' || b === 'other') return true;
  if ((a === 'legs' && b === 'glutes') || (a === 'glutes' && b === 'legs')) return true;
  if ((a === 'full_body' || b === 'full_body') && a !== 'cardio' && b !== 'cardio') return true;
  return false;
}

/**
 * 查找對應的標準動作（依序比對：同型態且部位相容的精準名稱 → 同義詞表 → 去括號名稱）
 */
export function findCanonicalExercise(
  name: string,
  bodyPart: BodyPart,
  type: WorkoutType,
  existingExercises: Exercise[],
): Exercise | undefined {
  const norm = normalizeExerciseName(name);
  const byId = new Map(existingExercises.map((e) => [e.id, e]));

  // 1. 完全同名且型態與部位相容
  const exact = existingExercises.find(
    (e) =>
      normalizeExerciseName(e.name) === norm &&
      e.type === type &&
      areBodyPartsCompatible(e.bodyPart, bodyPart),
  );
  if (exact) return exact;

  // 2. 同義詞表比對
  const aliasTargetId = EXERCISE_ALIAS_TO_ID[norm];
  if (aliasTargetId) {
    const target = byId.get(aliasTargetId);
    if (target && target.type === type && areBodyPartsCompatible(target.bodyPart, bodyPart)) {
      return target;
    }
  }

  // 3. 去除括號後同名（例如 雙槓撐體 -> 雙槓撐體（胸））
  const stripped = stripParenthetical(name);
  if (stripped.length >= 2) {
    const strippedMatch = existingExercises.find(
      (e) =>
        stripParenthetical(e.name) === stripped &&
        e.type === type &&
        areBodyPartsCompatible(e.bodyPart, bodyPart),
    );
    if (strippedMatch) return strippedMatch;
  }

  return undefined;
}

export interface MergeSuggestion {
  source: Exercise;
  target: Exercise;
  reason: string;
  sourceUsageCount: number;
  targetUsageCount: number;
}

/**
 * 掃描現有動作庫，自動找出「自訂舊動作 ↔ 內建標準動作」或重複同名動作的合併建議
 */
export function detectMergeableDuplicates(
  exercises: Exercise[],
  workouts: Workout[],
): MergeSuggestion[] {
  const usage = getExerciseUsageCounts(workouts);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const builtIns = exercises.filter((e) => !e.isCustom);
  const suggestions: MergeSuggestion[] = [];
  const usedSourceIds = new Set<string>();

  // 1. 優先比對「自訂動作 -> 內建動作」（同義詞 / 去括號同名）
  for (const ex of exercises) {
    if (!ex.isCustom) continue;
    const norm = normalizeExerciseName(ex.name);
    let target: Exercise | undefined;
    let reason = '';

    const aliasId = EXERCISE_ALIAS_TO_ID[norm];
    if (aliasId) {
      const candidate = byId.get(aliasId);
      if (
        candidate &&
        candidate.id !== ex.id &&
        candidate.type === ex.type &&
        areBodyPartsCompatible(candidate.bodyPart, ex.bodyPart)
      ) {
        target = candidate;
        reason = '同義動作名稱';
      }
    }

    if (!target) {
      const stripped = stripParenthetical(ex.name);
      const candidate = builtIns.find(
        (b) =>
          b.id !== ex.id &&
          b.type === ex.type &&
          areBodyPartsCompatible(b.bodyPart, ex.bodyPart) &&
          (normalizeExerciseName(b.name) === norm ||
            (stripped.length >= 2 && stripParenthetical(b.name) === stripped)),
      );
      if (candidate) {
        target = candidate;
        reason = '名稱重複（含括號差異）';
      }
    }

    if (target) {
      usedSourceIds.add(ex.id);
      suggestions.push({
        source: ex,
        target,
        reason,
        sourceUsageCount: usage.get(ex.id)?.count ?? 0,
        targetUsageCount: usage.get(target.id)?.count ?? 0,
      });
    }
  }

  // 2. 檢查是否有多個自訂動作彼此同名（忽略空白與全半形）
  const customByNorm = new Map<string, Exercise[]>();
  for (const ex of exercises) {
    if (!ex.isCustom || usedSourceIds.has(ex.id)) continue;
    const key = `${ex.type}::${normalizeExerciseName(ex.name)}`;
    if (!customByNorm.has(key)) customByNorm.set(key, []);
    customByNorm.get(key)!.push(ex);
  }

  for (const group of customByNorm.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort(
      (a, b) => (usage.get(b.id)?.count ?? 0) - (usage.get(a.id)?.count ?? 0),
    );
    const keep = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      if (!areBodyPartsCompatible(dup.bodyPart, keep.bodyPart)) continue;
      suggestions.push({
        source: dup,
        target: keep,
        reason: '重複自訂動作',
        sourceUsageCount: usage.get(dup.id)?.count ?? 0,
        targetUsageCount: usage.get(keep.id)?.count ?? 0,
      });
    }
  }

  return suggestions.sort((a, b) => b.sourceUsageCount - a.sourceUsageCount);
}
