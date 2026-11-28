// M3 component smoke (SPEC ch. 15): one real agent run returns schema-valid output, and a
// second call continues the same session. Two calls on Haiku, no tools.
// Usage: node packages/runtime/smoke/session.ts   (CLAUDE_CODE_OAUTH_TOKEN or ~/.forge/oauth_token)
import { chmod, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { MODEL_IDS } from "@forge/shared";
import { StateStore } from "@forge/state";
import { SdkRuntime, storeRecorder, type AgentProcessUser, type AgentRequest, type AgentResult } from "../src/index.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CODE_WORD = "tangerine-47";

async function token(): Promise<string> {
  if (process.env.CLAUDE_CODE_OAUTH_TOKEN) return process.env.CLAUDE_CODE_OAUTH_TOKEN;
  return (await readFile(join(homedir(), ".forge", "oauth_token"), "utf8")).trim();
}

async function sdkVersions(): Promise<{ sdk: string; claudeCode: string }> {
  const sdkDir = dirname(fileURLToPath(import.meta.resolve("@anthropic-ai/claude-agent-sdk")));
  const pkg = JSON.parse(await readFile(join(sdkDir, "package.json"), "utf8")) as { version: string };
  const manifest = JSON.parse(await readFile(join(sdkDir, "manifest.json"), "utf8")) as { version: string };
  return { sdk: pkg.version, claudeCode: manifest.version };
}

const Remembered = z.strictObject({ word: z.string(), remembered: z.boolean() });
const Recalled = z.strictObject({ word: z.string() });

function summary(result: AgentResult<unknown>) {
  return result.ok
    ? { ok: true, output: result.output, sessionId: result.sessionId, contextUsed: result.contextUsed, usage: result.usage }
    : { ok: false, failure: result.failure, detail: result.detail, sessionId: result.sessionId ?? null, usage: result.usage };
}

/** In the Forge container (root with an "agent" user) the agent runs as that user (M5). */
async function agentUser(): Promise<AgentProcessUser | undefined> {
  if (process.getuid?.() !== 0) return undefined;
  const line = (await readFile("/etc/passwd", "utf8").catch(() => "")).split("\n").find((l) => l.startsWith("agent:"));
  if (line === undefined) return undefined;
  const [, , uid, gid, , home] = line.split(":");
  return { name: "agent", uid: Number(uid), gid: Number(gid), home: home ?? "/home/agent" };
}

const user = await agentUser();
const project = await mkdtemp(join(tmpdir(), "forge-smoke-m3-"));
await chmod(project, 0o755);
const store = await StateStore.open(project);
const runtime = new SdkRuntime({
  authMode: "subscription",
  recorder: storeRecorder(store),
  env: { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: await token() },
  ...(user === undefined ? {} : { agentUser: user }),
});

const base = {
  role: "implementer" as const,
  model: MODEL_IDS.haiku,
  systemPrompt: "You are a test agent for Forge's runtime smoke test. Answer only through the required output format.",
  promptVersion: "smoke-m3@1",
  cwd: project,
  inputs: [],
  allowedTools: [],
  writablePaths: [],
  limits: { maxTurns: 3 },
};

const first: AgentRequest<z.infer<typeof Remembered>> = {
  ...base,
  runId: "smoke-m3-call-1",
  session: "new",
  outputSchema: Remembered,
  prompt: `Remember this code word for later: ${CODE_WORD}. Return it in "word" and set "remembered" to true.`,
};
const firstResult = await runtime.run(first);
console.log("call 1:", JSON.stringify(summary(firstResult)));

let secondResult: AgentResult<z.infer<typeof Recalled>> | undefined;
if (firstResult.ok) {
  secondResult = await runtime.run({
    ...base,
    runId: "smoke-m3-call-2",
    session: { resume: firstResult.sessionId },
    outputSchema: Recalled,
    prompt: 'What was the code word I asked you to remember earlier in this conversation? Return it in "word".',
  });
  console.log("call 2:", JSON.stringify(summary(secondResult)));
}

const checks = {
  call1SchemaValid: firstResult.ok,
  call1Word: firstResult.ok && firstResult.output.word === CODE_WORD,
  call2SchemaValid: secondResult?.ok === true,
  sameSession: firstResult.ok && secondResult?.ok === true && secondResult.sessionId === firstResult.sessionId,
  call2RecalledWord: secondResult?.ok === true && secondResult.output.word === CODE_WORD,
};
const passed = Object.values(checks).every(Boolean);
const events = await store.events();
await store.close();

const now = new Date().toISOString();
const record = {
  smoke: "m3-runtime-session",
  ts: now,
  passed,
  checks,
  forge: { version: "0.1.0", milestone: process.env.FORGE_SMOKE_MILESTONE ?? "M3" },
  agentUser: user === undefined ? null : `${user.name} (${user.uid}:${user.gid})`,
  container: process.env.IS_SANDBOX === "1",
  model: MODEL_IDS.haiku,
  ...(await sdkVersions()),
  authMode: "subscription",
  mechanisms: "n/a (runtime component smoke)",
  promptVersions: { smoke: "smoke-m3@1" },
  calls: [summary(firstResult), ...(secondResult === undefined ? [] : [summary(secondResult)])],
  events: events.map((e) => e.type),
};
const resultsDir = process.env.FORGE_SMOKE_RESULTS ?? join(repoRoot, "evals", "smoke", "results");
await mkdir(resultsDir, { recursive: true });
const out = join(resultsDir, `${(process.env.FORGE_SMOKE_MILESTONE ?? "M3").toLowerCase()}-runtime-session-${now.replace(/[:.]/g, "-")}.json`);
await writeFile(out, `${JSON.stringify(record, null, 2)}\n`);
console.log(passed ? "SMOKE PASSED" : "SMOKE FAILED", JSON.stringify(checks));
console.log("result:", out, "transcripts:", join(project, ".forge", "log", "runs"));
process.exitCode = passed ? 0 : 1;
