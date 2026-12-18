# dsh-go ⇄ Termux 无 SSH 互通桥

[![GitHub stars](https://img.shields.io/github/stars/tsjy-cpu/dsh-go-termux-bridge?style=flat-square)](https://github.com/tsjy-cpu/dsh-go-termux-bridge/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Android%20%7C%20aarch64-blue.svg)]()
[![DSH](https://img.shields.io/badge/DSH-0.3.x-6f42c1.svg)]()
[English](README.en.md) | 中文

在 **dsh-go（本机引擎，proot Ubuntu）** 与 **Termux** 之间建立双向命令通道：

- 不需要 SSH，不需要 root，不需要开端口
- 走 Android 共享存储 `/sdcard` 上的「文件邮箱」，两侧各有一个常驻 agent
- 双向：`dshx` 让 dsh-go 操作 Termux，`termux-call-go` 让 Termux 操作 dsh-go
- 自动拉起、被杀自愈、单实例

> 适用：Android 上装了 dsh-go（本机引擎）和 Termux 的手机。

---

## 原理

dsh-go 的引擎跑在 proot Ubuntu 里，Termux 是另一个 Android 应用（不同 uid）。
proot 里看不到 Termux 的私有目录，也没有 binder 可发 intent，因此两者唯一的公共位置是 `/sdcard`。

```
dshx '命令'
  → 写入  /sdcard/Download/DSH-Go/bridge/inbox/<id>.req
  → Termux agent 用 mv 原子抢占到 running/<id>.req
  → timeout bash 执行 → outbox/<id>.out + <id>.rc
  → dshx 轮询取回输出与退出码
```

反向完全对称：`termux-call-go` 写 `go/<id>.req`，dsh-go 侧 agent 执行并写 `gooutbox/`。

设计要点：

| 点 | 做法 |
|---|---|
| 原子抢占 | 同一文件系统内 `mv` 原子，多 agent 同时扫也只有一个成功 |
| noexec | `/sdcard` 不能直接执行脚本，客户端装在各自可执行目录，共享目录只放数据 |
| 超时 | Termux 侧默认 60 秒，脚本第一行写 `#timeout=N` 覆盖；超时返回 124 |
| 并发 | Termux 侧最多 4 条并发，一条挂死不影响其他 |
| 单实例 | dsh-go 侧 agent 用 `flock` |
| 自启 | Termux：Termux:Boot + termux-services（runsv）；dsh-go：引擎插件 `local-bridge-agent` |

---


## 测试截图（真实运行输出）

以下截图由本机实际执行 `dshx` / `termux-call-go` 的输出渲染而来（2026-12-18，小米 2201122C / Android 15 / Termux 0.118.3.70）：

**dsh-go → Termux：读取 termux-api 电池状态**

![dshx battery](docs/screenshots/01-dshx-battery.png)

**dsh-go → Termux：设备信息、内核、包数量与存储**

![dshx device](docs/screenshots/02-dshx-device.png)

**双向链路：dsh-go → Termux → termux-call-go → dsh-go**

![reverse chain](docs/screenshots/03-reverse-chain.png)

**Termux 侧：termux-services 监管 + 反向调用 dsh-go**

![termux service](docs/screenshots/04-termux-service.png)

## 目录结构

```
termux/                    # 装到 Termux
  termux-setup.sh          # 一键安装（复制 agent/客户端、注册服务、放 boot 脚本）
  termux-agent.sh          # 常驻 agent：执行 inbox/*.req
  termux-call-go           # 客户端：让 dsh-go 执行命令
  start-agent.sh           # 手动重启 agent
  boot-start-dshbridge.sh  # Termux:Boot 开机脚本
dsh-go/                    # 装到 dsh-go 的 Ubuntu
  install.sh               # 一键安装（dshx、agent、插件）
  dshx                     # 客户端：让 Termux 执行命令
  dsh-go-bridge-agent      # 常驻 agent：执行 go/*.req
  local-bridge-agent/      # 随引擎启动 agent 的插件
```

---

## 安装

### 1. Termux 侧

```bash
pkg install -y git
git clone https://github.com/tsjy-cpu/dsh-go-termux-bridge.git ~/dsh-go-termux-bridge
bash ~/dsh-go-termux-bridge/termux/termux-setup.sh
```

会做：

- 申请存储权限（`termux-setup-storage`）
- 创建共享目录 `/sdcard/Download/DSH-Go/bridge/`
- 把 `dsh-bridge-agent`、`termux-call-go`、`dsh-bridge-restart` 装进 `$PREFIX/bin`
- 用 termux-services 注册 `dshbridge` 服务（runsv 监管）
- 把开机脚本放到 `~/.termux/boot/start-dshbridge.sh`

**开机自启**：安装 **Termux:Boot**（必须与 Termux 同源、签名一致），打开一次，然后重启手机。
没有 Termux:Boot 时，打开一次 Termux 也会自动拉起 agent。

### 2. dsh-go 侧（Ubuntu）

```bash
git clone https://github.com/tsjy-cpu/dsh-go-termux-bridge.git ~/dsh-go-termux-bridge
bash ~/dsh-go-termux-bridge/dsh-go/install.sh
```

会安装 `dshx`、`dsh-go-bridge-agent`，并把插件 `local-bridge-agent` 注册到 web profile。
装好后输入框上方会出现状态条「Termux 桥接 运行中」。

---

## 使用

### dsh-go → Termux

```bash
dshx 'termux-battery-status'
dshx 'ls -la ~'
dshx 'pkg list-installed | head'
dshx 'echo "中文" > ~/t.txt; cat ~/t.txt; rm ~/t.txt'
```

整条命令用单引号包住；命令内部需要引号时用双引号。退出码原样返回。

长任务在第一行写超时（秒）：

```bash
dshx '#timeout=300
pkg upgrade -y'
```

### Termux → dsh-go

```bash
termux-call-go 'ls /root/workspace'
termux-call-go 'dsh --version'
```

### 状态与排障

| 现象 | 检查 | 处理 |
|---|---|---|
| `dshx` 超时 rc=124 | Termux 里 `sv status dshbridge` | 在 Termux 执行 `dsh-bridge-restart` |
| `termux-call-go` 超时 | dsh-go 里 `ps -ef \| grep dsh-go-bridge-agent` | 检查插件是否启用 |
| 命令输出 `[timeout Ns]` | 命令本身超时 | 第一行加 `#timeout=更大秒数` |
| 重启后不通 | Termux:Boot 是否装好并打开过 | 打开一次 Termux 即可自动拉起 |

日志：

- Termux 侧：`/sdcard/Download/DSH-Go/bridge/log/agent.log`
- dsh-go 侧：`/sdcard/Download/DSH-Go/bridge/log/go-agent.log`

---

## 卸载

- Termux：`sv down dshbridge; sv-enable -d dshbridge`（或删除 `$PREFIX/var/service/dshbridge`），删 `$PREFIX/bin/dsh-bridge-agent`、`$PREFIX/bin/termux-call-go`、`~/.termux/boot/start-dshbridge.sh`
- dsh-go：`dsh plugin --profile web remove local-bridge-agent`，删 `/usr/local/bin/dshx`、`/usr/local/bin/dsh-go-bridge-agent`
- 共享目录：`/sdcard/Download/DSH-Go/bridge/` 可整体删除

---

## 注意

- 共享目录里的 `.req` 就是可执行脚本，两边都以各自用户身份执行，没有额外沙箱；任何能写该目录的应用都能投递命令。不需要时停用服务/插件。
- 只适合命令输出，不适合传大文件（大文件直接放 `/sdcard`）。
- 默认超时：Termux 侧 60 秒（`#timeout=N` 可改），dsh-go 侧 60 秒。

---

## License

MIT

## 网络提示

如果所在网络访问不了 `github.com`，可让 git 走 SSH 443 端口（`ssh.github.com`）：

```bash
git config --global url."ssh://git@ssh.github.com:443/".insteadOf "git@github.com:"
```

或直接 `git clone https://github.com/tsjy-cpu/dsh-go-termux-bridge.git`。

---

## 在 dsh-go 的 Ubuntu 里直接操作 GitHub（不走 Termux）

dsh-go 的 Ubuntu 环境如果访问不了 `github.com:443`，可走 GitHub 的 SSH 443 端口：

```sshconfig
# ~/.ssh/config
Host github.com
  HostName ssh.github.com
  Port 443
  User git
  IdentityFile ~/.ssh/id_ed25519
  IdentitiesOnly yes
```

配置好密钥后验证：

```bash
ssh -T git@github.com
# Hi <user>! You've successfully authenticated...
git clone git@github.com:<user>/dsh-go-termux-bridge.git
```

以后在 Ubuntu 里改完直接：

```bash
git add -A && git commit -m "..." && git push
```

---

## 从插件市场 / npm 安装（推荐）

插件市场只接收已发布到 npm 的 DSH bundle，本仓库根目录已按此打包，包名 `dsh-go-termux-bridge`。

1. 在 DSH Go：**设置 → 插件 → 插件市场 → DSH Go 市场**，搜索「Termux 互通桥」并安装到本机，然后重启引擎。
2. 安装后插件会把 Termux 侧脚本写到 `/sdcard/Download/DSH-Go/bridge/`，并自动拉起 Ubuntu 侧 agent。
3. 在 Termux 里执行一次（安装 Termux 侧 agent）：

   ```bash
   bash ~/storage/shared/Download/DSH-Go/bridge/termux-setup.sh
   ```

4. 需要开机自启时安装 **Termux:Boot** 并打开一次；不需要则每次重启后打开一次 Termux 也会自动拉起。
5. 验证：在 dsh-go 里执行 `dshx 'termux-battery-status'`。

命令行安装同样可以：

```bash
dsh plugin --profile web add dsh-go-termux-bridge
```

---

如果这个项目帮到你，点个 **Star** ⭐ 支持一下；有使用问题或建议欢迎开 Issue。
