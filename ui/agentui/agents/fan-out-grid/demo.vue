<script lang="ts">
const NAMES = ['northwind', 'acme', 'globex', 'initech', 'umbrella', 'hooli', 'stark', 'wayne', 'tyrell', 'cyberdyne', 'soylent', 'vandelay', 'wonka', 'aperture', 'oscorp', 'gringotts', 'monarch', 'pied-piper', 'dunder', 'massive', 'blue-sun', 'zorg', 'virtucon', 'nakatomi']
const TLDS = ['.io', '.com', '.ai', '.dev', '.co', '.app', '.so', '.tech', '.cloud', '.xyz']
const ROUNDS = ['Seed', 'Series A', 'Series B', 'Series C', 'Bootstrapped', 'Public']
const ROLES = ['CTO found', 'VP Sales found', 'Head of Ops found', 'CEO found', 'no buyer yet']
const ERRORS = ['Site blocked the crawler · 403', 'No company page found', 'Timed out after 3 tries']

const WORKERS = 16
const TICK = 100
// One scripted run, in 100ms ticks: per task two base-36 digits each for start, retry (00 = none) and end
const SCHEDULE = [
  '01000i01000901000c01000801000j01000901000e01000d01050g01000801000h01000i01000j01000f01000g01000g',
  '09000r09000n09000j0a000h0d0l150e000n0f000m0f000t0g0q1b0h000q0h0r1d0h000o0i000o0j000z0j000x0k000q',
  '0k000r0k000r0n000x0n00150o000x0p00140p0v190r00100r00140r00120s00190s000z0u001c0x001b0y00170y001b',
  '0z001710001d10001913001a14001i15001i15001j15001i17001o18001h19001l191j251a001o1b1g1t1b001m1c001n',
  '1c001m1c001r1d1h1t1e001v1h001r1i001r1i001y1i001w1k001v1l00211m00231n001w1o001u1p001x1p00241s0028',
  '1s00251s00211t00281u00271v00221v00241v002c1x00261x002c1y002d1z002f22002922002d23002j24002a252d2x',
  '25002g25002l25002f26002p28002k29002s29002n29002k2b002o2d002t2d002v2d002t2e2l322g002v2g002u2h002o',
  '2j002w2k002v2l002y2m00302o002z2o00372p00302p002w2s003b2u00312u00312u00392v003c2v00332w353q2w0038',
  '2x003d2y00352y003b2z003730003e30363m32003c32003e33003d34003n36003p38003r38003h39003g3a003h3b3i3x',
  '3b003i3d003s3d003v3d003q3e003u3e003u3f003x3h003z3h003v3h003x3j003z3m00463n00423p00473r00413r0044',
  '3r00453t00473v00463v00463v00483w00473x004b3y004g3y004b40004b40004841004842004e44004d46004p46004p',
  '46004n47004l47004k47004k47004k48004h48004r49004j4c004l4c004r4c004m4e004w4f004p4h004z4i004v4k004r',
  '4l004r4l4t5d4l004t4m00534m004t4m004z4n00554p00554q004z4q4x5f4r00584s00504s00564s00544u4z5e4u0055',
  '4w515f4w505b4z005b4z005e4z005951005j54005h54005h55005n55005h56005j57005p58005f5a005j5b005q5c5k64',
  '5d005t5e005n5e005l5f005t5f005u5g005t5h00615i005t5i005p5j005y5j005t5k005x5m00615n00615o00635q0069',
].join('')
// These fail, then pass once Retry failed is pressed
const FAILS = new Set([61, 143, 208])
const RETRY_FROM = 243
const RETRY_TO = 258
const LOOP_TICKS = 303
// Total spend per tick from tick 3 on, in cents
const SPEND = [
  '1222121121221221222222121121112111112112111211222121121121112111121221221222122212121112111111111111',
  '2112212222121121122121211111211112111211212121221121211211121121222222122223121211111112112122122221',
  '2211211101001000010000000000000000000000000000000000000200000000000000000000000000000000000000000000',
].join('')
const SPENT = [0, 0.007, 0.03]
for (const d of SPEND) SPENT.push(+(SPENT.at(-1)! + Number(d) / 100).toFixed(2))

