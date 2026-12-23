<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import MessageActions from './MessageActions.vue'
import MessageText from './MessageText.vue'

const ANSWERS = [
  'Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.',
  'Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.',
  'In 2.4 teams can share a workspace, syncing takes half as long and Windows exports are fixed.',
]

const versions = ref<string[]>([ANSWERS[0]!])
const version = ref(0)
const regenerating = ref(false)
const card = ref<HTMLElement>()
// A fresh bar each round, so the last round's feedback is gone
const round = ref(0)

let writeTimer: ReturnType<typeof setTimeout> | undefined
function regenerate() {
  if (regenerating.value || versions.value.length >= ANSWERS.length) return
  regenerating.value = true
  writeTimer = setTimeout(() => {
    versions.value = [...versions.value, ANSWERS[versions.value.length]!]
    version.value = versions.value.length - 1
    regenerating.value = false
  }, 1000)
}

// The demo plays itself until someone reaches for it
const press = (selector: string) => card.value?.querySelector<HTMLButtonElement>(selector)?.click()
const steps: [delay: number, run: () => void][] = [
  [720, () => press('.amac-btn--copy')],
  [1000, () => press('.amac-btn--down')],
  [700, () => [...card.value?.querySelectorAll<HTMLButtonElement>('.amac-chip') ?? []].find(b => b.textContent?.trim() === 'Too long')?.click()],
  [900, () => press('.amac-send')],
  [2600, () => press('.amac-btn--regenerate')],
  [2800, () => press('.amac-step[data-dir="prev"]')],
  [2000, () => press('.amac-step[data-dir="next"]')],
  [3000, () => {
    versions.value = [ANSWERS[0]!]
    version.value = 0
    round.value++
  }],
]
let playTimer: ReturnType<typeof setTimeout> | undefined
let playing = true
function play(i = 0) {
  const [delay, run] = steps[i % steps.length]!
  playTimer = setTimeout(() => {
    if (!playing) return
    run()
    play(i + 1)
  }, delay)
}
function stop(event: Event) {
  if (!event.isTrusted) return
  playing = false
  clearTimeout(playTimer)
}

onMounted(() => play())
onBeforeUnmount(() => {
  playing = false
  clearTimeout(playTimer)
  clearTimeout(writeTimer)
})
</script>

<template>
  <div class="amac-stage -m-6 grid min-h-[577px] place-items-center rounded-lg p-6 sm:-m-[45px] sm:p-[45px]">
    <div class="h-[330px] w-full max-w-[400px]">
      <div ref="card" class="amac-card" data-ui-message @pointerdown="stop" @keydown="stop">
        <div class="px-4 pt-4 pb-[14px]">
          <p class="amac-demo-ask">
            Summarize the 2.4 release notes in one sentence.
          </p>
          <div class="amac-demo-who">
            <span class="amac-demo-dot" />Sonnet 5.5
          </div>
          <div class="amac-demo-answer" :data-writing="regenerating || undefined">
            <MessageText :version="version">
              {{ versions[version] }}
            </MessageText>
          </div>
        </div>
        <div class="amac-demo-foot">
          <MessageActions
            :key="round"
            v-model:version="version"
            :text="versions[version]"
            :versions="versions"
            :regenerating="regenerating"
            @regenerate="regenerate"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.amac-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.dark .amac-stage { background: #1f1f21; }
.amac-card {
  --d-ink: rgba(0, 0, 0, 0.88);
  --d-muted: rgba(0, 0, 0, 0.45);
  --d-line: rgba(0, 0, 0, 0.06);
  --d-wash: rgba(0, 0, 0, 0.03);
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  font-size: 13px;
  line-height: 20px;
  color: var(--d-ink);
}
.dark .amac-card {
  --d-ink: rgba(255, 255, 255, 0.9);
  --d-muted: rgba(255, 255, 255, 0.46);
  --d-line: rgba(255, 255, 255, 0.08);
  --d-wash: rgba(255, 255, 255, 0.04);
  background: #1c1c1e;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.amac-demo-ask { width: 85%; margin-left: auto; padding: 6px 10px; border-radius: 8px; background: var(--d-wash); box-shadow: inset 0 0 0 0.5px var(--d-line); }
.amac-demo-who { display: flex; align-items: center; gap: 6px; margin-top: 14px; font-size: 12px; line-height: 16px; color: var(--d-muted); }
.amac-demo-dot { width: 8px; height: 8px; border-radius: 2px; background: #d97757; }
.amac-demo-answer { margin-top: 4px; }
.amac-demo-answer[data-writing] { animation: amac-demo-writing 1s ease-in-out infinite; }
@keyframes amac-demo-writing { 50% { opacity: 0.4; } }
.amac-demo-foot { padding: 8px; border-top: 1px solid var(--d-line); }
</style>
