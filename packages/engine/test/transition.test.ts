import { describe, expect, it } from "vitest";
import { defaultConfig, type MechanismFlags, type Profile } from "@forge/shared";
import { TransitionError, phaseOf, transition, type Phase, type ProjectState, type TransitionEvent } from "../src/index.ts";
import { plan, wi } from "./fixtures.ts";

const flags = (over: Partial<MechanismFlags> = {}): MechanismFlags => ({ ...defaultConfig().mechanisms, ...over });
const ctx = (profile: Profile = "S", over: Partial<MechanismFlags> = {}) => ({ profile, mechanisms: flags(over) });
const at = (phase: Phase): ProjectState => ({ phase });

function run(events: TransitionEvent[], c = ctx(), start: ProjectState = at("INTAKE")): ProjectState {
  return events.reduce((state, event) => transition(state, event, c), start);
}

describe("main path", () => {
  it("S skips SKELETON and goes from APPROVE to BUILD", () => {
    expect(run([{ type: "intake.confirmed" }, { type: "spec.done" }, { type: "plan.done" }, { type: "user.approved" }])).toEqual(at("BUILD"));
  });

  it.each(["M", "L"] as const)("%s goes through SKELETON and stops for the skeleton check", (profile) => {
    const c = ctx(profile);
    const s = run([{ type: "intake.confirmed" }, { type: "spec.done" }, { type: "plan.done" }, { type: "user.approved" }], c);
    expect(s).toEqual(at("SKELETON"));
    expect(transition(s, { type: "skeleton.built" }, c)).toEqual(at("SKELETON"));
    expect(transition(s, { type: "user.continue" }, c)).toEqual(at("BUILD"));
  });

  it("skeletonCheck: false continues to BUILD without the user", () => {
    expect(transition(at("SKELETON"), { type: "skeleton.built" }, ctx("M", { skeletonCheck: false }))).toEqual(at("BUILD"));
  });

  it("change requests at APPROVE or the skeleton check go back to PLAN", () => {
    expect(transition(at("APPROVE"), { type: "user.changes_requested" }, ctx())).toEqual(at("PLAN"));
    expect(transition(at("SKELETON"), { type: "user.changes_requested" }, ctx("M"))).toEqual(at("PLAN"));
  });

  it("BUILD → VERIFY → REVIEW → DONE when gates are green and nothing blocks", () => {
    expect(run([{ type: "build.done" }, { type: "verify.passed" }, { type: "review.done", blocking: false, roundsLeft: true }], ctx(), at("BUILD"))).toEqual(at("DONE"));
  });

  it("red gates go to IMPROVE while rounds are left, IMPROVE always returns to VERIFY", () => {
    expect(transition(at("VERIFY"), { type: "verify.failed", roundsLeft: true }, ctx())).toEqual(at("IMPROVE"));
    expect(transition(at("IMPROVE"), { type: "improve.done" }, ctx())).toEqual(at("VERIFY"));
  });

  it("the reviewer runs even when gates stay red at the round limit", () => {
    expect(transition(at("VERIFY"), { type: "verify.failed", roundsLeft: false }, ctx())).toEqual(at("REVIEW"));
  });

  it("blocking findings go to IMPROVE only while rounds are left", () => {
    expect(transition(at("REVIEW"), { type: "review.done", blocking: true, roundsLeft: true }, ctx())).toEqual(at("IMPROVE"));
    expect(transition(at("REVIEW"), { type: "review.done", blocking: true, roundsLeft: false }, ctx())).toEqual(at("DONE"));
  });

  it("reviewer: false skips REVIEW", () => {
    expect(transition(at("VERIFY"), { type: "verify.passed" }, ctx("S", { reviewer: false }))).toEqual(at("DONE"));
    expect(transition(at("VERIFY"), { type: "verify.failed", roundsLeft: false }, ctx("S", { reviewer: false }))).toEqual(at("DONE"));
  });
});

describe("APPROVE cannot be skipped", () => {
  it.each(["build.done", "skeleton.built", "user.continue", "verify.passed"] as const)("PLAN rejects %s", (type) => {
    expect(() => transition(at("PLAN"), { type }, ctx())).toThrow(TransitionError);
  });

  it("APPROVE only accepts the user's decision", () => {
    expect(() => transition(at("APPROVE"), { type: "build.done" }, ctx())).toThrow(/build.done is not allowed in APPROVE/);
    expect(() => transition(at("APPROVE"), { type: "plan.done" }, ctx())).toThrow(TransitionError);
  });

  it("no mechanism flag combination skips APPROVE", () => {
    const off = flags(Object.fromEntries(Object.keys(flags()).map((k) => [k, false])));
    expect(transition(at("PLAN"), { type: "plan.done" }, { profile: "S", mechanisms: off })).toEqual(at("APPROVE"));
  });
});

describe("special states", () => {
  it.each([
    ["user.pause", "PAUSED"],
    ["limit.hit", "PAUSED_LIMIT"],
    ["escalated", "AWAITING_USER"],
    ["user.stop", "STOPPED"],
  ] as const)("%s from BUILD goes to %s and resume returns to BUILD", (type, special) => {
    const s = transition(at("BUILD"), { type }, ctx());
    expect(s).toEqual({ phase: special, resumeTo: "BUILD" });
    expect(transition(s, { type: "user.resume" }, ctx())).toEqual(at("BUILD"));
  });

  it("PAUSED_LIMIT also continues on limit.reset; other specials do not", () => {
    expect(transition({ phase: "PAUSED_LIMIT", resumeTo: "VERIFY" }, { type: "limit.reset" }, ctx())).toEqual(at("VERIFY"));
    expect(() => transition({ phase: "PAUSED", resumeTo: "VERIFY" }, { type: "limit.reset" }, ctx())).toThrow(TransitionError);
  });

  it("keeps the phase to resume when stopped or limited from a special state", () => {
    expect(transition({ phase: "PAUSED_LIMIT", resumeTo: "BUILD" }, { type: "user.stop" }, ctx())).toEqual({ phase: "STOPPED", resumeTo: "BUILD" });
    expect(transition({ phase: "AWAITING_USER", resumeTo: "BUILD" }, { type: "limit.hit" }, ctx())).toEqual({ phase: "PAUSED_LIMIT", resumeTo: "BUILD" });
  });

  it("rejects progress events in a special state and specials after DONE", () => {
    expect(() => transition({ phase: "PAUSED", resumeTo: "BUILD" }, { type: "build.done" }, ctx())).toThrow(TransitionError);
    expect(() => transition(at("DONE"), { type: "user.pause" }, ctx())).toThrow(TransitionError);
  });
});

describe("phaseOf", () => {
  it("derives the phase after APPROVE from the earliest unfinished stage", () => {
    const items = [
      wi("conv", { kind: "conventions", role: "architect" }),
      wi("impl"),
      wi("verify", { kind: "final_verify", role: undefined }),
      wi("review", { kind: "review", role: "reviewer" }),
    ];
    const done = (n: number) => plan(items.map((i, k) => (k < n ? { ...i, status: "done" as const } : i)));
    expect([0, 1, 2, 3, 4].map((n) => phaseOf(done(n)))).toEqual(["SKELETON", "BUILD", "VERIFY", "REVIEW", "DONE"]);
  });
});
