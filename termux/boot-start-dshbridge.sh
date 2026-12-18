#!/data/data/com.termux/files/usr/bin/sh
# 由 Termux:Boot 开机执行（放在 ~/.termux/boot/）
export PREFIX=/data/data/com.termux/files/usr
export SVDIR=$PREFIX/var/service
export LOGDIR=$PREFIX/var/log
termux-wake-lock 2>/dev/null
"$PREFIX/bin/service-daemon" start >/dev/null 2>&1
