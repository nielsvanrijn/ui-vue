<script lang="ts">
function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  const h = Math.floor(s / 3600)
  return h < 24 ? `${h}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m` : `${Math.floor(h / 24)}d ${h % 24}h`
}
</script>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { MissionAgent } from './mission'

const props = withDefaults(defineProps<{
  /** Waiting and failed agents, in fleet order */
  agents: MissionAgent[]
  now: number | null
  /** Id of an agent to point at – the other cards fade */
  highlight?: string | null
  title?: string
}>(), {
  highlight: null,
  title: 'Needs you',
})
const emit = defineEmits<{
  approve: [agent: MissionAgent]
  reject: [agent: MissionAgent]
  retry: [agent: MissionAgent]
}>()

const uid = useId()
const openId = ref<string | null>(null)
watch(() => props.agents.map(a => a.id).join(), () => {
  if (openId.value && !props.agents.some(a => a.id === openId.value)) openId.value = null
})

const waitingFor = (a: MissionAgent) => {
  const from = a.asked ?? a.started
  return from != null && props.now != null ? clock(props.now - from) : ''
}
const running = computed(() => props.agents.filter(a => a.status === 'running').length)
const summary = computed(() => `${props.agents.length} ${props.agents.length === 1 ? 'needs' : 'need'} you, ${running.value} running`)
</script>

<template>
  <section class="mci flex min-w-0 flex-col rounded-[14px] p-1" :aria-label="title">
    <span class="sr-only" role="status" aria-live="polite">{{ summary }}</span>
    <header class="flex h-[34px] items-center gap-1 pr-2 pl-2.5">
      <svg class="mci-info mx-[3px] size-3.5 opacity-70" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
      <h3 class="mci-dim m-0 ml-1 text-[11px] leading-5 font-medium tracking-[0.06em] uppercase">{{ title }}</h3>
      <span class="mci-badge mci-muted rounded-md px-[5px] text-[11px] leading-[18px] font-medium tabular-nums">{{ agents.length }}</span>
    </header>
    <ul v-if="agents.length" class="m-0 grid list-none gap-1.5 p-0">
      <li
        v-for="a in agents"
        :key="a.id"
        class="mci-card rounded-[10px]"
        :class="`mci-s-${a.status}`"
        :data-open="openId === a.id || undefined"
        :data-dim="(highlight && highlight !== a.id) || undefined"
      >
        <button
          type="button"
          class="mci-main grid w-full cursor-pointer gap-1 rounded-[10px] px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :aria-expanded="openId === a.id"
          :aria-controls="`${uid}-${a.id}`"
          @click="openId = openId === a.id ? null : a.id"
        >
          <span class="flex h-5 min-w-0 items-center gap-2.5">
            <svg class="mci-tone mx-px size-3.5 shrink-0" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
            <span class="mci-fg min-w-0 truncate text-[13px] leading-[18px] font-medium">{{ a.task }}</span>
          </span>
          <span class="mci-muted block truncate pl-[26px] text-xs leading-4">{{ a.status === 'waiting' ? (a.ask ?? 'Needs your decision') : (a.error ?? 'Something went wrong') }}</span>
          <span class="mci-muted mt-0.5 flex min-w-0 items-center gap-2 pl-[26px] text-[12.5px] leading-4">
            <span class="mci-tone mci-state grid size-3 shrink-0 place-items-center" aria-hidden="true">
              <svg v-if="a.status === 'failed'" class="size-3" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.8" fill="currentColor" /><path class="mci-cut" d="M6 3.6v2.8M6 8.3v.1" stroke-width="1.5" stroke-linecap="round" /></svg>
              <svg v-else class="size-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 1.6 11 10.2H1Z" /></svg>
            </span>
            <span v-if="a.status === 'waiting'" class="min-w-0 truncate">Waiting for you · <span class="tabular-nums">{{ waitingFor(a) }}</span></span>
            <span v-else>Failed</span>
          </span>
        </button>
        <div :id="`${uid}-${a.id}`" class="mci-fold grid" :data-open="openId === a.id || undefined" :inert="openId !== a.id || undefined">
          <div class="min-h-0 overflow-hidden">
            <div class="mci-tray mx-1.5 mb-1.5 flex items-center gap-2 rounded-lg py-1.5 pr-1.5 pl-2.5">
              <span class="mci-dim min-w-0 flex-1 truncate text-xs leading-[15px]">{{ a.status === 'waiting' ? `Asked by ${a.name}` : `Stopped in ${a.name}` }}</span>
              <template v-if="a.status === 'waiting'">
                <button type="button" class="mci-btn" @click="emit('reject', a)">Reject</button>
                <button type="button" class="mci-btn" data-solid @click="emit('approve', a)">Approve</button>
              </template>
              <button v-else type="button" class="mci-btn" data-solid @click="emit('retry', a)">Retry</button>
            </div>
          </div>
        </div>
      </li>
    </ul>
    <p v-else class="mci-dim m-0 grid flex-1 place-items-start justify-center pt-8 text-xs">Nothing here</p>
  </section>
