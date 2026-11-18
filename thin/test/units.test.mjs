import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { matchesAny } from "../lib/glob.mjs";
import { commandViolation, projectPath, writeViolation } from "../lib/policy.mjs";
import { validate } from "../lib/schema.mjs";
import { runGates } from "../lib/gates.mjs";
import * as git from "../lib/git.mjs";
import { checkPaths } from "../lib/diffcheck.mjs";
import { loadRoles, parseFrontmatter } from "../lib/roles.mjs";
import { agentRunBudget } from "../lib/budget.mjs";

const THIN = join(import.meta.dirname, "..");
const tmp = () => mkdtempSync(join(tmpdir(), "thin-"));

test("glob: **, *, dir/ shorthand", () => {
  assert.ok(matchesAny("src/a/b.py", ["src/**"]));
  assert.ok(matchesAny("src/b.py", ["src/"]));
  assert.ok(matchesAny("banksummary", ["banksummary"]));
  assert.ok(matchesAny("a/x/y/test_z.py", ["**/test_*.py"]));
  assert.ok(matchesAny("test_z.py", ["**/test_*.py"]));
  assert.ok(!matchesAny("srcx/b.py", ["src/**"]));
  assert.ok(!matchesAny("src/a/b.py", ["src/*.py"]));
  assert.ok(matchesAny("./src/b.py", ["src/*.py"]));
});

test("policy: writes outside project, to .forge, to forbidden or unlisted paths are violations", () => {
  const policy = { writable: ["src/**", "README.md"], forbidden: ["tests/**"] };
  assert.equal(writeViolation(projectPath("/work", "/work/src/a.py"), policy), null);
  assert.equal(writeViolation(projectPath("/work", "README.md"), policy), null);
  assert.match(writeViolation(projectPath("/work", "/etc/passwd"), policy), /outside/);
  assert.match(writeViolation(projectPath("/work", "/work/../x"), policy), /outside/);
  assert.match(writeViolation(projectPath("/work", "/work/.forge/plan.md"), { writable: ["**"] }), /engine-owned/);
  assert.match(writeViolation(projectPath("/work", "/work/tests/t.py"), { writable: ["**"], forbidden: ["tests/**"] }), /read-only/);
  assert.match(writeViolation(projectPath("/work", "/work/setup.py"), policy), /not in the allowed/);
});

test("policy: dangerous commands are blocked, normal ones are not", () => {
  for (const c of ["rm -rf /", "rm -fr src", "rm -r -f x", "rm --recursive --force x", "ls && rm -R -f x", "git push origin main", "git reset --hard HEAD~1", "git commit -am x", "cd x && git checkout main"]) {
    assert.ok(commandViolation(c), c);
  }
  for (const c of ["rm -rf /tmp/x", "rm -rf /work/../tmp/x", "cd /tmp && rm -rf gt", "cd / && rm -rf tmp", "cd /tmp && rm -rf ../etc", "rm -rf $HOME/x"]) {
    // rm -rf is allowed only when every target resolves inside /tmp
    if (c === "rm -rf /tmp/x" || c === "cd /tmp && rm -rf gt") assert.equal(commandViolation(c), null, c);
    else assert.ok(commandViolation(c), c);
  }
  for (const c of ["rm file.txt", "python3 -m pytest", "git status", "git diff HEAD", "git log --oneline", "npm test"]) {
    assert.equal(commandViolation(c), null, c);
  }
});

test("path-guard hook: exit 2 with a message for a forbidden write, 0 for an allowed one", () => {
  const project = tmp();
  const hook = join(THIN, "hooks", "path-guard.mjs");
  const env = { ...process.env, FORGE_PROJECT: project, FORGE_ROLE: "implementer", FORGE_POLICY: JSON.stringify({ writable: ["src/**"], forbidden: ["tests/**"] }) };
  const call = (tool, input) => spawnSync("node", [hook], { input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: project }), env, encoding: "utf8" });
  assert.equal(call("Write", { file_path: join(project, "src/a.py"), content: "" }).status, 0);
  const blocked = call("Write", { file_path: join(project, "tests/t.py"), content: "" });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /read-only for this role/);
  assert.equal(call("Edit", { file_path: join(project, ".forge/plan.md") }).status, 2);
  assert.equal(call("Bash", { command: "git push" }).status, 2);
  assert.equal(call("Bash", { command: "echo hi > tests/x" }).status, 0); // shell writes are caught by the diff check
  assert.equal(call("Read", { file_path: "/etc/passwd" }).status, 0);
  const log = readFileSync(join(project, ".forge/log/blocked.jsonl"), "utf8").trim().split("\n");
  assert.equal(log.length, 3);
});

