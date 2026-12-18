#!/data/data/com.termux/files/usr/bin/bash
# Termux 常驻：执行 /sdcard/Download/DSH-Go/bridge/inbox/*.req
# 每条命令独立子进程 + 超时，单条挂死不会阻塞后续
B="$HOME/storage/shared/Download/DSH-Go/bridge"
mkdir -p "$B"/{inbox,running,outbox,done,log}
echo "[agent] pid=$$ start $(date '+%F %T')" >> "$B/log/agent.log"

run_one() {
  local f="$1" id="$2" tmo=60 asked
  mv "$f" "$B/running/$id.req" 2>/dev/null || return
  asked=$(sed -n '1s/^#timeout=\([0-9]\{1,5\}\).*/\1/p' "$B/running/$id.req" 2>/dev/null)
  [ -n "$asked" ] && tmo="$asked"
  (
    cd "$HOME" 2>/dev/null || cd /
    timeout -k 5 "$tmo" bash "$B/running/$id.req"
  ) > "$B/outbox/$id.out" 2>&1
  local rc=$?
  [ "$rc" -eq 124 ] && echo "[timeout ${tmo}s]" >> "$B/outbox/$id.out"
  printf '%s' "$rc" > "$B/outbox/$id.rc"
  mv "$B/running/$id.req" "$B/done/$id.req" 2>/dev/null
}

while :; do
  for f in "$B"/inbox/*.req; do
    [ -e "$f" ] || continue
    id="${f##*/}"; id="${id%.req}"
    run_one "$f" "$id" &
    while [ "$(jobs -rp | wc -l)" -ge 4 ]; do sleep 0.2; done
  done
  sleep 0.5
done
