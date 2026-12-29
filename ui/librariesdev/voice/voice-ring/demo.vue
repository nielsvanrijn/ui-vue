<script lang="ts">
import type { VoiceOrbEmotion } from './emotion'
import type { VoiceOrbState } from './types'
import type { VoiceRingType } from './VoiceRing.vue'

const TYPES: { value: VoiceRingType, label: string }[] = [
  { value: 'ring', label: 'Ring' },
  { value: 'mono', label: 'Mono' },
]
const STATES: { value: VoiceOrbState | 'auto', label: string }[] = [
  { value: 'auto', label: 'Conversation' },
  { value: 'idle', label: 'Waiting' },
  { value: 'listening', label: 'Listening' },
  { value: 'processing', label: 'Thinking' },
  { value: 'speaking', label: 'Speaking' },
]
const EMOTIONS: { value: VoiceOrbEmotion | null, label: string, dot: string }[] = [
  { value: null, label: 'No emotion', dot: 'conic-gradient(#ff5f8f, #ffb03a, #5fd38a, #4f9dff, #b06bff, #ff5f8f)' },
  { value: 'positive', label: 'Positive', dot: '#5ce096' },
  { value: 'calm', label: 'Calm', dot: '#68a2ff' },
  { value: 'negative', label: 'Negative', dot: '#ff6868' },
]
const SIDES = [
  { value: -1, label: 'Left', icon: 'i-lucide-align-start-vertical' },
  { value: 0, label: 'Centre', icon: 'i-lucide-align-center-vertical' },
  { value: 1, label: 'Right', icon: 'i-lucide-align-end-vertical' },
]
const STATUS: Record<VoiceOrbState, string> = {
  idle: 'Ready when you are',
  listening: 'Listening',
  processing: 'Looking it up',
  speaking: 'Speaking',
}

/** A spoken line without sound: how long it takes, and how loud the voice is at a moment (seconds) */
function speech(text: string) {
  let at = 0.4
  const words = text.split(' ').map((word) => {
    const syllables = Math.max(1, Math.round(word.replace(/\W/g, '').length / 3))
    const start = at
    const end = start + syllables * 0.17
    at = end + (/[.?!]$/.test(word) ? 0.6 : word.endsWith(',') ? 0.35 : 0.05)
    return { start, end, syllables, loud: 0.45 + 0.4 * Math.abs(Math.sin(start * 12.9)) }
  })
  return {
    text,
    length: at + 0.6,
    level(t: number) {
      const w = words.find(w => t >= w.start && t < w.end)
      if (!w) return 0
      return w.loud * (0.3 + 0.7 * Math.abs(Math.sin(Math.PI * w.syllables * (t - w.start) / (w.end - w.start))))
    },
  }
}
const QUESTION = speech('My train to Ghent was cancelled. Can I still get there before three?')
const ANSWER = speech('Yes. The 13:32 leaves from platform 5, and your ticket is valid. You arrive at 14:41.')
const TURNS: { state: VoiceOrbState, length: number, line?: typeof QUESTION }[] = [
  { state: 'idle', length: 2.5 },
  { state: 'listening', length: QUESTION.length, line: QUESTION },
  { state: 'processing', length: 3.5, line: QUESTION },
  { state: 'speaking', length: ANSWER.length, line: ANSWER },
]
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useMicrophone } from './useMicrophone'
import VoiceRing from './VoiceRing.vue'

const { stream, state: microphone, supported, start, stop } = useMicrophone()

const type = ref<VoiceRingType>('ring')
const chosen = ref<VoiceOrbState | 'auto'>('auto')
const emotion = ref<VoiceOrbEmotion | null>(null)
const side = ref(0)
const turn = ref(0)
const screen = useTemplateRef<HTMLElement>('screen')

const live = computed(() => microphone.value === 'live')
const state = computed(() => live.value ? 'listening' : chosen.value === 'auto' ? TURNS[turn.value]!.state : chosen.value)
const line = computed(() => {
  if (live.value) return null
  if (chosen.value === 'auto') return TURNS[turn.value]!.line
  return { idle: null, listening: QUESTION, processing: QUESTION, speaking: ANSWER }[chosen.value]
})
const note = computed(() => ({
  live: 'Your microphone drives the ring. Nothing is recorded or sent.',
  denied: 'The browser blocked the microphone. Allow it in the site settings to try again.',
  error: 'No microphone found.',
  unsupported: 'This browser has no microphone access.',
  requesting: 'Waiting for permission.',
  idle: 'A simulated voice drives the ring.',
})[microphone.value])

