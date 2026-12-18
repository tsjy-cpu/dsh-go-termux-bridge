// 随 dsh-go 引擎自动启动 Termux 桥接 agent（dsh-go → Termux 反向通道）。
import { spawn, execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export const name = 'local-bridge-agent'

const AGENT = '/usr/local/bin/dsh-go-bridge-agent'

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

function startAgent() {
  if (!existsSync(AGENT)) return null
  if (findAgentPids().length > 0) return null
  try {
    const child = spawn(AGENT, [], { detached: true, stdio: 'ignore' })
    child.unref()
    return child
  } catch {
    return null
  }
}

export function apply(ctx) {
  ctx.effect(() => {
    const child = startAgent()
    const timer = setInterval(() => { startAgent() }, 30_000)
    return () => {
      clearInterval(timer)
      if (child && child.pid) {
        try { process.kill(child.pid, 'SIGTERM') } catch {}
      }
    }
  }, 'bridge-agent')

  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('bridge', (scope, emit, caps) => {
      const zh = !String(caps.locale || '').startsWith('en')
      const tick = () => {
        const alive = findAgentPids().length > 0
        emit({
          text: zh ? (alive ? 'Termux 桥接 运行中' : 'Termux 桥接 未运行') : (alive ? 'Termux bridge up' : 'Termux bridge down'),
          icon: 'terminal',
          tone: alive ? 'good' : 'warn',
        })
      }
      tick()
      const timer = setInterval(tick, 30_000)
      return () => clearInterval(timer)
    })

    ctx.dshGo.on('bridge', (scope, event) => {
      const zh = !String(event.locale || '').startsWith('en')
      const pids = findAgentPids()
      return {
        toast: pids.length
          ? (zh ? `桥接运行中 pid ${pids[0]}` : `Bridge running, pid ${pids[0]}`)
          : (zh ? '桥接未运行' : 'Bridge is not running'),
      }
    })
  })
}
