<script lang="ts">
import type { VoiceBeamColorVariant, VoiceBeamLook, VoiceBeamType } from './types'

const SCENES: { value: VoiceBeamType, label: string }[] = [
  { value: 'default', label: 'Message' },
  { value: 'pill', label: 'Recording' },
  { value: 'mobile', label: 'Phone' },
]
const LOOKS: { value: VoiceBeamLook, label: string }[] = [
  { value: 'glow', label: 'Glow' },
  { value: 'dither', label: 'Dither' },
]
const PALETTES: { value: VoiceBeamColorVariant, dot: string }[] = [
  { value: 'colorful', dot: 'conic-gradient(#ff5f8f, #ffb03a, #5fd38a, #4f9dff, #b06bff, #ff5f8f)' },
  { value: 'ocean', dot: 'linear-gradient(135deg, #3b82f6, #8b5cf6)' },
  { value: 'sunset', dot: 'linear-gradient(135deg, #ffb03a, #ff5470)' },
  { value: 'forest', dot: 'linear-gradient(135deg, #4ade80, #14b8a6)' },
  { value: 'candy', dot: 'linear-gradient(135deg, #f472b6, #d946ef)' },
  { value: 'ice', dot: 'linear-gradient(135deg, #a5f3fc, #60a5fa)' },
  { value: 'gold', dot: 'linear-gradient(135deg, #fde047, #f59e0b)' },
  { value: 'mono', dot: '#9a9aa2' },
]
const TASKS = [
  { text: 'Tie up the runner beans', done: true },
  { text: 'Fix the latch on the shed', done: false },
]
const MEMOS = [
  { title: 'Roof, north side', meta: 'Today, 09:12', length: '1:48' },
  { title: 'Window frames', meta: 'Today, 09:20', length: '0:36' },
  { title: 'Questions for the owner', meta: 'Yesterday, 16:05', length: '2:10' },
]

/** A spoken line without sound: when each word starts, and how loud the voice is at a moment (seconds) */
function speech(text: string) {
  let at = 0.5
  const words = text.split(' ').map((word) => {
    const syllables = Math.max(1, Math.round(word.replace(/\W/g, '').length / 3))
    const start = at
    const end = start + syllables * 0.17
    at = end + (/[.?!]$/.test(word) ? 0.75 : word.endsWith(',') ? 0.4 : 0.05)
    return { word, start, end, syllables, loud: 0.42 + 0.4 * Math.abs(Math.sin(start * 12.9)) }
  })
  return {
    words,
    length: at + 1.6,
    level(t: number) {
      const w = words.find(w => t >= w.start && t < w.end)
      if (!w) return 0
      return w.loud * (0.3 + 0.7 * Math.abs(Math.sin(Math.PI * w.syllables * (t - w.start) / (w.end - w.start))))
    },
  }
}
const LINES = {
  default: speech('Move the tomatoes to the south bed, and water them before nine. The beans can wait until Thursday.'),
  pill: speech('The gutter has come loose above the back door, and the wood behind it feels soft. Bring the long ladder.'),
  mobile: speech('Is there enough wind on Saturday to sail to the island, and be home before dark?'),
}
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useMicrophone } from './useMicrophone'
import VoiceBeam from './VoiceBeam.vue'

const { stream, state, supported, start, stop } = useMicrophone()

const scene = ref<VoiceBeamType>('default')
const look = ref<VoiceBeamLook>('glow')
const palette = ref<VoiceBeamColorVariant>('colorful')
const listening = ref(true)
const spoken = ref(0)
const seconds = ref(0)
const button = useTemplateRef<HTMLElement>('button')

