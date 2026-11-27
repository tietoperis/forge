import { describe, expect, it } from "vitest";
import { PROFILE_IDS, PROFILES, profileSteps } from "../src/index.ts";

describe("size profiles", () => {
  it("floors accumulate from S to M to L", () => {
    expect([...PROFILES.S.requiredKinds].sort()).toEqual(["final_verify", "implement", "plan", "review", "tests"]);
    for (const kind of PROFILES.S.requiredKinds) expect(PROFILES.M.requiredKinds).toContain(kind);
    for (const kind of PROFILES.M.requiredKinds) expect(PROFILES.L.requiredKinds).toContain(kind);
  });

  it("M adds critique, conventions and skeleton; L adds UI review", () => {
    const added = (from: readonly string[], to: readonly string[]) => to.filter((k) => !from.includes(k)).sort();
    expect(added(PROFILES.S.requiredKinds, PROFILES.M.requiredKinds)).toEqual(["conventions", "critique", "skeleton"]);
    expect(added(PROFILES.M.requiredKinds, PROFILES.L.requiredKinds)).toEqual(["ui_review"]);
  });

  it("has concurrency ceilings 2, 3 and 4", () => {
    expect(PROFILE_IDS.map((p) => PROFILES[p].maxConcurrency)).toEqual([2, 3, 4]);
  });

  it("skips SKELETON only in S and allows spikes only in L", () => {
    expect(PROFILE_IDS.map((p) => PROFILES[p].skeleton)).toEqual([false, true, true]);
    expect(PROFILE_IDS.map((p) => PROFILES[p].spikesAllowed)).toEqual([false, false, true]);
  });

  it("counts steps between profiles", () => {
    expect(profileSteps("S", "S")).toBe(0);
    expect(profileSteps("S", "M")).toBe(1);
    expect(profileSteps("M", "S")).toBe(1);
    expect(profileSteps("S", "L")).toBe(2);
  });
});
