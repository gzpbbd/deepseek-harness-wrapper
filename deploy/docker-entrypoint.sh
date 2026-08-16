#!/bin/sh
# Container entrypoint: start DeepSeek Harness in the background, wait for it
# to answer on 3080, then run the auth gateway as the foreground process.
set -e

# 1) Start DeepSeek Harness (background; log to file, inspect via docker exec).
nohup dsh web > /var/log/dsh-web.log 2>&1 &

# 2) Wait for the Harness to answer on 3080 (up to 90 s).
i=0
while [ "$i" -lt 90 ]; do
  if curl -sf -o /dev/null http://127.0.0.1:3080/ 2>/dev/null; then
    echo "DeepSeek Harness is up on http://127.0.0.1:3080"
    break
  fi
  i=$((i + 1))
  sleep 1
done

# 3) Run the auth gateway as PID 1 (container lifecycle follows it).
exec node /app/server/dist/main.js
