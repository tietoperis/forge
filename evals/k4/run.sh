#!/usr/bin/env bash
# One K4 run (branch × spec × repetition) and its hidden-suite scoring.
#
#   evals/k4/run.sh <A|B|C> <cli-bank|library-api|task-flow> <1|2|3> [--dry-run] [--retry] [--score-only]
#
#   A  plain Claude Code (--model opus): prompt.md + interface.md
#   B  plain Claude Code (--model opus): spec.md from the same repetition's C run + interface.md
#   C  thin version (thin/run.sh in eval mode, answers.md on stdin)
#
#   --dry-run     show inputs and commands, make no model calls and write nothing
#   --retry       archive an unfinished attempt (PAUSED_LIMIT, error, interrupted) and run again
#   --score-only  rescore an existing run (e.g. after Docker failed during scoring)
#
# Work dirs live outside the repo: ~/forge-runs/k4/<spec>/<branch>-<rep>/{work,log,claude-config}.
# Results: evals/results/k4/<spec>/<branch>-<rep>/ (meta.json, score.json, input.md or spec.md/report.md).
# The hidden suite is only mounted into the scoring container, never into a branch's container.
# Exit codes: 0 scored, 3 PAUSED_LIMIT (rerun with --retry), 1 other failure.
set -euo pipefail

usage() { echo "usage: run.sh <A|B|C> <cli-bank|library-api|task-flow> <1|2|3> [--dry-run] [--retry] [--score-only]" >&2; exit 2; }
branch="${1:-}"; spec="${2:-}"; rep="${3:-}"
[[ "$branch" =~ ^[ABC]$ && "$spec" =~ ^(cli-bank|library-api|task-flow)$ && "$rep" =~ ^[123]$ ]] || usage
shift 3
dry=0 retry=0 score_only=0
for a in "$@"; do
  case "$a" in --dry-run) dry=1 ;; --retry) retry=1 ;; --score-only) score_only=1 ;; *) usage ;; esac
done

repo="$(cd "$(dirname "$0")/../.." && pwd)"
k4="$repo/evals/k4"
specs="$repo/evals/specs/$spec"
results_root="${K4_RESULTS:-$repo/evals/results/k4}"
runs_root="${K4_RUNS:-$HOME/forge-runs/k4}"
cell="$branch-$rep"
run_root="$runs_root/$spec/$cell"
work="$run_root/work"
log_dir="$run_root/log"
res="$results_root/$spec/$cell"
model_arg="opus"
token_file="${FORGE_TOKEN_FILE:-$HOME/.forge/oauth_token}"
cli() { node "$k4/lib/cli.mjs" "$@"; }

# ---------- inputs ----------
input_files=()
c_spec=""
case "$branch" in
  A) input_files=("$specs/prompt.md" "$specs/interface.md") ;;
  B)
    if ! c_spec="$(cli b-input "$results_root" "$spec" "$rep")"; then
      [[ $dry -eq 1 ]] || exit 1
      c_spec="$results_root/$spec/C-$rep/spec.md (not available yet)"
    fi
    input_files=("$c_spec" "$specs/interface.md") ;;
  C) input_files=("$specs/prompt.md" "$specs/interface.md" "$specs/answers.md") ;;
esac
build_message() { printf '%s\n\n---\n\n%s\n' "$(cat "${input_files[0]}")" "$(cat "${input_files[1]}")"; }

if [[ $dry -eq 1 ]]; then
  echo "K4 dry run: branch $branch, spec $spec, repetition $rep"
  echo "  work dir:    $work"
  echo "  log dir:     $log_dir"
  echo "  results:     $res"
  printf '  input:       %s\n' "${input_files[@]}"
  if [[ "$branch" == "C" ]]; then
    echo "  command:     thin/run.sh --prompt $specs/prompt.md --attach $specs/interface.md --answers $specs/answers.md --work $work"
  else
    echo "  command:     docker run … forge-eval-runner claude -p <message> --model $model_arg --dangerously-skip-permissions --output-format stream-json --verbose"
    if [[ -f "${input_files[0]}" ]]; then
      echo "  message:     $(build_message | wc -c | tr -d ' ') bytes (input[0] + separator + interface.md)"
    fi
    echo "  follow-up:   at most once, if the final message ends with a question: \"$(node -e 'import("'"$k4"'/lib/k4.mjs").then(m=>console.log(m.NO_ANSWER_REPLY))')\""
  fi
  echo "  scoring:     evals/hidden/score.sh $spec $work $res/score.json"
  [[ -e "$run_root" ]] && echo "  NOTE: $run_root exists; a real run needs --retry (or --score-only)"
  exit 0
