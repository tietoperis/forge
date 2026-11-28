// Minimal glob matching for path limits (ported from thin/lib/glob.mjs). Patterns are relative
// to the project root:
//   **      any number of path segments
//   *       any characters except "/"
//   ?       one character except "/"
//   dir/    shorthand for dir/**
const cache = new Map<string, RegExp>();

export const normalise = (p: string): string => p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+/g, "/");

export function globToRegExp(pattern: string): RegExp {
  const cached = cache.get(pattern);
  if (cached !== undefined) return cached;
  let p = normalise(pattern);
  if (p.endsWith("/")) p += "**";
  let re = "";
  for (let i = 0; i < p.length; i++) {
    const c = p[i]!;
    if (c === "*" && p[i + 1] === "*") {
      const slash = p[i + 2] === "/";
      re += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  const rx = new RegExp(`^${re}$`);
  cache.set(pattern, rx);
  return rx;
}

export function matchesAny(path: string, patterns: readonly string[]): boolean {
  const p = normalise(path);
  return patterns.some((g) => globToRegExp(g).test(p));
}
