<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'
import { TONES, type NoteTone } from './data'
import { calm, middle, type Point } from './veil'

const props = defineProps<{
  /** The paragraph with the caret */
  text: string
  /** Asks your model for a new version; undefined when it has nothing to improve */
  rewrite: (text: string, tone: NoteTone) => Promise<string | undefined>
}>()

const emit = defineEmits<{
  ask: [on: boolean]
  replace: [text: string, origin: Point]
}>()

const phase = ref<'idle' | 'thinking' | 'offer' | 'fine'>('idle')
const tone = ref<NoteTone>()
const offer = ref('')
const smoke = useTemplateRef<InstanceType<typeof InkSmoke>>('smoke')

const count = (t: string) => t.split(/\s+/).filter(Boolean).length
const lengths = computed(() => `${count(offer.value)} words, was ${count(props.text)}`)

let run = 0
let turning: ReturnType<typeof setInterval> | undefined
function reset() {
  run++
  clearInterval(turning)
  phase.value = 'idle'
  tone.value = undefined
  emit('ask', false)
}
watch(() => props.text, reset)
onBeforeUnmount(() => {
  run++
  clearInterval(turning)
})

const root = useTemplateRef<HTMLElement>('root')
const onScreen = useOnScreen(root)
const curl = () => onScreen.value && smoke.value?.trigger(undefined, { preset: 'swirl', intensity: 1.1 })

async function ask(t: NoteTone) {
  if (phase.value === 'thinking' || !props.text) return
  const mine = ++run
  tone.value = t
  phase.value = 'thinking'
  emit('ask', true)
  if (!calm()) {
    curl()
    turning = setInterval(curl, 850)
  }
  const next = await props.rewrite(props.text, t).catch(() => undefined)
  if (mine !== run) return
  clearInterval(turning)
  offer.value = next ?? ''
  phase.value = next ? 'offer' : 'fine'
  if (!next) emit('ask', false)
}
</script>

<template>
  <section ref="root" aria-labelledby="ned-reader" class="ned-card rounded-2xl p-3.5">
    <header class="flex items-center gap-2.5">
      <InkSmoke ref="smoke" color="var(--ned-wet)" :spread="44">
        <span class="ned-spark grid size-7 place-items-center rounded-full"><UIcon name="i-lucide-feather" class="size-3.5" aria-hidden="true" /></span>
      </InkSmoke>
      <h2 id="ned-reader" class="text-[13px]/5 font-semibold text-highlighted">
        Second reader
      </h2>
      <span class="ml-auto text-xs/5 text-muted" role="status">{{ phase === 'thinking' ? 'Reading…' : '' }}</span>
    </header>

    <template v-if="text">
      <p v-if="phase !== 'offer'" class="ned-quote mt-3 line-clamp-3 text-muted">
        {{ text }}
      </p>
      <div v-else class="ned-offer mt-3">
        <p class="ned-quote text-highlighted">
          {{ offer }}
        </p>
        <p class="mt-1.5 text-xs/4 text-muted tabular-nums">
          {{ lengths }}
        </p>
      </div>
      <p v-if="phase === 'fine'" class="mt-2 text-[13px]/5 text-default">
        This one reads well. I would leave it.
      </p>

      <div v-if="phase === 'offer'" class="mt-3 flex gap-1.5">
        <button type="button" class="ned-solid h-8 flex-1 cursor-pointer rounded-full px-3 text-[13px] font-medium" @click="emit('replace', offer, middle($event.currentTarget as HTMLElement))">
          Replace
        </button>
        <button type="button" class="ned-soft h-8 flex-1 cursor-pointer rounded-full px-3 text-[13px] font-medium" @click="reset">
          Keep mine
        </button>
      </div>
      <div v-else role="group" aria-label="Rewrite this paragraph" class="mt-3 flex gap-1.5">
        <button
          v-for="t in TONES"
          :key="t"
          type="button"
          class="ned-soft h-8 flex-1 cursor-pointer rounded-full px-3 text-[13px] font-medium"
          :data-on="tone === t && phase === 'thinking' || undefined"
          :aria-disabled="phase === 'thinking'"
          @click="ask(t)"
        >
          {{ t }}
        </button>
      </div>
    </template>
    <p v-else class="mt-3 text-[13px]/5 text-muted">
      Put the cursor in a paragraph and ask for a shorter or plainer version.
    </p>
  </section>
</template>

<style>
.ned-card {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
}

.dark .ned-card {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 55%);
}

.ned-spark {
  color: #fff;
  background: var(--ned-ink);
}

.ned-quote {
  font: 15px/22px var(--ned-serif);
}

.ned-offer {
  animation: ned-offer 0.6s both cubic-bezier(0.2, 0.6, 0.2, 1);
}

@keyframes ned-offer {
  from { opacity: 0; filter: blur(6px); }
}

@media (prefers-reduced-motion: reduce) {
  .ned-offer { animation: none; }
}
</style>