test("diff check catches writes made by any means, including shell redirection and deletion", () => {
  const project = tmp();
  git.init(project);
  mkdirSync(join(project, "tests"));
  writeFileSync(join(project, "tests/t.sh"), "orig");
  writeFileSync(join(project, ".gitignore"), "node_modules/\n");
  git.checkpoint(project, "base");
  writeFileSync(join(project, "tests/t.sh"), "changed via shell");
  mkdirSync(join(project, "src"));
  writeFileSync(join(project, "src/ok.py"), "x");
  mkdirSync(join(project, "node_modules"));
  writeFileSync(join(project, "node_modules/ignored.js"), "x");
  const policy = { writable: ["src/**"], forbidden: ["tests/**"] };
  assert.deepEqual(checkPaths(project, policy).map((v) => v.path), ["tests/t.sh"]);
  git.rollback(project);
  assert.equal(readFileSync(join(project, "tests/t.sh"), "utf8"), "orig");
  assert.ok(!existsSync(join(project, "src/ok.py")));
  assert.ok(existsSync(join(project, "node_modules/ignored.js")), "ignored files survive rollback");
  // deletion and rename are changes too
  git.checkpoint(project, "again");
  mkdirSync(join(project, "src"));
  assert.equal(spawnSync("git", ["mv", "tests/t.sh", "src/t.sh"], { cwd: project }).status, 0);
  assert.deepEqual(checkPaths(project, policy).map((v) => v.path).sort(), ["tests/t.sh"]);
});

test("schema validation reports missing fields, wrong types and enums", () => {
  const schema = JSON.parse(readFileSync(join(THIN, "schemas", "critique.json"), "utf8"));
  assert.deepEqual(validate(schema, { strengths: "x", findings: [] }), []);
  const errors = validate(schema, { findings: [{ id: "C1", severity: "fatal", requirementIds: "REQ-1", claim: "x" }] });
  assert.ok(errors.some((e) => e.includes('missing required "strengths"')));
  assert.ok(errors.some((e) => e.includes("severity: must be one of")));
  assert.ok(errors.some((e) => e.includes("requirementIds: expected array")));
  assert.ok(errors.some((e) => e.includes('missing required "suggestion"')));
});

test("every schema file is valid JSON with an object type", () => {
  for (const name of ["questions", "answers", "spec", "plan", "critique", "tests", "implementation", "review"]) {
    const s = JSON.parse(readFileSync(join(THIN, "schemas", `${name}.json`), "utf8"));
    assert.equal(s.type, "object", name);
  }
});

test("gates: runs only defined gates, reports exit codes, stops after failed setup", () => {
  const project = tmp();
  const r = runGates(project, { unit: "true", lint: "exit 3", acceptance: "echo hi" }, ["setup", "lint", "unit", "acceptance"]);
  assert.deepEqual(r.results.map((g) => [g.gate, g.ok, g.code]), [["lint", false, 3], ["unit", true, 0], ["acceptance", true, 0]]);
  assert.equal(r.ok, false);
  const s = runGates(project, { setup: "exit 1", unit: "true" }, ["setup", "unit"]);
  assert.deepEqual(s.results.map((g) => g.gate), ["setup"]);
});

test("roles: every role file loads with constitution, version and StructuredOutput", () => {
  const { agents, versions, constitutionVersion } = loadRoles(join(THIN, "..", "prompts"), [join(THIN, "agents")]);
  assert.deepEqual(Object.keys(agents).sort(), ["answerer", "architect", "critic", "implementer", "prompt-reader", "reviewer", "test-author"]);
  for (const [name, a] of Object.entries(agents)) {
    assert.ok(a.tools.includes("StructuredOutput"), name);
    assert.ok(versions[name], name);
    if (name !== "answerer") assert.match(a.prompt, /Forge constitution/, name);
  }
  assert.ok(!agents.answerer.prompt.includes("Forge constitution"));
  assert.deepEqual(agents.answerer.tools, ["StructuredOutput"]);
  assert.ok(!agents["prompt-reader"].tools.includes("Write"));
  assert.ok(constitutionVersion);
  const constitutionLines = readFileSync(join(THIN, "..", "prompts", "constitution.md"), "utf8").split("\n").length;
  assert.ok(constitutionLines <= 40, `constitution has ${constitutionLines} lines`);
  assert.deepEqual(parseFrontmatter("no frontmatter").meta, {});
});

test("lint: the checker finds unused imports and whitespace problems, and thin/ has none", async () => {
  const { lintSource, lintAll } = await import("../lint.mjs");
  const bad = 'import { a, b as c } from "x";\nimport d from "y";\nconsole.log(a);\t\nlet x = 1; \n';
  const issues = lintSource(bad);
  assert.ok(issues.includes('unused import "c"'), issues.join("; "));
  assert.ok(issues.includes('unused import "d"'), issues.join("; "));
  assert.ok(!issues.includes('unused import "a"'));
  assert.ok(issues.some((i) => i.includes("tab character")));
  assert.ok(issues.some((i) => i.includes("trailing whitespace")));
  assert.deepEqual(lintAll(), []);
});

test("budget: base plus a part per task, capped by the ceiling, and invalid limits are rejected", () => {
  const limits = { base: 20, perTask: 3, ceiling: 60 };
  assert.equal(agentRunBudget(limits, 0), 20);
  assert.equal(agentRunBudget(limits, 4), 32);
  assert.equal(agentRunBudget(limits, 10), 50);
  assert.equal(agentRunBudget(limits, 30), 60);
  assert.throws(() => agentRunBudget({ base: 20, perTask: 3, ceiling: 10 }, 1), /ceiling/);
  assert.throws(() => agentRunBudget({ base: 20, perTask: -1, ceiling: 60 }, 1), /perTask/);
  assert.throws(() => agentRunBudget(limits, 1.5), /taskCount/);
});
