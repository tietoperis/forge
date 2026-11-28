import { describe, expect, it } from "vitest";
import type { QuestionDraft, Requirement } from "@forge/shared";
import { chooseProfile, limitQuestions, specGateErrors } from "../src/index.ts";

const q = (impact: QuestionDraft["impact"], question: string): QuestionDraft => ({ category: "gap", impact, question, suggestedAnswer: `answer to ${question}`, rationale: "r" });

describe("limitQuestions", () => {
  it("orders by impact, keeps the limit and turns the rest into assumptions", () => {
    const drafts = [q("detail", "d1"), q("architecture", "a1"), q("scope", "s1"), q("detail", "d2"), q("architecture", "a2")];
    const { questions, assumptions } = limitQuestions(drafts, 3, 4);
    expect(questions.map((x) => [x.id, x.question])).toEqual([["Q4", "a1"], ["Q5", "a2"], ["Q6", "s1"]]);
    expect(assumptions).toEqual(["d1 Assumed: answer to d1", "d2 Assumed: answer to d2"]);
  });

  it("keeps everything when under the limit", () => {
    expect(limitQuestions([q("scope", "s")], 7, 1)).toEqual({ questions: [{ id: "Q1", ...q("scope", "s") }], assumptions: [] });
  });
});

describe("specGateErrors", () => {
  const req = (id: `REQ-${number}`, acceptance: string[]): Requirement => ({ id, text: "t", kind: "functional", priority: "must", acceptance, source: "prompt" });
  it("passes unique requirements with acceptance conditions", () => {
    expect(specGateErrors([req("REQ-1", ["a"]), req("REQ-2", ["b"])])).toEqual([]);
  });
  it("reports duplicates, missing acceptance and an empty list", () => {
    expect(specGateErrors([req("REQ-1", ["a"]), req("REQ-1", [])])).toEqual(["REQ-1 is used more than once", "REQ-1 has no acceptance condition"]);
    expect(specGateErrors([])).toEqual(["there are no requirements"]);
  });
});

describe("chooseProfile", () => {
  it.each([
    ["S", "S", "S"],
    ["M", "S", "M"],
    ["S", "M", "S"],
    ["L", "M", "L"],
    ["L", "S", "M"],
    ["S", "L", "M"],
  ] as const)("proposed %s, baseline %s → %s", (proposed, baseline, chosen) => {
    expect(chooseProfile(proposed, baseline).profile).toBe(chosen);
  });

  it("explains a move", () => {
    expect(chooseProfile("L", "S").reason).toMatch(/more than one step/);
  });
});
