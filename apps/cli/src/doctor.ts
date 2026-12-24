import { existsSync } from "node:fs";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { FORGE_VERSION, loadConfig } from "@forge/shared";
import { agentUserFromSystem, probePermissions, type PermissionProbe } from "@forge/engine";
import { sdkVersions } from "@forge/runtime";

export type Mount = { target: string; fstype: string };

export type DoctorReport = {
  ok: boolean;
  forge: string;
  node: string;
  agentSdk: string | null;
  claudeCode: string | null;
  container: boolean;
  engineUid: number | null;
  agentUser: string | null;
  project: { dir: string; empty: boolean; hasForgeState: boolean };
  mounts: Mount[];
  hostHomeVisible: boolean;
  auth: { mode: string; oauthToken: "present" | "missing"; apiKeyInEnvironment: boolean };
  permissions: { project: PermissionProbe; containerFilesystem: PermissionProbe };
  warnings: string[];
};

/** Mount points from /proc/self/mountinfo (field 5, and the type after " - "). */
export function parseMountinfo(text: string): Mount[] {
  return text
    .split("\n")
    .filter((line) => line.includes(" - "))
    .map((line) => {
      const [left, right] = line.split(" - ") as [string, string];
      return { target: left.split(" ")[4] ?? "", fstype: right.split(" ")[0] ?? "" };
    });
}

const SYSTEM_MOUNTS = /^\/(proc|sys|dev)(\/|$)|^\/etc\/(hosts|hostname|resolv\.conf)$/;

/** Host home directories must not be visible inside the container (SPEC ch. 12). */
export function hostHomeVisible(mounts: readonly Mount[], agentHome: string | undefined): boolean {
  return existsSync("/Users") || mounts.some((m) => m.target.startsWith("/Users") || (m.target.startsWith("/home/") && m.target !== agentHome));
}

/** `forge doctor`: what this Forge installation sees (SPEC ch. 3 and 12). Writes nothing it keeps. */
export async function doctor(options: { projectDir: string; globalConfig?: string; env?: NodeJS.ProcessEnv }): Promise<DoctorReport> {
  const env = options.env ?? process.env;
  const warnings: string[] = [];
  const container = existsSync("/.dockerenv");
  const agent = agentUserFromSystem();
  const mounts = existsSync("/proc/self/mountinfo") ? parseMountinfo(await readFile("/proc/self/mountinfo", "utf8")) : [];
  const config = await loadConfig({ ...(options.globalConfig === undefined ? {} : { globalPath: options.globalConfig }), projectDir: options.projectDir });
  const entries = await readdir(options.projectDir);

  const localDir = "/var/lib/forge/probe";
  let containerFilesystem: PermissionProbe = "skipped";
  if (container) {
    await mkdir(localDir, { recursive: true });
    containerFilesystem = await probePermissions(localDir, agent);
  }
  const project = await probePermissions(options.projectDir, agent);

  const oauthToken = env.CLAUDE_CODE_OAUTH_TOKEN ? "present" : "missing";
  if (config.auth.mode === "subscription" && oauthToken === "missing") warnings.push("CLAUDE_CODE_OAUTH_TOKEN is missing; run `claude setup-token` on the host");
  const apiKeyInEnvironment = Boolean(env.ANTHROPIC_API_KEY);
  if (apiKeyInEnvironment && config.auth.mode === "subscription") warnings.push("ANTHROPIC_API_KEY is set; agents do not get it in subscription mode");
  if (!container) warnings.push("not running in the Forge container; start Forge with bin/forge");
  if (project === "not_enforced") {
    warnings.push("the project folder does not enforce file permissions (Docker Desktop bind mount); path limits rely on the tool guard and the post-run diff check");
  }
  const homeVisible = hostHomeVisible(mounts, agent?.home);
  if (homeVisible) warnings.push("a host home directory is visible in the container");

  return {
    ok: !homeVisible && (!container || agent !== undefined),
    forge: FORGE_VERSION,
    node: process.version,
    ...sdkVersions(),
    container,
    engineUid: process.getuid?.() ?? null,
    agentUser: agent === undefined ? null : `${agent.name} (${agent.uid}:${agent.gid})`,
    project: { dir: options.projectDir, empty: entries.length === 0, hasForgeState: entries.includes(".forge") },
    mounts: mounts.filter((m) => !SYSTEM_MOUNTS.test(m.target)),
    hostHomeVisible: homeVisible,
    auth: { mode: config.auth.mode, oauthToken, apiKeyInEnvironment },
    permissions: { project, containerFilesystem },
    warnings,
  };
}

export function formatReport(r: DoctorReport): string {
  const lines = [
    `Forge ${r.forge} (Node ${r.node}, Agent SDK ${r.agentSdk ?? "?"}, Claude Code ${r.claudeCode ?? "?"})`,
    `container: ${r.container ? "yes" : "no"}, engine uid ${r.engineUid ?? "?"}, agent user ${r.agentUser ?? "none"}`,
    `project: ${r.project.dir}${r.project.empty ? " (empty)" : ""}${r.project.hasForgeState ? ", has .forge/" : ""}`,
    `mounts: ${r.mounts.map((m) => `${m.target} (${m.fstype})`).join(", ") || "none"}`,
    `host home visible: ${r.hostHomeVisible ? "YES" : "no"}`,
    `auth: ${r.auth.mode}, OAuth token ${r.auth.oauthToken}`,
    `file permissions: project folder ${r.permissions.project}, container file system ${r.permissions.containerFilesystem}`,
    ...r.warnings.map((w) => `warning: ${w}`),
    r.ok ? "doctor: ok" : "doctor: PROBLEMS FOUND",
  ];
  return lines.join("\n");
}
