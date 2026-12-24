# Forge container (SPEC ch. 12): Engine, CLI and agents. Only the project folder is mounted.
# No Docker socket, not privileged. Agents run as the unprivileged "agent" user.
FROM node:26-bookworm

RUN apt-get update \
 && apt-get install -y --no-install-recommends git python3 python3-venv python3-pip ca-certificates jq ripgrep \
 && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.23.0

# The Engine runs as root with a few capabilities (set by bin/forge); agents run as "agent".
RUN groupadd -g 2000 agents && useradd -u 2001 -g agents -m -d /home/agent -s /bin/bash agent

WORKDIR /opt/forge
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json forge.config.yaml ./
COPY packages ./packages
COPY apps ./apps
COPY prompts ./prompts
RUN pnpm install --frozen-lockfile --prod \
 && printf '#!/bin/sh\nexec node /opt/forge/apps/cli/src/main.ts "$@"\n' > /usr/local/bin/forge \
 && chmod 755 /usr/local/bin/forge

ENV IS_SANDBOX=1
WORKDIR /project
CMD ["sleep", "infinity"]
