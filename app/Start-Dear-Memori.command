#!/bin/zsh
# Start the loopback preview from Finder and keep it available in this terminal.
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "${0:A:h}"
if curl --silent --fail --max-time 2 http://127.0.0.1:8350/api/config >/dev/null; then
  echo 'Dear Memori is already running at http://127.0.0.1:8350/#create'
  exit 0
fi
echo 'Keep this window open while you use Dear Memori. Press Control-C to stop.'
exec npm run dev
