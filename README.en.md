# dsh-go ⇄ Termux Bridge (No SSH)

[![GitHub stars](https://img.shields.io/github/stars/tsjy-cpu/dsh-go-termux-bridge?style=flat-square)](https://github.com/tsjy-cpu/dsh-go-termux-bridge/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Android%20%7C%20aarch64-blue.svg)]()
[English](README.en.md) | [中文](README.md)

A bidirectional command bridge between **dsh-go** (local engine, proot Ubuntu) and **Termux** on Android — **without SSH, root, or opening any port**.

Both sides run a small resident agent and exchange jobs through a **shared-storage mailbox** (`/sdcard/Download/DSH-Go/bridge`).

- `dshx 'cmd'` — run a command in Termux from dsh-go
- `termux-call-go 'cmd'` — run a command in dsh-go's Ubuntu from Termux
- Auto-start, self-healing watchdog, single instance, per-command timeout

## Why not SSH?

dsh-go's engine runs in a proot Ubuntu (root), while Termux is another Android app with a different uid. The proot environment cannot see Termux's private directory and has no binder to send intents. The only shared place is `/sdcard`, so the bridge uses a file-based mailbox there.

```
dshx 'cmd'
  → write inbox/<id>.req
  → Termux agent atomically claims it with mv → running/<id>.req
  → timeout bash → outbox/<id>.out + <id>.rc
  → dshx polls and returns output + exit code
```

The reverse direction is symmetric (`go/<id>.req` → `gooutbox/`).

## Features

| Feature | How |
|---|---|
| Atomic claim | `mv` on the same filesystem; only one agent can win |
| Noexec-safe | `/sdcard` is noexec, so clients live in `$PREFIX/bin` and `/usr/local/bin`; only data files go to shared storage |
| Timeout | 60 s default; put `#timeout=N` on the first line of a command to override |
| Concurrency | Up to 4 concurrent commands on the Termux side; a hung command cannot block the rest |
| Single instance | `flock` on the dsh-go side agent |
| Auto-start | Termux: Termux:Boot + termux-services (runsv); dsh-go: engine plugin |

## Test screenshots (real output)

Rendered from actual `dshx` / `termux-call-go` runs (2026-12-18, Xiaomi 2201122C / Android 15 / Termux 0.118.3.70):

![dshx battery](docs/screenshots/01-dshx-battery.png)

![dshx device](docs/screenshots/02-dshx-device.png)

![reverse chain](docs/screenshots/03-reverse-chain.png)

![termux service](docs/screenshots/04-termux-service.png)

## Install

### Termux side

```bash
pkg install -y git
git clone https://github.com/tsjy-cpu/dsh-go-termux-bridge.git ~/dsh-go-termux-bridge
bash ~/dsh-go-termux-bridge/termux/termux-setup.sh
```

This installs `dsh-bridge-agent`, `termux-call-go`, and `dsh-bridge-restart` into `$PREFIX/bin`, registers the `dshbridge` termux-services service, and places a boot script in `~/.termux/boot/`.

For auto-start after reboot, install **Termux:Boot** (same signature/source as Termux) and open it once. Without Termux:Boot, opening Termux once after reboot also starts the agent.

### dsh-go side (Ubuntu)

```bash
git clone https://github.com/tsjy-cpu/dsh-go-termux-bridge.git ~/dsh-go-termux-bridge
bash ~/dsh-go-termux-bridge/dsh-go/install.sh
```

This installs `dshx`, `dsh-go-bridge-agent`, and registers the `local-bridge-agent` plugin into the `web` profile. A status strip "Termux bridge up" appears above the input box.

## Usage

```bash
# dsh-go → Termux
dshx 'termux-battery-status'
dshx 'ls -la ~'

# long-running command (first line sets timeout in seconds)
dshx '#timeout=300
pkg upgrade -y'

# Termux → dsh-go
termux-call-go 'ls /root/workspace'
termux-call-go 'dsh --version'
```

Exit codes are passed through unchanged. Wrap the whole command in single quotes; use double quotes inside.

## Notes

- The shared `.req` files are executable scripts run as each side's user (Termux uid 10653, Ubuntu root). Anyone who can write `/sdcard/Download/DSH-Go/bridge/` can submit commands. Disable the service/plugin when not needed.
- Intended for command output, not large file transfer (put large files directly on `/sdcard`).
- Default timeout: 60 s on the Termux side (`#timeout=N` overrides), 60 s on the dsh-go side.

## License

MIT
