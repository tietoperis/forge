// Post-run diff check: every path an agent changed must be within its policy, whatever tool
// made the change (SPEC chapter 12).
import { changedPaths } from "./git.mjs";
import { writeViolation } from "./policy.mjs";

export function checkPaths(project, policy) {
  const violations = [];
  for (const path of changedPaths(project)) {
    const reason = writeViolation(path, policy);
    if (reason) violations.push({ path, reason });
  }
  return violations;
}
