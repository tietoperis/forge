// Agent run budget (SPEC chapter 3): a fixed part plus a part per planned task, capped by a ceiling.
// Before the plan is approved the budget is `base`; afterwards the engine raises it from the task count.

/**
 * @param {{base: number, perTask: number, ceiling: number}} agentRuns
 * @param {number} taskCount
 * @returns {number}
 */
export function agentRunBudget(agentRuns, taskCount) {
  const { base, perTask, ceiling } = agentRuns;
  for (const [k, v] of Object.entries({ base, perTask, ceiling, taskCount })) {
    if (!Number.isInteger(v) || v < 0) throw new Error(`agent run budget: ${k} must be a non-negative integer, got ${v}`);
  }
  if (ceiling < base) throw new Error(`agent run budget: ceiling ${ceiling} is below base ${base}`);
  return Math.min(ceiling, base + perTask * taskCount);
}
