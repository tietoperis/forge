import { describe, expect, it } from "vitest";
import { MECHANISM_NAMES, MechanismsSchema, defaultConfig, mechanismFlags, parseConfig } from "../src/index.ts";

describe("mechanism flags", () => {
  it("are exactly the eight flags of SPEC ch. 14", () => {
    expect([...MECHANISM_NAMES].sort()).toEqual(
      ["critic", "dynamicPlan", "reviewer", "selfObservation", "sessionContinuity", "skeletonCheck", "testFirst", "uiReview"],
    );
    expect(Object.keys(MechanismsSchema.shape).sort()).toEqual([...MECHANISM_NAMES].sort());
  });

  it("are all on by default", () => {
    const flags = mechanismFlags(defaultConfig());
    for (const name of MECHANISM_NAMES) expect(flags[name]).toBe(true);
  });

  it("can each be switched off independently", () => {
    for (const name of MECHANISM_NAMES) {
      const flags = mechanismFlags(parseConfig({ mechanisms: { [name]: false } }));
      for (const other of MECHANISM_NAMES) expect(flags[other]).toBe(other !== name);
    }
  });

  it("are copied for run results, not shared", () => {
    const config = defaultConfig();
    const flags = mechanismFlags(config);
    flags.critic = false;
    expect(config.mechanisms.critic).toBe(true);
  });

  it("concurrency is a setting, not a flag", () => {
    expect(MECHANISM_NAMES).not.toContain("maxConcurrency");
    expect(parseConfig({ orchestration: { maxConcurrency: 1 } }).orchestration.maxConcurrency).toBe(1);
  });
});
