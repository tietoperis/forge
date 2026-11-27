import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { z } from "zod";
import { ForgeConfigSchema, type ForgeConfig } from "./schema.ts";

export class ConfigError extends Error {
  readonly source: string;
  readonly issues: readonly string[];

  constructor(source: string, issues: readonly string[]) {
    super(`invalid configuration in ${source}:\n${issues.map((i) => `  - ${i}`).join("\n")}`);
    this.name = "ConfigError";
    this.source = source;
    this.issues = issues;
  }
}

type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatIssue(issue: z.core.$ZodIssue): string {
  const at = issue.path.length > 0 ? issue.path.join(".") : "(root)";
  if (issue.code === "unrecognized_keys") {
    const prefix = issue.path.length > 0 ? `${issue.path.join(".")}.` : "";
    return issue.keys.map((key) => `${prefix}${key}: unknown key`).join("; ");
  }
  return `${at}: ${issue.message}`;
}

function validate(raw: unknown, source: string): ForgeConfig {
  const result = ForgeConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new ConfigError(source, result.error.issues.map(formatIssue));
  }
  return result.data;
}

/** Validates one configuration layer and returns it. Missing keys get their defaults. */
export function parseConfig(raw: unknown, source = "<inline>"): ForgeConfig {
  return validate(raw ?? {}, source);
}

/** The built-in defaults. */
export function defaultConfig(): ForgeConfig {
  return validate({}, "<defaults>");
}

/**
 * Parses one YAML layer and validates it on its own, so errors name the file they are in.
 * Returns the raw object (without defaults) for merging.
 */
export function parseConfigLayer(text: string, source: string): PlainObject {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (error) {
    throw new ConfigError(source, [`not valid YAML: ${error instanceof Error ? error.message : String(error)}`]);
  }
  raw ??= {};
  if (!isPlainObject(raw)) {
    throw new ConfigError(source, ["(root): expected a mapping"]);
  }
  validate(raw, source);
  return raw;
}

/** Deep merge: mappings merge key by key; arrays and scalars in `override` replace `base`. */
export function mergeConfig(base: PlainObject, override: PlainObject): PlainObject {
  const merged: PlainObject = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = merged[key];
    merged[key] = isPlainObject(current) && isPlainObject(value) ? mergeConfig(current, value) : value;
  }
  return merged;
}

async function readIfExists(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

export type LoadConfigOptions = {
  /** Global defaults file, normally forge.config.yaml in the Forge installation. */
  globalPath?: string;
  /** Project directory; its .forge/config.yaml overrides the global file. */
  projectDir?: string;
};

/** Loads defaults ← global file ← project file. Missing files are skipped. Read-only. */
export async function loadConfig(options: LoadConfigOptions = {}): Promise<ForgeConfig> {
  const layers: { path: string }[] = [];
  if (options.globalPath !== undefined) layers.push({ path: options.globalPath });
  if (options.projectDir !== undefined) layers.push({ path: join(options.projectDir, ".forge", "config.yaml") });

  let merged: PlainObject = {};
  for (const { path } of layers) {
    const text = await readIfExists(path);
    if (text === undefined) continue;
    merged = mergeConfig(merged, parseConfigLayer(text, path));
  }
  return validate(merged, layers.map((l) => l.path).join(" + ") || "<defaults>");
}
