import { AnswererOutputSchema, MODEL_IDS, type Answer, type ForgeConfig, type Question, type SizeProposal } from "@forge/shared";
import { loadEvalPrompt, type AgentRuntime } from "@forge/runtime";
import { UserStopRequest, type IntakeIO } from "@forge/engine";

const JUDGEMENT = "Use your best judgement and state the assumption.";
const MAX_ACTIVE_MS = 10 * 60 * 1000;

/** Maps a typed reply to an answer (SPEC ch. 7): empty or "ok" accepts the suggestion. */
export function toAnswer(question: Question, reply: string): Answer {
  const text = reply.trim();
  if (text === "" || /^(ok|okay|yes|y)$/i.test(text)) return { questionId: question.id, answer: question.suggestedAnswer, source: "suggested" };
  if (/^(you decide|decide|forge decides|judgement|päätä|päätä sinä)$/i.test(text)) return { questionId: question.id, answer: JUDGEMENT, source: "judgement" };
  return { questionId: question.id, answer: text, source: "user" };
}

export type Ask = (prompt: string) => Promise<string | null>;

/** The input ended while Forge was waiting for an answer. */
export class InputClosedError extends Error {
  override name = "InputClosedError";
}

/** The user answers in the terminal. */
export class TerminalIO implements IntakeIO {
  private readonly ask: Ask;
  private readonly write: (text: string) => void;

  constructor(ask: Ask, write: (text: string) => void) {
    this.ask = ask;
    this.write = write;
  }

  private async line(prompt: string): Promise<string> {
    const line = await this.ask(prompt);
    if (line === null) throw new InputClosedError("the input ended while Forge was waiting for an answer");
    if (line.trim() === "/stop") throw new UserStopRequest();
    return line;
  }

  notify(message: string): void {
    this.write(`${message}\n`);
  }

  async answer(questions: readonly Question[], round: number): Promise<{ answers: Answer[]; activeMs: number }> {
    this.write(`\nRound ${round}. Answer each question, press Enter (or "ok") to accept the suggestion, or type "decide" to let Forge decide. /stop saves and stops.\n`);
    const answers: Answer[] = [];
    let activeMs = 0;
    for (const [i, q] of questions.entries()) {
      this.write(`\n${q.id} (${i + 1}/${questions.length}, ${q.impact}, ${q.category}): ${q.question}\n  why: ${q.rationale}\n  suggested: ${q.suggestedAnswer}\n`);
      const shown = Date.now();
      const reply = await this.line("> ");
      activeMs += Math.min(Date.now() - shown, MAX_ACTIVE_MS);
      answers.push(toAnswer(q, reply));
    }
    return { answers, activeMs };
  }

  async confirmSpec(specMd: string, profile: SizeProposal): Promise<{ confirmed: true; activeMs: number } | { confirmed: false; changes: string; activeMs: number }> {
    this.write(`\n----- spec.md -----\n${specMd}\n-------------------\nProposed size profile: ${profile.size} (${profile.rationale})\n`);
    const shown = Date.now();
    const reply = (await this.line('Confirm the spec? Press Enter or "ok", or describe the changes: ')).trim();
    const activeMs = Math.min(Date.now() - shown, MAX_ACTIVE_MS);
    return reply === "" || /^(ok|okay|yes|y)$/i.test(reply) ? { confirmed: true, activeMs } : { confirmed: false, changes: reply, activeMs };
  }
}

/**
 * The eval and smoke user simulator (SPEC ch. 7): answers come from an answers file given on
 * stdin, through the answerer, which sees only the asked questions. The file is never written
 * to the project. The spec is confirmed automatically.
 */
export class AnswersFileIO implements IntakeIO {
  private readonly options: { runtime: AgentRuntime; config: ForgeConfig; promptsDir: string; projectDir: string; answersText: string; log: (text: string) => void };

  constructor(options: AnswersFileIO["options"]) {
    this.options = options;
  }

  notify(message: string): void {
    this.options.log(`${message}\n`);
  }

  async answer(questions: readonly Question[]): Promise<{ answers: Answer[]; activeMs: number }> {
    const { runtime, config, promptsDir, projectDir, answersText } = this.options;
    const prompt = await loadEvalPrompt("answerer", promptsDir);
    const result = await runtime.run({
      role: "answerer",
      model: MODEL_IDS[config.models.answerer],
      systemPrompt: prompt.text,
      promptVersion: prompt.version,
      prompt: `The user's answers file:\n\n<answers>\n${answersText}\n</answers>\n\nQuestions:\n${JSON.stringify(questions.map((q) => ({ id: q.id, question: q.question })), null, 2)}`,
      cwd: projectDir,
      inputs: [],
      session: "new",
      allowedTools: [],
      writablePaths: [],
      outputSchema: AnswererOutputSchema,
      limits: { maxTurns: config.agents.maxTurns.answerer },
    });
    if (!result.ok) throw new Error(`the answerer failed (${result.failure}): ${result.detail}`);
    const byId = new Map(result.output.answers.map((a) => [a.questionId, a]));
    const answers = questions.map((q): Answer => {
      const a = byId.get(q.id);
      return a === undefined ? { questionId: q.id, answer: JUDGEMENT, source: "judgement" } : { questionId: q.id, answer: a.answer, source: a.source };
    });
    for (const a of answers) this.options.log(`  ${a.questionId} [${a.source}]: ${a.answer}\n`);
    return { answers, activeMs: 0 };
  }

  confirmSpec(): Promise<{ confirmed: true; activeMs: number }> {
    this.options.log("spec.md confirmed automatically (--yes).\n");
    return Promise.resolve({ confirmed: true, activeMs: 0 });
  }
}