fi

docker info >/dev/null 2>&1 || { echo "Docker is not running" >&2; exit 1; }

# ---------- scoring and meta ----------
outcome="" phase="" started_at="" start_s=0 finished_at="" duration_s="" exit_code="" scored_with=""
write_meta() {
  local score_file="$1"
  local args_file="$run_root/meta-args.json"
  local c_sha=""
  [[ -n "$c_spec" ]] && c_sha="$(shasum -a 256 "$c_spec" | cut -d' ' -f1)"
  node -e '
    const [f, ...kv] = process.argv.slice(1);
    const o = {};
    for (let i = 0; i < kv.length; i += 2) o[kv[i]] = kv[i + 1];
    o.inputFiles = JSON.parse(o.inputFiles);
    require("node:fs").writeFileSync(f, JSON.stringify(o));
  ' "$args_file" \
    branch "$branch" spec "$spec" rep "$rep" outcome "$outcome" phase "$phase" \
    startedAt "$started_at" finishedAt "${finished_at:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}" durationS "${duration_s:-$(( $(date +%s) - start_s ))}" \
    forgeCommit "$forge_commit" forgeDirty "$forge_dirty" claudeCodeVersion "$cc_version" \
    work "$work" logDir "$log_dir" resultDir "$res" repo "$repo" modelArg "$model_arg" \
    scoreFile "$score_file" cSpecSha256 "$c_sha" exitCode "$exit_code" scoredWithCommit "$scored_with" \
    inputFiles "$(printf '%s\n' "${input_files[@]}" | node -e 'console.log(JSON.stringify(require("node:fs").readFileSync(0,"utf8").split("\n").filter(Boolean)))')"
  cli meta "$args_file"
}

score_and_finish() {
  finished_at="${finished_at:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"
  duration_s="${duration_s:-$(( $(date +%s) - start_s ))}"
  if [[ "$outcome" == "done" || "$outcome" == "open_issues" || "$outcome" == "stopped" ]]; then
    echo "--- scoring $spec $cell ---"
    if "$repo/evals/hidden/score.sh" "$spec" "$work" "$res/score.json"; then
      write_meta "$res/score.json"
      node -e 'const m=require(process.argv[1]); console.log(`result: ${m.outcome}, ${m.score.passed}/${m.score.total} (${(m.score.passRate*100).toFixed(1)} %), interface check: ${m.interfaceCheck.verdict} (${m.interfaceCheck.reason})`)' "$res/meta.json"
      exit 0
    fi
    write_meta ""
    echo "scoring failed; rerun with --score-only" >&2
    exit 1
  fi
  write_meta ""
  if [[ "$outcome" == "paused_limit" ]]; then
    echo "PAUSED_LIMIT: rerun later with: evals/k4/run.sh $branch $spec $rep --retry" >&2
    exit 3
  fi
  echo "run failed ($outcome); inspect $log_dir and rerun with --retry" >&2
  exit 1
}

forge_commit="$(git -C "$repo" rev-parse HEAD)"
forge_dirty=0
[[ -n "$(git -C "$repo" status --porcelain -- prompts thin evals/specs evals/k4 evals/hidden evals/runner)" ]] && forge_dirty=1
cc_version="$(docker run --rm forge-eval-runner claude --version 2>/dev/null | head -1)"

if [[ $score_only -eq 1 ]]; then
  [[ -f "$res/meta.json" && -d "$work" ]] || { echo "nothing to rescore: $res/meta.json or $work missing" >&2; exit 1; }
  # Keep the run's own timing, Forge commit and exit code; record the commit that scored it.
  read -r outcome phase started_at finished_at duration_s run_commit run_dirty run_exit < <(node -e 'const m=require(process.argv[1]); console.log(m.outcome, m.finalPhase || "-", m.startedAt, m.finishedAt, m.durationS, m.forge.commit, m.forge.dirty ? 1 : 0, m.exitCode ?? "-")' "$res/meta.json")
  [[ "$phase" == "-" ]] && phase=""
  [[ "$run_exit" == "-" ]] || exit_code="$run_exit"
  [[ "$run_commit" == "$forge_commit" ]] || scored_with="$forge_commit"
  forge_commit="$run_commit" forge_dirty="$run_dirty"
  if [[ "$branch" == "C" ]]; then
    # Reclassify from the state file (the classification may have been fixed since the run).
    read -r outcome phase < <(cli thin-outcome "${exit_code:--}" "$work" | node -e 'const o=JSON.parse(require("node:fs").readFileSync(0,"utf8")); console.log(o.outcome, o.phase || "-")')
    [[ "$phase" == "-" ]] && phase=""
  fi
  score_and_finish
