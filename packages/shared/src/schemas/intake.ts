import { z } from "zod";
import { RequirementSchema } from "./requirement.ts";
import { SizeProposalSchema } from "./project.ts";

export const QUESTION_CATEGORIES = ["ambiguity", "contradiction", "gap", "likely_mistake"] as const;
export const QUESTION_IMPACTS = ["architecture", "scope", "detail"] as const;

/** A question as Prompt Reader returns it; the Engine assigns the id (SPEC ch. 7). */
export const QuestionDraftSchema = z.strictObject({
  category: z.enum(QUESTION_CATEGORIES),
  impact: z.enum(QUESTION_IMPACTS),
  question: z.string().min(1),
  suggestedAnswer: z.string().min(1),
  rationale: z.string().min(1),
});
export type QuestionDraft = z.infer<typeof QuestionDraftSchema>;

export const QuestionSchema = z.strictObject({ id: z.string().regex(/^Q\d+$/), ...QuestionDraftSchema.shape });
export type Question = z.infer<typeof QuestionSchema>;

/** Where an answer came from (SPEC ch. 7). */
export const AnswerSourceSchema = z.enum(["user", "suggested", "judgement", "answers_file"]);
export type AnswerSource = z.infer<typeof AnswerSourceSchema>;

export const AnswerSchema = z.strictObject({ questionId: z.string().min(1), answer: z.string().min(1), source: AnswerSourceSchema });
export type Answer = z.infer<typeof AnswerSchema>;

/** .forge/intake/questions.json: the intake rounds and progress (SPEC ch. 4 and 7). */
export const IntakeFileSchema = z.strictObject({
  rounds: z.array(
    z.strictObject({
      round: z.int().positive(),
      questions: z.array(QuestionSchema),
      /** null while the round waits for the user. */
      answers: z.array(AnswerSchema).nullable(),
    }),
  ),
  assumptions: z.array(z.string()),
  /** Questions the Engine turned into assumptions because of the question limit; always kept. */
  deferredQuestions: z.array(z.string()).default([]),
  proposedProfile: SizeProposalSchema.optional(),
  /** Prompt Reader's session, continued through the whole intake. */
  sessionId: z.string().optional(),
  followupsDone: z.boolean(),
  specWritten: z.boolean(),
  specConfirmed: z.boolean(),
  revisions: z.int().nonnegative(),
});
export type IntakeFile = z.infer<typeof IntakeFileSchema>;

export const CRITERIA_DIMENSIONS = ["requirements", "simplicity", "maintainability", "security", "resilience", "ux", "feasibility"] as const;

/** .forge/criteria.yaml: hard constraints and assessment dimensions for planning (SPEC ch. 4 and 8). */
export const CriteriaSchema = z.strictObject({
  constraints: z.array(
    z.strictObject({
      id: z.string().regex(/^C-[1-9]\d*$/),
      text: z.string().min(1),
      source: z.enum(["prompt", "answer", "assumption"]),
    }),
  ),
  dimensions: z.array(
    z.strictObject({
      dimension: z.enum(CRITERIA_DIMENSIONS),
      weight: z.enum(["high", "normal", "low"]),
      note: z.string().optional(),
    }),
  ),
});
export type Criteria = z.infer<typeof CriteriaSchema>;

// Agent outputs of the intake roles (SPEC ch. 6: every role returns a schema-valid object).

export const QuestionsOutputSchema = z.strictObject({
  questions: z.array(QuestionDraftSchema),
  assumptions: z.array(z.string()),
  sizeProfile: SizeProposalSchema,
});
export const FollowupOutputSchema = z.strictObject({
  /** Empty when the answers raised no new questions. */
  questions: z.array(QuestionDraftSchema),
  assumptions: z.array(z.string()),
});
export const SpecOutputSchema = z.strictObject({
  specMd: z.string().min(1),
  sizeProfile: SizeProposalSchema,
  assumptions: z.array(z.string()),
});

/** Scope facts for the deterministic baseline; the Engine counts must requirements itself. */
export const ScopeSchema = z.strictObject({
  components: z.int().nonnegative(),
  networkApi: z.boolean(),
  ui: z.boolean(),
  persistentState: z.boolean(),
  externalIntegrations: z.int().nonnegative(),
  rationale: z.string().min(1),
});
export type Scope = z.infer<typeof ScopeSchema>;

export const SpecAnalystOutputSchema = z.strictObject({
  requirements: z.array(RequirementSchema).min(1),
  criteria: CriteriaSchema,
  scope: ScopeSchema,
});
export type SpecAnalystOutput = z.infer<typeof SpecAnalystOutputSchema>;

/** The eval-only user simulator's answers (SPEC ch. 7). */
export const AnswererOutputSchema = z.strictObject({
  answers: z.array(
    z.strictObject({ questionId: z.string().min(1), answer: z.string().min(1), source: z.enum(["answers_file", "judgement"]) }),
  ),
});
