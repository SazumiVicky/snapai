#!/usr/bin/env bash
cd /workspace/snapai || exit 1
if [ -f light_server.pid ] && kill -0 "$(cat light_server.pid)" 2>/dev/null && tr '\0' ' ' < "/proc/$(cat light_server.pid)/cmdline" | grep -q 'light_server.js'; then
  kill -TERM "$(cat light_server.pid)"
  sleep 2
fi
export PORT="${PORT:-3002}"
export CDP_PORT="${CDP_PORT:-9444}"
nohup node light_server.js >> /workspace/snapai/light_server.log 2>&1 &
echo $! > /workspace/snapai/light_server.pid
echo "snapai light pid $! port $PORT cdp $CDP_PORT"
