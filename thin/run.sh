#!/usr/bin/env bash
# Start the thin version in the isolated eval container.
#
#   thin/run.sh --prompt <prompt.md> --work <project-dir> [--attach <file>]... [--answers <answers.md>]
#
# --answers switches to eval mode: the answers file is piped to the engine on stdin (it is never
# on the container's disk, so agents cannot read it) and approvals are automatic. Without it the
# run is interactive in this terminal.
# Token: ~/.forge/oauth_token (output of `claude setup-token`).
set -euo pipefail

forge="$(cd "$(dirname "$0")/.." && pwd)"
prompt="" work="" answers="" attach=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --prompt) prompt="$2"; shift 2 ;;
    --work) work="$2"; shift 2 ;;
    --attach) attach+=("$2"); shift 2 ;;
    --answers) answers="$2"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[[ -f "$prompt" && -n "$work" ]] || { echo "usage: run.sh --prompt <file> --work <dir> [--attach <file>]... [--answers <file>]" >&2; exit 2; }
token_file="${FORGE_TOKEN_FILE:-$HOME/.forge/oauth_token}"
[[ -s "$token_file" ]] || { echo "missing token file: $token_file" >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker is not running" >&2; exit 1; }
mkdir -p "$work"
[[ -z "$(ls -A "$work")" ]] || { echo "work dir must be empty: $work" >&2; exit 1; }
work="$(cd "$work" && pwd)"

mounts=(-v "$work:/work" -v "$forge/thin:/forge/thin:ro" -v "$forge/prompts:/forge/prompts:ro" -v "$(cd "$(dirname "$prompt")" && pwd)/$(basename "$prompt"):/input/prompt.md:ro")
for a in ${attach[@]+"${attach[@]}"}; do
  mounts+=(-v "$(cd "$(dirname "$a")" && pwd)/$(basename "$a"):/input/attachments/$(basename "$a"):ro")
done

args=(node /forge/thin/run.mjs --project /work --prompt /input/prompt.md --attachments /input/attachments)
tty=(-it)
if [[ -n "$answers" ]]; then
  args+=(--answers-stdin --auto-approve)
  tty=(-i)
fi

run() {
  CLAUDE_CODE_OAUTH_TOKEN="$(cat "$token_file")" \
  docker run --rm "${tty[@]}" \
    --cap-drop ALL --security-opt no-new-privileges --memory 6g --cpus 4 \
    -e CLAUDE_CODE_OAUTH_TOKEN -e CLAUDE_CONFIG_DIR=/home/node/.claude-config \
    "${mounts[@]}" \
    -w /work \
    forge-eval-runner \
    "${args[@]}"
}
if [[ -n "$answers" ]]; then run < "$answers"; else run; fi