const line = computed(() => LINES[scene.value])
const live = computed(() => state.value === 'live')
const clock = computed(() => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`)
const note = computed(() => ({
  live: 'Your microphone drives the glow. Nothing is recorded or sent.',
  denied: 'The browser blocked the microphone. Allow it in the site settings to try again.',
  error: 'No microphone found.',
  unsupported: 'This browser has no microphone access.',
  requesting: 'Waiting for permission.',
  idle: 'A simulated voice drives the glow.',
})[state.value])

let startedAt: number | null = null
const elapsed = () => startedAt === null ? 0 : (performance.now() - startedAt) / 1000
const level = () => line.value.level(elapsed() % line.value.length)

// The glow calls this every frame while it runs, so the words need no timer of their own
function tick() {
  startedAt ??= performance.now()
  const t = elapsed()
  seconds.value = Math.floor(t)
  if (!live.value) spoken.value = line.value.words.filter(w => w.start <= t % line.value.length).length
}
function restart() {
  startedAt = null
  spoken.value = 0
  seconds.value = 0
}
function pick(next: VoiceBeamType) {
  scene.value = next
  listening.value = true
  restart()
}
function toggle() {
  listening.value = !listening.value
  if (listening.value) restart()
  else stop()
}
async function toggleMicrophone() {
  if (live.value) stop()
  else if (await start()) listening.value = true
  restart()
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-10 pb-8 text-left">
      <!-- A message, dictated -->
      <div v-if="scene === 'default'" class="w-full max-w-md">
        <h3 class="px-1 text-lg font-semibold text-highlighted">
          Allotment, plot 14
        </h3>
        <ul class="mt-3 mb-5 space-y-2 px-1 text-sm">
          <li v-for="task in TASKS" :key="task.text" class="flex items-center gap-2.5" :class="task.done ? 'text-dimmed line-through' : 'text-default'">
            <UIcon :name="task.done ? 'i-lucide-circle-check' : 'i-lucide-circle'" class="size-4.5 shrink-0" />
            {{ task.text }}
          </li>
        </ul>
        <VoiceBeam
          :look="look"
          :color-variant="palette"
          :active="listening"
          :stream="stream"
          :level="level"
          :pixel-exit-target="button"
          theme="auto"
          class="isolate shadow-lg ring shadow-black/5 ring-default dark:shadow-black/30"
          @level="tick"
        >
          <div class="flex min-h-42 flex-col rounded-3xl bg-default p-5 dark:bg-[#1c1c1f]">
            <p class="relative z-5 min-h-18 text-base/6 text-highlighted">
              <span v-if="live" class="text-muted">Listening to your microphone</span>
              <template v-else-if="spoken || !listening">{{ line.words.slice(0, listening ? spoken : undefined).map(w => w.word).join(' ') }}</template>
              <span v-else class="text-dimmed">Say what needs doing</span>
            </p>
            <div class="relative z-5 mt-auto flex items-center justify-between pt-4">
              <UButton icon="i-lucide-plus" color="neutral" variant="ghost" class="rounded-full" aria-label="Add a photo" />
              <span ref="button">
                <UButton
                  :icon="listening ? 'i-lucide-square' : 'i-lucide-mic'"
                  :aria-label="listening ? 'Stop dictating' : 'Dictate'"
                  color="neutral"
                  class="rounded-full"
                  @click="toggle"
                />
              </span>
            </div>
          </div>
        </VoiceBeam>
      </div>

      <!-- A memo, being recorded -->
      <div v-else-if="scene === 'pill'" class="w-full max-w-sm rounded-3xl bg-default p-6 shadow-lg ring shadow-black/5 ring-default dark:bg-[#1c1c1f] dark:shadow-black/30">
        <h3 class="text-lg font-semibold text-highlighted">
          Survey, Molenstraat 12
        </h3>
        <ul class="mt-3 divide-y divide-default">
          <li v-for="memo in MEMOS" :key="memo.title" class="flex items-center justify-between gap-4 py-3 text-sm">
            <div class="min-w-0">
              <p class="truncate font-medium text-highlighted">
                {{ memo.title }}
              </p>
              <p class="text-muted">
                {{ memo.meta }}
              </p>
            </div>
            <span class="text-muted tabular-nums">{{ memo.length }}</span>
          </li>
        </ul>
        <div class="mt-6 flex justify-center">
          <VoiceBeam
            type="pill"
            :look="look"
            :color-variant="palette"
            :active="listening"
            :stream="stream"
            :level="level"
            :pixel-exit-target="button"
            theme="auto"
            class="isolate ring ring-accented"
            @level="tick"
          >
            <div class="flex h-12 w-42 items-center gap-3 rounded-full bg-default pr-2 pl-5 dark:bg-[#232327]">
              <span class="relative z-5 flex-1 text-sm font-medium text-highlighted tabular-nums">{{ listening ? clock : 'Record' }}</span>
              <span ref="button" class="relative z-5">
                <UButton
                  :icon="listening ? 'i-lucide-square' : 'i-lucide-mic'"
                  :aria-label="listening ? 'Stop recording' : 'Record a memo'"
                  size="sm"
                  color="neutral"
                  class="rounded-full"
                  @click="toggle"
                />
              </span>
            </div>
          </VoiceBeam>
        </div>
      </div>

      <!-- A question, on a phone -->
      <VoiceBeam
        v-else
        type="mobile"
        :look="look"
        :color-variant="palette"
        :active="listening"
        :stream="stream"
        :level="level"
        :pixel-exit-target="button"
        theme="auto"
        class="isolate w-full max-w-84 shadow-xl ring shadow-black/10 ring-accented dark:shadow-black/40"
        @level="tick"
      >
        <div class="flex h-130 flex-col rounded-[2.75rem] bg-default px-7 pt-8 pb-7 dark:bg-[#121214]">
          <div class="relative z-5 flex items-center justify-between text-sm text-muted">
            <span>Harbour guide</span>
            <span class="flex items-center gap-1.5"><UIcon name="i-lucide-wind" class="size-4" />Southwest, 4 Bft</span>
          </div>
          <p class="relative z-5 mt-8 text-2xl/8 font-medium tracking-tight text-highlighted">
            <span v-if="live" class="text-muted">Listening to your microphone</span>
            <template v-else-if="spoken || !listening">{{ line.words.slice(0, listening ? spoken : undefined).map(w => w.word).join(' ') }}</template>
            <span v-else class="text-dimmed">Ask about the water</span>
          </p>
          <div class="relative z-5 mt-auto flex justify-center">
            <span ref="button">
              <UButton
                :icon="listening ? 'i-lucide-square' : 'i-lucide-mic'"
                :aria-label="listening ? 'Stop listening' : 'Ask a question'"
                size="xl"
                color="neutral"
                class="rounded-full p-4"
                @click="toggle"
              />
            </span>
          </div>
        </div>
      </VoiceBeam>
    </div>

    <div class="flex flex-col items-center gap-5 px-4 pb-8">
      <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
        <div class="flex items-center gap-2" role="group" aria-label="Type">
          <UButton
            v-for="s in SCENES"
            :key="s.value"
            :label="s.label"
            size="sm"
            color="neutral"
            :variant="s.value === scene ? 'solid' : 'outline'"
            :aria-pressed="s.value === scene"
            @click="pick(s.value)"
          />
        </div>
        <div class="flex items-center gap-2" role="group" aria-label="Look">
          <UButton
            v-for="l in LOOKS"
            :key="l.value"
            :label="l.label"
            size="sm"
            color="neutral"
            :variant="l.value === look ? 'solid' : 'outline'"
            :aria-pressed="l.value === look"
            @click="look = l.value"
          />
        </div>
        <div class="flex items-center gap-1" role="group" aria-label="Palette">
          <button
            v-for="p in PALETTES"
            :key="p.value"
            type="button"
            class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
            :aria-label="p.value"
            :aria-pressed="palette === p.value"
            @click="palette = p.value"
          >
            <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="palette === p.value && 'outline-2'" :style="{ background: p.dot }" />
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-muted">
        <UButton
          :label="live ? 'Turn microphone off' : 'Use microphone'"
          :icon="live ? 'i-lucide-mic-off' : 'i-lucide-mic'"
          size="sm"
          color="neutral"
          variant="soft"
          :loading="state === 'requesting'"
          :disabled="!supported"
          @click="toggleMicrophone"
        />
        <p aria-live="polite">
          {{ note }}
        </p>
      </div>
    </div>
  </div>
</template>
