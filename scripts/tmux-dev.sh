#!/usr/bin/env bash
set -e

# Verify that script is running inside tmux environment
if [ -z "$TMUX" ]; then
  echo "❌ Error: 'make tmux-dev' must be executed inside a tmux session."
  echo "Please open tmux first by running 'tmux', then execute 'make tmux-dev'."
  exit 1
fi

# Define nvm loader command string
NVM_CMD='export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"; nvm use > /dev/null;'

echo "⚡ Launching NostrBridge development environment in tmux split panes..."

# Split current window horizontally for Dashboard (Pane 2)
tmux split-window -h "bash -c '$NVM_CMD pnpm --filter @nostrbridge/dashboard dev; exec bash'"

# Split window vertically for Landing Site (Pane 3)
tmux split-window -v "bash -c '$NVM_CMD pnpm --filter @nostrbridge/landing dev; exec bash'"

# Arrange panes evenly in a clean tiled layout
tmux select-layout tiled

# Run API Worker in the original current pane (Pane 1)
bash -c "$NVM_CMD pnpm --filter @nostrbridge/api dev"
