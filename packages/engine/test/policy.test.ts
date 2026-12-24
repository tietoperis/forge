import { describe, expect, it } from "vitest";
import { commandViolation, limitsFor, matchesAny, shellWriteTargets, toolViolation, writeViolation } from "../src/index.ts";

const project = "/project";
const tests = ["tests/**"];
const impl = limitsFor("implementer", ["src/**", "package.json"], tests);
const author = limitsFor("test-author", ["tests/**"], tests);
const reviewer = limitsFor("reviewer", [], tests);

describe("globs", () => {
  it.each([
    ["src/a.ts", ["src/**"], true],
    ["src/deep/a.ts", ["src/**"], true],
    ["src/a.ts", ["src/*.ts"], true],
    ["src/deep/a.ts", ["src/*.ts"], false],
    ["a.ts", ["**/*.ts"], true],
    ["tests/x/y.ts", ["tests/"], true],
    ["srcx/a.ts", ["src/**"], false],
  ])("%s matches %j: %s", (path, patterns, expected) => {
    expect(matchesAny(path, patterns)).toBe(expected);
  });
});

describe("writeViolation", () => {
  it("allows the work item's paths and forbids engine paths, tests and everything else", () => {
    expect(writeViolation("src/a.ts", impl)).toBeNull();
    expect(writeViolation("package.json", impl)).toBeNull();
    expect(writeViolation(".forge/plan.md", impl)).toMatch(/engine-owned/);
    expect(writeViolation(".git/config", author)).toMatch(/engine-owned/);
    expect(writeViolation("tests/a.test.ts", impl)).toMatch(/read-only for this role/);
    expect(writeViolation("README.md", impl)).toMatch(/not in the allowed paths/);
    expect(writeViolation(null, impl)).toMatch(/outside the project/);
  });

  it("lets only the Test Author write tests and keeps checking roles read-only", () => {
    expect(writeViolation("tests/a.test.ts", author)).toBeNull();
    expect(writeViolation("src/a.ts", author)).toMatch(/not in the allowed paths/);
    expect(writeViolation("src/a.ts", reviewer)).toMatch(/not in the allowed paths/);
  });
});

describe("shellWriteTargets", () => {
  it.each([
    ["echo x > tests/a.ts", ["tests/a.ts"]],
    ["echo x >> tests/a.ts", ["tests/a.ts"]],
    ["echo x >tests/a.ts", ["tests/a.ts"]],
    ["node build.js 2> err.log", ["err.log"]],
    ["cmd &> all.log", ["all.log"]],
    ["printf x | tee -a tests/a.ts other.txt", ["tests/a.ts", "other.txt"]],
    ["cp src/a.ts tests/b.ts", ["tests/b.ts"]],
    ["mv -f a b/c.ts", ["b/c.ts"]],
    ["touch tests/x.ts && mkdir -p .forge/x", ["tests/x.ts", ".forge/x"]],
    ["rm tests/old.ts", ["tests/old.ts"]],
    ["FOO=1 tee out.txt < in.txt", ["out.txt"]],
    ["cat a 2>&1", []],
    ["echo x > $OUT", []],
    ["npm test", []],
  ])("%j writes %j", (command, expected) => {
    expect(shellWriteTargets(command)).toEqual(expected);
  });
});

describe("commandViolation", () => {
  it("blocks shell writes to forbidden paths for the role", () => {
    expect(commandViolation("echo 'x' > tests/a.test.ts", project, impl)).toMatch(/shell write to tests\/a.test.ts: read-only for this role/);
    expect(commandViolation("echo 'x' > tests/a.test.ts", project, author)).toBeNull();
    expect(commandViolation("cp x .forge/state.json", project, impl)).toMatch(/engine-owned/);
    expect(commandViolation("echo x > /etc/passwd", project, impl)).toMatch(/outside the project/);
    expect(commandViolation("echo x > /project/src/a.ts", project, impl)).toBeNull();
  });

  it("allows scratch and device targets outside the project", () => {
    expect(commandViolation("npm test > /dev/null 2>/dev/null", project, impl)).toBeNull();
    expect(commandViolation("echo x > /tmp/scratch.txt", project, impl)).toBeNull();
  });

  it("blocks git history changes, git push and rm -rf outside /tmp", () => {
    expect(commandViolation("git push origin main", project, impl)).toMatch(/git push/);
    expect(commandViolation("git reset --hard HEAD~1", project, impl)).toMatch(/reset --hard/);
    expect(commandViolation("git commit -am x", project, impl)).toMatch(/engine manages git/);
    expect(commandViolation("rm -rf src", project, impl)).toMatch(/rm -rf/);
    expect(commandViolation("rm -rf /tmp/build", project, impl)).toBeNull();
    expect(commandViolation("cd /tmp && rm -rf build", project, impl)).toBeNull();
    expect(commandViolation("git status && git diff", project, reviewer)).toBeNull();
  });
});

describe("toolViolation", () => {
  it("checks the path of file-writing tools and lets reading tools through", () => {
    expect(toolViolation("Write", { file_path: "/project/tests/a.ts" }, project, impl)).toMatch(/^Write \/project\/tests\/a.ts: read-only/);
    expect(toolViolation("Edit", { file_path: "src/a.ts" }, project, impl)).toBeNull();
    expect(toolViolation("MultiEdit", { file_path: ".forge/x" }, project, impl)).toMatch(/engine-owned/);
    expect(toolViolation("NotebookEdit", { notebook_path: "README.ipynb" }, project, reviewer)).toMatch(/not in the allowed/);
    expect(toolViolation("Read", { file_path: ".forge/plan.md" }, project, reviewer)).toBeNull();
    expect(toolViolation("Bash", { command: "echo x > tests/a.ts" }, project, impl)).toMatch(/shell write/);
  });
});

describe("cd within a command", () => {
  it("resolves relative targets against an earlier cd", () => {
    expect(shellWriteTargets("cd /tmp && touch x")).toEqual(["/tmp/x"]);
    expect(shellWriteTargets("cd tests && echo x > a.ts")).toEqual(["tests/a.ts"]);
    expect(shellWriteTargets("cd $DIR && touch x")).toEqual([]);
    expect(commandViolation("cd tests && echo x > a.ts", "/project", limitsFor("implementer", ["src/**"], ["tests/**"]))).toMatch(/tests\/a.ts: read-only/);
  });
});
