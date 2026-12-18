// dsh-go ⇄ Termux 无 SSH 互通桥
// 随 dsh-go 引擎启动：把 Termux 侧脚本写到共享存储，并常驻执行 Termux 投递的命令。
import { spawn, execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-go-termux-bridge'

const PKG = dirname(dirname(fileURLToPath(import.meta.url)))
const BRIDGE = process.env.DSH_GO_BRIDGE_DIR || '/sdcard/Download/DSH-Go/bridge'
const AGENT = join(PKG, 'dsh-go', 'dsh-go-bridge-agent')
const TERMUX_FILES = [
  'termux-setup.sh',
  'termux-agent.sh',
  'termux-call-go',
  'start-agent.sh',
  'boot-start-dshbridge.sh',
]
const DIRS = ['inbox', 'running', 'outbox', 'done', 'go', 'gooutbox', 'log']

function available() {
  try {
    mkdirSync(BRIDGE, { recursive: true })
    return true
  } catch {
    return false
  }
}

function ensureLayout() {
  if (!available()) return false
  for (const dir of DIRS) {
    try { mkdirSync(join(BRIDGE, dir), { recursive: true }) } catch {}
  }
  for (const file of TERMUX_FILES) {
    const src = join(PKG, 'termux', file)
    if (!existsSync(src)) continue
    try { copyFileSync(src, join(BRIDGE, file)) } catch {}
  }
  // dshx：dsh-go → Termux 客户端；装进 PATH 便于直接调用
  const dshx = join(PKG, 'dsh-go', 'dshx')
  if (existsSync(dshx)) {
    try { copyFileSync(dshx, join(BRIDGE, 'dshx')) } catch {}
    try { copyFileSync(dshx, '/usr/local/bin/dshx') } catch {}
  }
  try {
    writeFileSync(
      join(BRIDGE, 'TERMUX-SETUP.txt'),
      [
        '在 Termux 里执行一次（安装 Termux 侧 agent）：',
        '  bash ~/storage/shared/Download/DSH-Go/bridge/termux-setup.sh',
        '',
        '之后在 dsh-go 里用：',
        '  dshx \'termux-battery-status\'',
        '在 Termux 里用：',
        '  termux-call-go \'ls /root/workspace\'',
        '',
        'dshx 由插件提供，位置：/usr/local/bin/dshx（旧版安装）或本插件包内。',
      ].join('\n'),
      'utf8',
    )
  } catch {}
  return true
}

function findAgentPids() {
  try {
    const out = execFileSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' })
    return out.split('\n')
      .filter((line) => line.includes('dsh-go-bridge-agent') && !line.includes('grep'))
      .map((line) => Number(line.trim().split(/\s+/)[0]))
      .filter((pid) => Number.isFinite(pid) && pid > 0)
  } catch {
    return []
  }
}

let child = null

function ensureAgent() {
  if (!existsSync(AGENT)) return
  if (findAgentPids().length > 0) return
  try {
    child = spawn('bash', [AGENT], {
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, DSH_GO_BRIDGE_DIR: BRIDGE },
    })
    child.unref()
  } catch {}
}

export function apply(ctx) {
  ctx.effect(() => {
    ensureLayout()
    ensureAgent()
    const timer = setInterval(() => {
      ensureLayout()
      ensureAgent()
    }, 30_000)
    return () => {
      clearInterval(timer)
      if (child && child.pid) {
        try { process.kill(child.pid, 'SIGTERM') } catch {}
      }
    }
  }, 'termux-bridge-agent')

  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('bridge', (scope, emit, caps) => {
      const zh = !String(caps.locale || '').startsWith('en')
      const tick = () => {
        const ok = available() && findAgentPids().length > 0
        emit({
          text: zh
            ? (ok ? 'Termux 桥接 运行中' : 'Termux 桥接 未运行')
            : (ok ? 'Termux bridge up' : 'Termux bridge down'),
          icon: 'terminal',
          tone: ok ? 'good' : 'warn',
        })
      }
      tick()
      const timer = setInterval(tick, 30_000)
      return () => clearInterval(timer)
    })

    ctx.dshGo.on('bridge', (scope, event) => {
      const zh = !String(event.locale || '').startsWith('en')
      if (!available()) {
        return { toast: zh ? '仅支持 dsh-go 安卓本机引擎（没有 /sdcard）' : 'Android dsh-go local engine only (no /sdcard)' }
      }
      const pids = findAgentPids()
      return {
        toast: pids.length
          ? (zh ? `桥接运行中 pid ${pids[0]}` : `Bridge running, pid ${pids[0]}`)
          : (zh ? '桥接未运行' : 'Bridge is not running'),
      }
    })

    ctx.dshGo.panel('bridge_help', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || '').startsWith('en')
        return {
          type: 'stack',
          title: zh ? 'Termux 桥接' : 'Termux Bridge',
          children: [
            {
              type: 'text',
              text: zh
                ? '不用 SSH：dsh-go 与 Termux 通过共享存储的文件邮箱双向执行命令。'
                : 'No SSH: dsh-go and Termux run commands both ways through a shared-storage mailbox.',
            },
            {
              type: 'keyValue',
              items: zh
                ? [
                    ['共享目录', '/sdcard/Download/DSH-Go/bridge'],
                    ['Termux 路径', '~/storage/shared/Download/DSH-Go/bridge'],
                    ['dsh-go → Termux', "dshx 'termux-battery-status'"],
                    ['Termux → dsh-go', "termux-call-go 'ls /root/workspace'"],
                  ]
                : [
                    ['Shared dir', '/sdcard/Download/DSH-Go/bridge'],
                    ['Termux path', '~/storage/shared/Download/DSH-Go/bridge'],
                    ['dsh-go → Termux', "dshx 'termux-battery-status'"],
                    ['Termux → dsh-go', "termux-call-go 'ls /root/workspace'"],
                  ],
            },
            {
              type: 'steps',
              items: [
                {
                  label: zh ? '在 Termux 执行一次安装脚本' : 'Run the setup script once in Termux',
                  status: 'current',
                  detail: 'bash ~/storage/shared/Download/DSH-Go/bridge/termux-setup.sh',
                },
                {
                  label: zh ? '安装 Termux:Boot 并重启手机（可选，开机自启）' : 'Install Termux:Boot and reboot (optional)',
                  status: 'todo',
                },
                {
                  label: zh ? '在 dsh-go 里执行 dshx 验证' : 'Run dshx in dsh-go to verify',
                  status: 'todo',
                },
              ],
            },
          ],
        }
      },
    })
  })
}
