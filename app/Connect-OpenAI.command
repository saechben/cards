#!/bin/zsh
# Development only. Never pass a key as a command argument or print its value.
set -eu
cd "${0:A:h}"
umask 077
if [[ -e .dev.vars ]]; then
  echo 'app/.dev.vars already exists. Edit OPENAI_API_KEY there, then check the connection in Dear Memori.'
  exit 0
fi
echo 'Connect Dear Memori to the OpenAI API for billable interviews and card creation.'
echo 'This stores the key in app/.dev.vars on this Mac, outside Git.'
read -rs 'key?OpenAI project key (hidden, Return to cancel): '
echo
[[ -n "$key" ]] || exit 0
if [[ "$key" != sk-* || "$key" == *[^a-zA-Z0-9_-]* ]]; then
  echo 'That doesn’t look like a project key. No file was written.'
  exit 1
fi
setopt noclobber
printf 'OPENAI_API_KEY=%s\n' "$key" > .dev.vars
unset key
echo 'Key saved. Click Check connection in Dear Memori.'