interface Plan {
  id: string
  label: string
  result: string
  error: string
  start: number
  retry: number
  end: number
}

const PLAN: Plan[] = Array.from({ length: 240 }, (_, i) => {
  const at = (n: number) => Number.parseInt(SCHEDULE.slice(i * 6 + n * 2, i * 6 + n * 2 + 2), 36)
  const name = NAMES[i % NAMES.length]!
  return {
    id: `lead-${i}`,
    label: `${name}${i >= NAMES.length ? `-${Math.floor(i / NAMES.length) + 1}` : ''}${TLDS[(i * 7) % TLDS.length]}`,
    result: `${ROUNDS[(i * 5) % ROUNDS.length]} · ${12 + ((i * 97) % 480)} people · ${ROLES[(i * 3) % ROLES.length]}`,
    error: ERRORS[i % ERRORS.length]!,
    start: at(0),
    retry: at(1),
    end: at(2),
  }
})
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import FanoutGrid from './FanoutGrid.vue'
import type { FanoutTask } from './fan-out'

const now = ref(0)
const loop = ref(0)
const tick = computed(() => Math.min(Math.round(now.value / TICK), LOOP_TICKS - 1))

function work(p: Plan, k: number) {
  const first = Math.max(0, Math.min(k, p.end) - p.start)
  return first + (FAILS.has(Number(p.id.slice(5))) ? Math.max(0, Math.min(k, RETRY_TO) - RETRY_FROM) : 0)
}

// A task ends just before the tick that shows it
const endAt = (k: number) => k * TICK - 3

function taskAt(p: Plan, k: number, spend: number, total: number): FanoutTask {
  if (k < p.start) return { id: p.id, label: p.label, status: 'queued' }
  const base = { id: p.id, label: p.label, worker: `Researcher ${(Number(p.id.slice(5)) % WORKERS) + 1}`, cost: total ? spend * work(p, k) / total : 0 }
  const fails = FAILS.has(Number(p.id.slice(5)))
  if (fails && k >= RETRY_FROM) {
    if (k < RETRY_TO) return { ...base, status: 'running', start: RETRY_FROM * TICK, attempts: 3 }
    return { ...base, status: 'done', start: RETRY_FROM * TICK, end: endAt(RETRY_TO), attempts: 3, result: p.result }
  }
  const attempts = p.retry ? 2 : 1
  if (k < p.end) return { ...base, status: p.retry && k >= p.retry ? 'retrying' : 'running', start: p.start * TICK, attempts }
  if (fails) return { ...base, status: 'failed', start: p.start * TICK, end: endAt(p.end), attempts, error: p.error }
  return { ...base, status: 'done', start: p.start * TICK, end: endAt(p.end), attempts, result: p.result }
}

const tasks = computed(() => {
  const k = tick.value
  const spend = SPENT[Math.min(k, SPENT.length - 1)]!
  const total = PLAN.reduce((s, p) => s + work(p, k), 0)
  return PLAN.map(p => taskAt(p, k, spend, total))
})

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const t0 = performance.now()
  timer = setInterval(() => {
    const ms = performance.now() - t0
    loop.value = Math.floor(ms / (LOOP_TICKS * TICK))
    now.value = Math.round(ms % (LOOP_TICKS * TICK))
  }, TICK)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="fog-stage -m-6 flex min-h-[460px] items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <!-- A new key per loop, so the cells come in again like a fresh job -->
    <FanoutGrid
      :key="loop"
      class="mx-auto w-full max-w-[756px]"
      :tasks="tasks"
      job="Enrich 240 leads"
      :workers="WORKERS"
      :now="now"
      :on-retry="() => {}"
    />
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.fog-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .fog-stage { background: #1f1f21; }
</style>
