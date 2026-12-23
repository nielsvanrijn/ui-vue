<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ResponseStream, { type ResponseBend, type ResponseStatus, type ResponseSteer } from './ResponseStream.vue'

const P1 = 'Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment.'
const P2 = 'Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day.'
const P3a = 'In short: flag it for the team, then 10 % of new sign-ups, then everyone once'
const P3b = 'conversion holds for a full week. I\'ll draft the rollout checklist next.'

const WORD = 96
const STEER: ResponseSteer = { id: 'short', text: 'Keep it shorter', kind: 'steer' }
const NEXT: ResponseSteer = { id: 'email', text: 'Then draft the email to the finance team', kind: 'queued' }

const text = ref('')
const status = ref<ResponseStatus>('streaming')
const steer = ref<ResponseSteer[]>([])
const bends = ref<ResponseBend[]>([])
const error = ref<string>()
const gone = ref(false)

type Beat = () => number | void
let timer: ReturnType<typeof setTimeout> | undefined
let queue: Beat[] = []
// Runs the script one beat at a time; a beat returns how long to wait before the next
function run() {
  const beat = queue.shift()
  if (beat) timer = setTimeout(run, beat() ?? 0)
}
function play(beats: Beat[]) {
  clearTimeout(timer)
  queue = beats
  run()
}
const add = (w: string) => (text.value += `${w} `)
const at = (ms: number, change: () => void) => () => {
  change()
  return ms
}
// One word per beat; `with` runs alongside the word at that index
const words = (s: string, side: Record<number, () => void> = {}) => s.split(' ').map((w, i) => at(WORD, () => {
  add(w)
  side[i]?.()
}))

function script(): Beat[] {
  const p1 = P1.split(' ')
  const last = p1.pop()!
  return [
    at(WORD, () => {
      text.value = ''
      status.value = 'streaming'
      steer.value = []
      bends.value = []
      error.value = undefined
      gone.value = false
    }),
    ...words(p1.join(' ')),
    at(1900, () => {
      add(last)
      status.value = 'stopped'
    }),
    at(WORD, () => (status.value = 'streaming')),
    ...words(P2, { 9: () => (steer.value = [STEER]) }),
    ...words(P3a, {
      0: () => (bends.value = [{ at: text.value.length - 3, text: STEER.text }]),
      5: () => (steer.value = [STEER, NEXT]),
    }).flatMap((b, i) => (i === 8 ? [b, at(WORD, () => (steer.value = [NEXT]))] : [b])),
    at(2600, () => {
      status.value = 'failed'
      error.value = 'Rate limit – the model is busy. Retrying picks up from here.'
    }),
    at(WORD, () => {
      status.value = 'streaming'
      error.value = undefined
    }),
    ...words(P3b).slice(0, -1),
    at(5200, () => {
      add(P3b.split(' ').at(-1)!)
      status.value = 'done'
    }),
    () => play(script()),
  ]
}

// Stop holds the script; Continue and Retry pick it up from the exact word
function stop() {
  clearTimeout(timer)
  status.value = 'stopped'
  queue.unshift(at(WORD, () => (status.value = 'streaming')))
}
function resume() {
  clearTimeout(timer)
  run()
}
function dismiss() {
  clearTimeout(timer)
  gone.value = true
  timer = setTimeout(() => play(script()), 1200)
}
const removeSteer = (id: string) => (steer.value = steer.value.filter(s => s.id !== id))

onMounted(() => play(script()))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="rst-stage -m-6 flex min-h-[460px] justify-center rounded-lg px-6 pt-16 pb-12 sm:-m-[45px] sm:px-[45px]">
    <div class="flex w-full max-w-[520px] flex-col gap-4">
      <p class="rst-bubble m-0 self-end rounded-[12px_12px_4px_12px] px-3 py-2 text-[13px] leading-5">
        How should we roll out the new billing page?
      </p>
      <ResponseStream
        v-if="!gone"
        :text="text"
        :status="status"
        :error="error"
        :steer="steer"
        :bends="bends"
        :agent="{ id: 'atlas', name: 'Atlas' }"
        :meta="{ tokens: 182, ms: 6400 }"
        @stop="stop"
        @continue="resume"
        @retry="resume"
        @dismiss="dismiss"
        @remove-steer="removeSteer"
        @regenerate="play(script())"
      />
    </div>
  </div>
</template>

<style>
/* The original's stage: Inter on a soft grey */
.rst-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .rst-stage { background: #1f1f21; }
.rst-bubble {
  background: #fff;
  color: rgb(0 0 0 / 0.88);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .rst-bubble { background: #1c1c1e; color: rgb(255 255 255 / 0.9); box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4); }
</style>
