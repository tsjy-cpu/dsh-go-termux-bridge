#!/data/data/com.termux/files/usr/bin/bash
# 手动（重）启动 dsh-bridge-agent：优先走 termux-services 监管
export PREFIX=/data/data/com.termux/files/usr
export SVDIR=$PREFIX/var/service
export LOGDIR=$PREFIX/var/log
SVC="$SVDIR/dshbridge"

if [ -d "$SVC" ]; then
  "$PREFIX/bin/service-daemon" start >/dev/null 2>&1 || true
  sv restart dshbridge >/dev/null 2>&1 || sv up dshbridge >/dev/null 2>&1 || true
  sleep 1.5
  sv status dshbridge 2>&1
  exit 0
fi

setsid nohup "$PREFIX/bin/dsh-bridge-agent" </dev/null >/dev/null 2>&1 &
sleep 1.5
ps -eo pid,args 2>/dev/null | grep -v grep | grep dsh-bridge-agent | head -3
