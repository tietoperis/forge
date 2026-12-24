import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { doctor, formatReport, hostHomeVisible, parseMountinfo } from "../src/doctor.ts";

const MOUNTINFO = [
  "583 520 0:154 / / rw,relatime master:1 - overlay overlay rw",
  "584 583 0:157 / /proc rw,nosuid - proc proc rw",
  "600 583 0:70 /Users/me/proj /project rw,relatime - fakeowner /run/host_mark/Users rw",
  "601 583 254:1 /docker/volumes/x/_data /home/agent rw,relatime - ext4 /dev/vda1 rw",
].join("\n");

describe("doctor", () => {
  it("parses mount points", () => {
    expect(parseMountinfo(MOUNTINFO)).toEqual([
      { target: "/", fstype: "overlay" },
      { target: "/proc", fstype: "proc" },
      { target: "/project", fstype: "fakeowner" },
      { target: "/home/agent", fstype: "ext4" },
    ]);
  });

  it("flags a visible host home but not the agent's own home volume", () => {
    const mounts = parseMountinfo(MOUNTINFO);
    expect(hostHomeVisible(mounts, "/home/agent")).toBe(process.platform === "darwin");
    expect(hostHomeVisible([{ target: "/home/eino", fstype: "fakeowner" }], "/home/agent")).toBe(true);
  });

  it("reports an empty folder outside the container without writing to it", async () => {
    const dir = await mkdtemp(join(tmpdir(), "forge-doctor-"));
    try {
      const report = await doctor({ projectDir: dir, env: { CLAUDE_CODE_OAUTH_TOKEN: "t" } });
      expect(report.project).toEqual({ dir, empty: true, hasForgeState: false });
      expect(report.auth).toEqual({ mode: "subscription", oauthToken: "present", apiKeyInEnvironment: false });
      expect(report.permissions.project).toBe("skipped");
      expect(report.warnings).toContain("not running in the Forge container; start Forge with bin/forge");
      expect(formatReport(report)).toMatch(/^Forge 0\.1\.0/);
      const again = await doctor({ projectDir: dir, env: {} });
      expect(again.project.empty).toBe(true);
      expect(again.warnings.some((w) => w.includes("CLAUDE_CODE_OAUTH_TOKEN is missing"))).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
