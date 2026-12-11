#!/bin/bash
# Launcher used inside the container image.
#
# On top of pointing mwoffliner at the Redis socket started by the entrypoint, this computes the V8
# memory limits from the memory and stack budgets of the container (see src/limits.ts) and starts node
# with them. This has to happen here rather than in mwoffliner itself because V8 reads
# --max-old-space-size and --stack-size when the process starts.
set -e

# /usr/local/bin/mwoffliner is the npm shim, which points at the installed lib/cli.js
MWOFFLINER_CLI="$(readlink -f /usr/local/bin/mwoffliner)"
if [ ! -f "$MWOFFLINER_CLI" ]; then
  echo "mwoffliner is not installed at the expected location" >&2
  exit 1
fi

# Failing to size the heap and the stack is not worth refusing to scrape, node has its own defaults
if ! NODE_FLAGS="$(node "$(dirname "$MWOFFLINER_CLI")/limits.js" "$@")"; then
  echo "Failed to compute node memory limits, falling back to node defaults" >&2
  NODE_FLAGS=""
fi

# NODE_FLAGS is deliberately unquoted, it holds several flags
# shellcheck disable=SC2086
exec node $NODE_FLAGS --enable-source-maps "$MWOFFLINER_CLI" --redis="$REDIS" "$@"