fi

# ---------- preconditions ----------
if [[ $forge_dirty -eq 1 && "${K4_ALLOW_DIRTY:-}" != "1" ]]; then
  echo "uncommitted changes in prompts/, thin/, evals/specs, evals/k4, evals/hidden or evals/runner; commit first so the result records the exact Forge version" >&2
  git -C "$repo" status --short -- prompts thin evals/specs evals/k4 evals/hidden evals/runner >&2
  exit 1
fi
[[ -s "$token_file" ]] || { echo "missing token file: $token_file" >&2; exit 1; }
if [[ -e "$run_root" || -e "$res" ]]; then
  [[ $retry -eq 1 ]] || { echo "$cell of $spec has been started before ($run_root); use --retry to archive the attempt and run again" >&2; exit 1; }
  cli check-retry "$res" || exit 1
  ts="$(date +%Y%m%d-%H%M%S)"
  if [[ -e "$run_root" ]]; then mv "$run_root" "$run_root.aborted-$ts"; fi
  if [[ -e "$res" ]]; then mkdir -p "$results_root/aborted"; mv "$res" "$results_root/aborted/$spec-$cell-$ts"; fi
  echo "archived the previous attempt ($ts)"
fi
mkdir -p "$work" "$log_dir" "$res"
started_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
start_s=$(date +%s)
echo "=== K4 $spec $cell (Forge $forge_commit, $cc_version) ==="

# ---------- branch C: thin version ----------
if [[ "$branch" == "C" ]]; then
  set +e
  "$repo/thin/run.sh" --prompt "$specs/prompt.md" --attach "$specs/interface.md" --answers "$specs/answers.md" --work "$work" \
    2>&1 | tee "$log_dir/thin.log"
  code=${PIPESTATUS[0]}
  exit_code="$code"
  set -e
  read -r outcome phase < <(cli thin-outcome "$code" "$work" | node -e 'const o=JSON.parse(require("node:fs").readFileSync(0,"utf8")); console.log(o.outcome, o.phase || "-")')
  [[ "$phase" == "-" ]] && phase=""
  for f in spec.md report.md run.json requirements.json findings.json state.json; do
    [[ -f "$work/.forge/$f" ]] && cp "$work/.forge/$f" "$res/$f"
  done
  [[ -f "$work/.forge/intake/questions.json" ]] && cp "$work/.forge/intake/questions.json" "$res/questions.json"
  score_and_finish
fi

# ---------- branches A and B: plain Claude Code ----------
mkdir -p "$run_root/claude-config"
build_message > "$res/input.md"
run_turn() {
  local turn="$1" msg="$2"; shift 2
  CLAUDE_CODE_OAUTH_TOKEN="$(cat "$token_file")" \
  docker run --rm -i \
    --name "forge-k4-$branch-$spec-$rep-$turn" \
    --cap-drop ALL --security-opt no-new-privileges \
    --memory 6g --cpus 4 \
    -e CLAUDE_CODE_OAUTH_TOKEN \
    -e CLAUDE_CONFIG_DIR=/home/node/.claude-config \
    -v "$work:/work" \
    -v "$run_root/claude-config:/home/node/.claude-config" \
    forge-eval-runner \
    claude -p "$msg" "$@" \
      --model "$model_arg" \
      --dangerously-skip-permissions \
      --output-format stream-json --verbose \
    < /dev/null > "$log_dir/turn-$turn.jsonl" 2> "$log_dir/turn-$turn.stderr" || true
}
turn_state() { cli turn "$log_dir/turn-$1.jsonl" "$log_dir/turn-$1.stderr"; }

run_turn 1 "$(cat "$res/input.md")"
state="$(turn_state 1)"
outcome="$(node -e 'console.log(JSON.parse(process.argv[1]).outcome)' "$state")"
if [[ "$outcome" == "done" && "$(node -e 'console.log(JSON.parse(process.argv[1]).endsWithQuestion)' "$state")" == "true" ]]; then
  session_id="$(jq -r 'select(.type=="system" and .subtype=="init") | .session_id' "$log_dir/turn-1.jsonl" | head -1)"
  reply="$(node -e 'import(process.argv[1]).then(m=>console.log(m.NO_ANSWER_REPLY))' "$k4/lib/k4.mjs")"
  echo "the run ended with a question; continuing once with the fixed reply"
  run_turn 2 "$reply" --resume "$session_id"
  outcome="$(node -e 'console.log(JSON.parse(process.argv[1]).outcome)' "$(turn_state 2)")"
fi
jq -r 'select(.type=="result") | .result' "$log_dir"/turn-*.jsonl | tail -20
score_and_finish
