#!/usr/bin/env bash
# 在 dsh-go 的 Ubuntu（本机引擎环境）里执行一次：
#   git clone https://github.com/<you>/dsh-go-termux-bridge.git ~/dsh-go-termux-bridge
#   bash ~/dsh-go-termux-bridge/dsh-go/install.sh
set -e

SRC="$(cd "$(dirname "$0")" && pwd)"
B=/sdcard/Download/DSH-Go/bridge
DSH_HOME="${DSH_HOME:-$HOME/.dsh}"

# 1) 共享目录（与 Termux 侧共用）
mkdir -p "$B"/{inbox,running,outbox,done,go,gooutbox,log}

# 2) 安装客户端与 agent
install -m 755 "$SRC/dshx" /usr/local/bin/dshx
install -m 755 "$SRC/dsh-go-bridge-agent" /usr/local/bin/dsh-go-bridge-agent

# 3) 安装随引擎启动的插件
PLUG="$DSH_HOME/dsh-go/plugins/local-bridge-agent"
mkdir -p "$(dirname "$PLUG")"
rm -rf "$PLUG"
cp -r "$SRC/local-bridge-agent" "$PLUG"

# 4) 注册到 web profile（引擎使用的 profile）
dsh plugin --profile web add "$PLUG"

echo
echo "== dsh-go 侧安装完成 =="
echo "  dshx                     dsh-go → Termux"
echo "  /usr/local/bin/dsh-go-bridge-agent   常驻 agent（由插件拉起）"
echo "  插件：$PLUG"
echo "输入框上方应出现状态条「Termux 桥接 运行中」。"
