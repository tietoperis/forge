import type { AgentFailureKind } from "@forge/shared";

/**
 * Known limit messages of the Claude subscription and API. Used only when the SDK gives no
 * structured signal. Each pattern has a test.
 */
export const LIMIT_PATTERNS: readonly { name: string; pattern: RegExp }[] = [
  { name: "session limit", pattern: /you['’]?ve hit your session limit/i },
  { name: "weekly or model limit", pattern: /you['’]?ve hit your [\w\s-]*limit/i },
  { name: "usage limit reached", pattern: /usage limit reached/i },
  { name: "5-hour limit", pattern: /5-hour limit/i },
  { name: "rate limit", pattern: /rate[\s_-]?limit/i },
  { name: "HTTP 429", pattern: /\b429\b/ },
];

const ENVIRONMENT_PATTERNS: readonly RegExp[] = [
  /overloaded/i,
  /\b5\d\d\b.*(error|status)|(error|status).*\b5\d\d\b/i,
  /ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN/,
  /spawn .*ENOENT|failed to start|executable not found/i,
  /authentication|unauthori[sz]ed|invalid api key|oauth/i,
];

/** Assistant-message error codes of the SDK that mean the environment, not the agent, failed. */
const ENVIRONMENT_ERRORS = new Set([
  "authentication_failed",
  "oauth_org_not_allowed",
  "account_on_hold",
  "verification_required",
  "billing_error",
  "overloaded",
  "server_error",
  "cloud_credential_error",
  "model_not_found",
]);

export type FailureSignals = {
  /** Last rate_limit_event of the run. */
  limitEvent?: { status: string; resetsAt?: number | undefined } | undefined;
  /** `error` of an assistant message, e.g. "rate_limit". */
  assistantError?: string | undefined;
  /** `api_error_status` of the result. */
  apiErrorStatus?: number | null | undefined;
  /** Result subtype, e.g. "error_max_turns". */
  resultSubtype?: string | undefined;
  /** Error texts: result errors, result text, thrown error messages. */
  texts: readonly string[];
};

export type Classification = { failure: AgentFailureKind; resetsAt?: string };

/** Epoch seconds or milliseconds to ISO. */
function epochToIso(value: number): string {
  return new Date(value < 1e12 ? value * 1000 : value).toISOString();
}

/** "Claude AI usage limit reached|1764243600" carries the reset time as epoch seconds. */
export function resetsAtFromText(text: string): string | undefined {
  const match = /limit reached\|(\d{9,13})/i.exec(text);
  return match?.[1] === undefined ? undefined : epochToIso(Number(match[1]));
}

export function isLimitMessage(text: string): boolean {
  return LIMIT_PATTERNS.some(({ pattern }) => pattern.test(text));
}

/**
 * Classifies a failed agent run. Structured SDK fields come first; message texts are a
 * fallback (SPEC ch. 2). Overload and server errors are `environment`, not limits.
 */
export function classifyFailure(signals: FailureSignals): Classification {
  const { limitEvent, assistantError, apiErrorStatus, resultSubtype, texts } = signals;
  if (limitEvent?.status === "rejected") {
    return limitEvent.resetsAt === undefined
      ? { failure: "rate_limited" }
      : { failure: "rate_limited", resetsAt: epochToIso(limitEvent.resetsAt) };
  }
  if (assistantError === "rate_limit" || apiErrorStatus === 429) {
    const resetsAt = texts.map(resetsAtFromText).find((r) => r !== undefined);
    return resetsAt === undefined ? { failure: "rate_limited" } : { failure: "rate_limited", resetsAt };
  }
  if (assistantError !== undefined && ENVIRONMENT_ERRORS.has(assistantError)) return { failure: "environment" };
  if (typeof apiErrorStatus === "number" && apiErrorStatus >= 500) return { failure: "environment" };
  if (resultSubtype === "error_max_turns") return { failure: "max_turns" };
  if (resultSubtype === "error_max_structured_output_retries") return { failure: "invalid_output" };

  for (const text of texts) {
    if (isLimitMessage(text)) {
      const resetsAt = resetsAtFromText(text);
      return resetsAt === undefined ? { failure: "rate_limited" } : { failure: "rate_limited", resetsAt };
    }
  }
  if (texts.some((t) => ENVIRONMENT_PATTERNS.some((p) => p.test(t)))) return { failure: "environment" };
  return { failure: "agent_error" };
}
