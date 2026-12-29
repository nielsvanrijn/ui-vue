import { computed, onBeforeUnmount, onMounted, ref, watch, type MaybeRefOrGetter } from 'vue'
import { useOnScreen } from '../../../motion'
import {
  AGENTS, APPROVALS, LOG, LOOP_RATE, LOOP_TOOL, RELEASE, REPORTS, SAMPLES, SAMPLE_SECONDS, TRACE, seeded,
  type Approval, type FleetAgent, type LogEntry, type Scenario,
} from './data'

/** The fleet's mock state: a one-second clock that moves the agents, plus everything the operator can do */
export function useOps(scenario: Scenario, screen: MaybeRefOrGetter<Element | null | undefined>) {
  const random = seeded(7)
  let ids = 0

  const now = ref(0)
  const live = ref(true)
  const spent = ref(412.86)
  const release = ref(RELEASE - 1)
  const approvals = ref<Approval[]>(scenario === 'calm' ? [] : [...APPROVALS])

  const nextTool = (a: Pick<FleetAgent, 'loop' | 'tools'>, last?: number) => {
    if (a.loop) return LOOP_TOOL
    const t = Math.floor(random() * a.tools.length)
    return t === last ? (t + 2) % a.tools.length : t
  }

  function build(seed: typeof AGENTS[number]): FleetAgent {
    const loop = scenario !== 'calm' && seed.id === 'refunds'
    const waiting = approvals.value.some(p => p.agent === seed.id)
    const calls: FleetAgent['calls'] = []
    // The loop took over partway through the visible trace
    const turn = TRACE * 0.42
    for (let i = 0; i < TRACE; i++) calls.push({ id: ids++, tool: nextTool({ loop: loop && i > turn, tools: seed.tools }, calls.at(-1)?.tool) })
    const phase = loop && scenario === 'frozen' ? 'frozen' : waiting ? 'waiting' : 'running'
    return {
      ...seed, loop, phase, calls, release: release.value,
      rate: phase === 'running' ? (loop ? LOOP_RATE : seed.usual) : 0,
      repeats: loop ? 96 : 0,
    }
  }
  const agents = ref(AGENTS.map(build))
  const agent = (id: string) => agents.value.find(a => a.id === id)!

  const rate = computed(() => agents.value.reduce((sum, a) => sum + a.rate, 0))
  const usual = AGENTS.reduce((sum, a) => sum + a.usual, 0)

  const samples = ref(Array.from({ length: SAMPLES }, (_, i) => {
    const base = scenario === 'calm' ? usual : usual - 9.5
    const left = SAMPLES - 1 - i
    const climb = scenario === 'calm' ? 0 : Math.min(1, Math.max(0, (34 - left) / 20)) ** 1.6
    const cut = scenario === 'frozen' && left < 5
    return (cut ? base - 2.7 : base + climb * (LOOP_RATE - 2.7)) * (0.965 + random() * 0.07)
  }))

  const log = ref<LogEntry[]>(LOG
    .filter(e => scenario !== 'calm' || !e.text.startsWith('asks'))
    .map(e => ({ ...e, id: ids++ })))
  function note(who: string, text: string) {
    log.value = [{ id: ids++, at: now.value, who, text }, ...log.value].slice(0, 30)
  }
  if (scenario === 'frozen') note('You', 'froze Refund resolver at step 212')

  function sample() {
    samples.value = [...samples.value.slice(1), rate.value]
  }

  let quiet = 5
  function tick() {
    now.value++
    if (!live.value) return
    for (const a of agents.value) {
      if (a.phase !== 'running') continue
      const aim = a.loop ? LOOP_RATE : a.usual
      a.rate += (aim - a.rate) * 0.55 + aim * (random() - 0.5) * 0.06
      const n = a.loop ? 2 : random() < 0.75 ? 1 : 0
      for (let i = 0; i < n; i++) {
        a.calls = [...a.calls.slice(1), { id: ids++, tool: nextTool(a, a.calls.at(-1)?.tool) }]
        a.step++
        if (a.loop) a.repeats++
      }
    }
    spent.value += rate.value / 3600
    if (now.value % SAMPLE_SECONDS === 0) sample()
    if (--quiet <= 0) {
      quiet = 6 + Math.floor(random() * 5)
      const able = agents.value.filter(a => a.phase === 'running' && !a.loop)
      const a = able[Math.floor(random() * able.length)]
      const lines = a && REPORTS[a.id]
      if (a && lines) note(a.name, lines[Math.floor(random() * lines.length)]!)
    }
  }

  // The numbers wait while nobody sees them
  const onScreen = useOnScreen(screen)
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => watch(onScreen, (on) => {
    clearInterval(timer)
    timer = on ? setInterval(tick, 1000) : undefined
  }, { immediate: true }))
  onBeforeUnmount(() => clearInterval(timer))

  function freeze(id: string) {
    const a = agent(id)
    if (a.phase === 'frozen') return
    a.phase = 'frozen'
    a.rate = 0
    note('You', `froze ${a.name} at step ${a.step.toLocaleString('en-US')}`)
  }

  function resume(id: string) {
    const a = agent(id)
    if (a.phase !== 'frozen') return
    a.phase = approvals.value.some(p => p.agent === id) ? 'waiting' : 'running'
    a.release = release.value
    const looped = a.loop
    a.loop = false
    a.repeats = 0
    note('You', looped ? `resumed ${a.name} from before the loop` : `resumed ${a.name}`)
  }

  /** Puts the new release on one agent; its cap on repeated calls also ends a loop */
  function update(id: string) {
    const a = agent(id)
    if (a.phase === 'frozen' || a.release === RELEASE) return false
    a.release = RELEASE
    if (a.loop) {
      a.loop = false
      a.repeats = 0
      note(a.name, `got out of its loop with release ${RELEASE}`)
    }
    return true
  }

  /** Closes a request; the agent moves on either way, unless it is frozen */
  function decide(p: Approval, approved: boolean) {
    approvals.value = approvals.value.filter(x => x.id !== p.id)
    const a = agent(p.agent)
    if (a.phase === 'waiting') a.phase = 'running'
    if (approved && a.phase === 'frozen') note('You', `approved it; ${a.name} starts when you resume it`)
    else note(a.name, approved ? p.approved : p.denied)
  }

  return { now, live, spent, release, approvals, agents, agent, rate, usual, samples, log, note, freeze, resume, update, decide }
}