let turnedAt: number | null = null
const elapsed = () => turnedAt === null ? 0 : (performance.now() - turnedAt) / 1000
const level = () => line.value ? line.value.level(elapsed() % line.value.length) : 0

// The ring calls this every frame while it runs, so the conversation needs no timer of its own
function tick() {
  turnedAt ??= performance.now()
  if (chosen.value !== 'auto' || live.value || elapsed() < TURNS[turn.value]!.length) return
  turn.value = (turn.value + 1) % TURNS.length
  turnedAt = null
}
function pick(next: VoiceOrbState | 'auto') {
  stop()
  chosen.value = next
  turn.value = 0
  turnedAt = null
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-10 pb-8">
      <section ref="screen" aria-label="Voice help" class="flex w-full max-w-lg flex-col items-center overflow-hidden rounded-3xl bg-default px-6 pt-5 pb-7 text-center shadow-xl ring shadow-black/5 ring-default dark:bg-[#121214] dark:shadow-black/40">
        <div class="flex w-full items-center justify-between text-sm">
          <span class="font-medium text-highlighted">Travel help</span>
          <span class="text-muted">Brussels to Ghent</span>
        </div>
        <VoiceRing
          class="my-8 shrink-0"
          :type="type"
          :state="state"
          :size="240"
          :stream="stream"
          :level="level"
          :emotion="emotion"
          :direction="side"
          :direction-bounds="screen"
          hover-bend
          @level="tick"
        />
        <p class="text-sm text-muted" aria-live="polite">
          {{ STATUS[state] }}
        </p>
        <p class="mt-2 min-h-21 max-w-88 text-lg/7 font-medium text-balance" :class="line ? 'text-highlighted' : 'text-dimmed'">
          {{ line?.text ?? 'Ask about your journey' }}
        </p>
      </section>
    </div>

    <div class="flex flex-col items-center gap-5 px-4 pb-8">
      <div class="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="State">
        <UButton
          v-for="s in STATES"
          :key="s.value"
          :label="s.label"
          size="sm"
          color="neutral"
          :variant="s.value === chosen && !live ? 'solid' : 'outline'"
          :aria-pressed="s.value === chosen && !live"
          @click="pick(s.value)"
        />
      </div>
      <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
        <div class="flex items-center gap-2" role="group" aria-label="Type">
          <UButton
            v-for="t in TYPES"
            :key="t.value"
            :label="t.label"
            size="sm"
            color="neutral"
            :variant="t.value === type ? 'solid' : 'outline'"
            :aria-pressed="t.value === type"
            @click="type = t.value"
          />
        </div>
        <div class="flex items-center gap-1" role="group" aria-label="Emotion">
          <button
            v-for="e in EMOTIONS"
            :key="e.label"
            type="button"
            class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
            :aria-label="e.label"
            :aria-pressed="emotion === e.value"
            @click="emotion = e.value"
          >
            <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="emotion === e.value && 'outline-2'" :style="{ background: e.dot }" />
          </button>
        </div>
        <div class="flex items-center gap-2" role="group" aria-label="Side the voice comes from">
          <UButton
            v-for="s in SIDES"
            :key="s.value"
            :icon="s.icon"
            :aria-label="s.label"
            size="sm"
            color="neutral"
            :variant="s.value === side ? 'solid' : 'outline'"
            :aria-pressed="s.value === side"
            @click="side = s.value"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-muted">
        <UButton
          :label="live ? 'Turn microphone off' : 'Use microphone'"
          :icon="live ? 'i-lucide-mic-off' : 'i-lucide-mic'"
          size="sm"
          color="neutral"
          variant="soft"
          :loading="microphone === 'requesting'"
          :disabled="!supported"
          @click="live ? stop() : start()"
        />
        <p aria-live="polite">
          {{ note }}
        </p>
      </div>
    </div>
  </div>
</template>
