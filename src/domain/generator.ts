import type { AppState, GenerateResult } from './types';
import { generateScheduleWithEngine, type GeneratorOptions } from './solverEngine';

export type { GeneratorOptions };

export function generateSchedule(
  state: AppState,
  seed = Date.now() >>> 0,
  overrideLimitOrOptions?: number | GeneratorOptions,
): GenerateResult {
  return generateScheduleWithEngine(state, seed, overrideLimitOrOptions);
}
