#!/data/data/com.termux/files/usr/bin/bash
# 在 Termux 里执行一次：
#   git clone https://github.com/tsjy-cpu/dsh-go-termux-bridge.git ~/dsh-go-termux-bridge
#   bash ~/dsh-go-termux-bridge/termux/termux-setup.sh
set -e

SRC="$(cd "$(dirname "$0")" && pwd)"
B="$HOME/storage/shared/Download/DSH-Go/bridge"

# 1) 共享存储
if [ ! -d "$HOME/storage/shared" ]; then
  command -v termux-setup-storage >/dev/null 2>&1 && termux-setup-storage 2>/dev/null || true
  sleep 1
fi
[ -d "$HOME/storage/shared" ] || { echo "无法访问共享存储，请先在 Termux 里运行 termux-setup-storage"; exit 1; }
mkdir -p "$B"/{inbox,running,outbox,done,go,gooutbox,log}

# 2) 基础组件
pkg install -y bash coreutils >/dev/null 2>&1 || true

# 3) 安装 agent 与客户端到 PATH
mkdir -p "$PREFIX/bin"
cp -f "$SRC/termux-agent.sh" "$PREFIX/bin/dsh-bridge-agent"
cp -f "$SRC/termux-call-go"  "$PREFIX/bin/termux-call-go"
cp -f "$SRC/start-agent.sh"  "$PREFIX/bin/dsh-bridge-restart"
chmod 755 "$PREFIX/bin/dsh-bridge-agent" "$PREFIX/bin/termux-call-go" "$PREFIX/bin/dsh-bridge-restart"

# 4) termux-services 服务（runsv 监管 + 被杀自动重启）
if pkg install -y termux-services >/dev/null 2>&1; then
  SVC="$PREFIX/var/service/dshbridge"
  mkdir -p "$SVC"
  cat > "$SVC/run" <<'EOF'
#!/data/data/com.termux/files/usr/bin/sh
exec /data/data/com.termux/files/usr/bin/bash /data/data/com.termux/files/usr/bin/dsh-bridge-agent
EOF
  chmod 755 "$SVC/run"
  rm -f "$SVC/down"
  "$PREFIX/bin/service-daemon" start >/dev/null 2>&1 || true
  sleep 1
  export SVDIR=$PREFIX/var/service
  sv restart dshbridge >/dev/null 2>&1 || sv up dshbridge >/dev/null 2>&1 || true
fi

# 5) Termux:Boot 开机脚本（需安装 Termux:Boot 并打开过一次）
mkdir -p "$HOME/.termux/boot"
cp -f "$SRC/boot-start-dshbridge.sh" "$HOME/.termux/boot/start-dshbridge.sh"
chmod 755 "$HOME/.termux/boot/start-dshbridge.sh"

termux-wake-lock 2>/dev/null || true
sleep 1

echo
echo "== Termux 侧安装完成 =="
ps -eo pid,args 2>/dev/null | grep -v grep | grep dsh-bridge-agent | head -3 || true
echo
echo "已安装："
echo "  dsh-bridge-agent      常驻 agent"
echo "  termux-call-go        让 dsh-go 的 Ubuntu 执行命令"
echo "  dsh-bridge-restart    重启 agent"
echo "  ~/.termux/boot/start-dshbridge.sh   开机自启（需 Termux:Boot）"