</template>

<style>
.mci {
  --mci-fg: #1c1c1f;
  --mci-muted: #55555c;
  --mci-dim: #8e8e96;
  --mci-col: #f4f4f5;
  --mci-card: #fff;
  --mci-line: #e9e9ec;
  --mci-line-open: #dcdce1;
  --mci-badge: rgb(166 81 240 / 0.06);
  --mci-lift: 0 4px 14px -6px rgb(166 81 240 / 0.12);
  --mci-waiting: #e8b000;
  --mci-failed: #f04438;
  --mci-running: #4fb0fe;
  color: var(--mci-muted);
  background: var(--mci-col);
  animation: mci-in 320ms ease;
}
.dark .mci, [data-theme="dark"] .mci {
  --mci-fg: #ededed;
  --mci-muted: #b6b6bd;
  --mci-dim: #85858d;
  --mci-col: #161618;
  --mci-card: #1e1e21;
  --mci-line: #2c2c31;
  --mci-line-open: #3a3a40;
  --mci-badge: rgb(255 255 255 / 0.07);
  --mci-lift: 0 6px 18px -8px rgb(0 0 0 / 0.6);
  --mci-waiting: #e6c24d;
  --mci-failed: #ff6b5f;
}
.mci-fg { color: var(--mci-fg); }
.mci-muted { color: var(--mci-muted); }
.mci-dim { color: var(--mci-dim); }
.mci-info { color: var(--mci-running); }
.mci-badge { background: var(--mci-badge); }
.mci-tone { transition: color 0.3s; }
.mci-s-waiting .mci-tone { color: var(--mci-waiting); }
.mci-s-failed .mci-tone { color: var(--mci-failed); }
.mci-cut { stroke: var(--mci-card); }
.mci-card {
  background: var(--mci-card);
  box-shadow: 0 0 0 1px var(--mci-line), 0 1px 2px rgb(166 81 240 / 0.04);
  transition: box-shadow 0.2s, opacity 0.24s;
}
.mci-card[data-open] { box-shadow: 0 0 0 1px var(--mci-line-open), var(--mci-lift); }
.mci-card[data-dim] { opacity: 0.45; }
.mci-tray { background: var(--mci-col); }
.mci-fold {
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.46s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.24s ease;
}
.mci-fold[data-open] {
  grid-template-rows: 1fr;
  opacity: 1;
  transition: grid-template-rows 0.46s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.32s ease 0.1s;
}
.mci-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 20px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 20px;
  font-weight: 500;
  cursor: pointer;
  color: var(--mci-fg);
  background: var(--mci-card);
  box-shadow: inset 0 0 0 1px var(--mci-line);
  transition: background-color 0.16s ease;
}
.mci-btn:hover { background: var(--mci-col); }
.mci-btn[data-solid] { color: var(--mci-card); background: var(--mci-fg); box-shadow: none; }
.mci-btn[data-solid]:hover { opacity: 0.9; }
.mci-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.mci-state { animation: mci-pop 360ms cubic-bezier(0.32, 0.72, 0.24, 1); }
@keyframes mci-in { from { opacity: 0.4; } }
@keyframes mci-pop { from { opacity: 0; transform: scale(0.6); } }
@media (prefers-reduced-motion: reduce) {
  .mci, .mci * { animation: none !important; }
  .mci *, .mci-card, .mci-fold { transition: none !important; }
}
</style>
