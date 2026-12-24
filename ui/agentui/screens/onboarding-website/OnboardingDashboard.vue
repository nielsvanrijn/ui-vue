<script lang="ts">
const NAV = [[76, 68], [60, 76], [80, 72], [56, 64], [84, 70, 60], [72, 64], [80, 56, 68]]
const TABS = [{ sk: 96, label: 'Overview' }, { sk: 72, label: 'Conversations' }, { sk: 112, label: 'Knowledge' }, { sk: 88, label: 'Settings' }]
const BARS = [32, 40, 36, 48, 44, 56, 50, 42, 60, 66, 58, 70, 64, 52, 60, 72, 78, 70, 62, 74, 82, 76, 68, 80, 86, 78, 90, 84]
const ROWS = 6
/** Where the focused section lands, measured from the window's top */
const FOCUS_OFFSET = 96
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AgentMark from './AgentMark.vue'
import type { DashboardFocus, DashboardState, OnboardingLayout } from './onboarding'

const props = defineProps<DashboardState & { layout?: OnboardingLayout }>()

const sections = ref<Partial<Record<DashboardFocus, HTMLElement>>>({})
const shift = ref(0)

const rows = computed(() => Array.from({ length: ROWS }, (_, i) => props.sources?.[i]))
const kpis = computed(() => {
  const n = props.sources?.length ?? 0
  return [
    { sk: 64, label: 'Knowledge', value: `${n} source${n === 1 ? '' : 's'}`, dot: false },
    { sk: 52, label: 'Conversations', value: '0', dot: false },
    { sk: 72, label: 'Status', value: 'Live', dot: true },
  ]
})

function setSection(key: DashboardFocus) {
  return (el: unknown) => {
    if (el instanceof HTMLElement) sections.value[key] = el
  }
}

function measure() {
  const el = props.focus && props.focus !== 'top' ? sections.value[props.focus] : undefined
  shift.value = el ? Math.max(0, el.offsetTop - FOCUS_OFFSET) : 0
}

let started = false
watch(() => props.focus, async () => {
  if (!started) return
  await nextTick()
  measure()
})

let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  // Start at the top, then glide to the step's section
  timer = setTimeout(() => {
    started = true
    measure()
  }, 700)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="obd-preview" aria-hidden="true">
    <div
      class="obd-win"
      :data-layout="layout"
      :data-live="live || undefined"
      :style="{ transform: `translateY(${-shift}px)` }"
    >
      <aside class="obd-side">
        <div class="obd-ws">
          <template v-if="brand">
            <span :key="brand.charAt(0)" class="obd-mono obd-land">{{ brand.charAt(0).toUpperCase() }}</span>
            <span :key="brand" class="obd-ws-name obd-in">{{ brand }}</span>
          </template>
          <template v-else>
            <span class="obd-sk obd-sk-sq16" />
            <span class="obd-sk" style="width: 64px" />
          </template>
          <span class="obd-ws-dot" />
        </div>
        <div v-for="(group, g) in NAV" :key="g" class="obd-nav">
          <span class="obd-sk" style="width: 30px; height: 6px" />
          <span v-for="(w, r) in group" :key="r" class="obd-nav-row">
            <span class="obd-sk obd-sk-sq" />
            <span class="obd-sk" :style="{ width: `${w}px` }" />
          </span>
        </div>
      </aside>

      <section class="obd-body">
        <div class="obd-bar">
          <UIcon name="i-hugeicons-sidebar-left" class="size-3.5 shrink-0" />
          <span v-if="brand" class="obd-bar-title obd-in">Overview</span>
          <span v-else class="obd-sk" style="width: 88px" />
          <span class="obd-bar-tools">
            <span class="obd-tool"><UIcon name="i-hugeicons-search-01" class="size-3.5" /></span>
            <span class="obd-tool"><UIcon name="i-hugeicons-more-horizontal" class="size-3.5" /></span>
          </span>
        </div>
        <div class="obd-tabs">
          <span v-for="(tab, i) in TABS" :key="tab.label" class="obd-tab" :data-on="live && i === 0 ? '' : undefined">
            <span class="obd-sk obd-sk-sq" />
            <span v-if="live" class="obd-tab-label obd-in">{{ tab.label }}</span>
            <span v-else class="obd-sk" :style="{ width: `${tab.sk}px` }" />
          </span>
        </div>

        <div class="obd-content">
          <div :ref="setSection('top')" class="obd-kpis">
            <div v-for="(k, i) in kpis" :key="k.label" class="obd-card obd-kpi">
              <template v-if="live">
                <span class="obd-kpi-label obd-in" :style="{ animationDelay: `${i * 90}ms` }">{{ k.label }}</span>
                <span class="obd-kpi-value obd-in obd-in-slow" :style="{ animationDelay: `${120 + i * 90}ms` }"><i v-if="k.dot" class="obd-live-dot" />{{ k.value }}</span>
              </template>
              <template v-else>
                <span class="obd-sk" :style="{ width: `${k.sk}px` }" />
                <span class="obd-sk obd-sk-value" />
              </template>
            </div>
          </div>

          <div :ref="setSection('agent')" class="obd-section">
            <div class="obd-head">
              <span v-if="brand" class="obd-head-title obd-in">Your assistant</span>
              <span v-else class="obd-sk obd-sk-title" />
              <span class="obd-sk" style="width: 248px" />
            </div>
            <div class="obd-card obd-agent">
              <div class="obd-agent-who">
                <AgentMark :invert="!name" />
                <span v-if="name" :key="name" class="obd-text obd-in">{{ name }}</span>
                <span v-else class="obd-sk" style="width: 120px" />
                <span v-if="live" class="obd-tag obd-tag-green obd-in"><i class="obd-tag-dot" />Live</span>
                <span v-else class="obd-tag obd-in">Draft</span>
              </div>
              <div class="obd-bubble" :data-empty="greeting ? undefined : ''">
                <span v-if="greeting" :key="greeting" class="obd-say obd-in obd-in-slow">{{ greeting }}</span>
              </div>
              <div class="obd-agent-aka">
                <template v-if="aliases?.length">
                  <span class="obd-label">Also answers to</span>
                  <span v-for="a in aliases" :key="a" class="obd-tag obd-tag-blue obd-in" :title="a">{{ a }}</span>
                </template>
                <template v-else>
                  <span class="obd-sk" style="width: 88px" />
                  <span class="obd-sk obd-sk-value" style="width: 56px" />
                </template>
              </div>
            </div>
          </div>

          <div class="obd-section">
            <div class="obd-head">
              <span v-if="brand" class="obd-head-title obd-in">Conversations</span>
              <span v-else class="obd-sk obd-sk-title" />
              <span class="obd-sk" style="width: 248px" />
            </div>
            <div class="obd-card obd-chart">
              <span class="obd-chart-label"><span class="obd-sk obd-sk-sq" /><span class="obd-sk" style="width: 88px" /></span>
              <div class="obd-plot">
                <span class="obd-axis"><span v-for="i in 5" :key="i" class="obd-sk" style="width: 26px" /></span>
                <div class="obd-bars">
                  <i v-for="(h, i) in BARS" :key="i" :style="{ height: `${h}%`, animationDelay: `${300 + i * 24}ms` }" />
                </div>
              </div>
            </div>
          </div>

          <div :ref="setSection('table')" class="obd-section">
            <div class="obd-head">
              <span v-if="brand || sources?.length" class="obd-head-title obd-in">Knowledge</span>
              <span v-else class="obd-sk obd-sk-title" />
              <span class="obd-sk" style="width: 248px" />
            </div>
            <div class="obd-card obd-table">
              <div class="obd-tr" data-head>
                <span class="obd-td obd-td-dot"><span class="obd-sk" style="width: 12px" /></span>
                <span class="obd-td"><span class="obd-sk" style="width: 56px" /></span>
                <span class="obd-td"><span class="obd-sk" style="width: 40px" /></span>
                <span class="obd-td"><span class="obd-sk" style="width: 72px" /></span>
              </div>
              <div v-for="(row, i) in rows" :key="row ? `${i}-${row.state ?? 'learning'}` : `e-${i}`" class="obd-tr" :data-filled="row ? '' : undefined" :data-queued="row?.state === 'queued' || undefined">
                <span class="obd-td obd-td-dot" :class="row && 'obd-in'"><span class="obd-sk" style="width: 12px" /></span>
                <span class="obd-td" :class="row && 'obd-in'">
                  <template v-if="row">
                    <span class="obd-mono obd-mono-sm">{{ row.domain.charAt(0).toUpperCase() }}</span>
                    <span class="obd-text obd-in">{{ row.domain }}</span>
                  </template>
                  <template v-else><span class="obd-sk obd-sk-sq" /><span class="obd-sk" style="width: 104px" /></template>
                </span>
                <span class="obd-td" :class="row && 'obd-in'">
                  <span v-if="row?.state === 'queued'" class="obd-tag obd-in">Queued</span>
                  <span v-else-if="row" class="obd-tag obd-tag-blue obd-in"><i class="obd-tag-dot" />Learning</span>
                  <template v-else><span class="obd-sk obd-sk-sq" /><span class="obd-sk" style="width: 52px" /></template>
                </span>
                <span class="obd-td" :class="row && 'obd-in'"><span class="obd-sk obd-sk-sq" /><span class="obd-sk" style="width: 104px" /></span>
              </div>
            </div>
          </div>

          <div :ref="setSection('chat')" class="obd-section">
            <div class="obd-head">
              <span v-if="brand" class="obd-head-title obd-in">Test chat</span>
              <span v-else class="obd-sk obd-sk-title" />
              <span class="obd-sk" style="width: 248px" />
            </div>
            <div class="obd-card obd-chat">
              <div class="obd-msg">
                <AgentMark full class="mt-2.5" />
                <span class="obd-bubble obd-bubble-q">Can I change my plan mid-month?</span>
              </div>
              <div class="obd-msg">
                <AgentMark class="mt-[30px]" :thinking="!name" />
                <span class="obd-reply">
                  <span class="obd-chat-name">{{ name || 'Assistant' }}</span>
                  <span class="obd-bubble">
                    <span v-if="reply" :key="reply" class="obd-say obd-in obd-in-slow">{{ reply }}</span>
                    <span v-else class="obd-say-sk"><span class="obd-sk" style="width: 100%" /><span class="obd-sk" style="width: 50%" /></span>
                  </span>
                </span>
              </div>
              <div class="obd-hand">
                <span v-if="handoverTo" :key="handoverTo" class="obd-say obd-in obd-in-slow">Not sure? It hands over to <span class="obd-tag obd-tag-blue obd-in">{{ handoverTo }}</span></span>
                <span v-else-if="handoverTo === ''" key="self" class="obd-say obd-in obd-in-slow">It answers everything itself</span>
                <span v-else class="obd-sk" style="width: 160px" />
              </div>
            </div>
          </div>

          <div class="obd-pair">
            <div v-for="i in 2" :key="i" class="obd-card obd-kpi">
              <span class="obd-sk" style="width: 88px" />
              <span class="obd-sk" style="width: 160px" />
            </div>
          </div>

          <div class="obd-section">
            <div class="obd-head">
              <span class="obd-sk" style="width: 68px; height: 12px" />
              <span class="obd-sk" style="width: 200px" />
            </div>
            <div class="obd-card obd-table">
              <div v-for="i in ROWS" :key="i" class="obd-tr">
                <span class="obd-td obd-td-dot"><span class="obd-sk" style="width: 12px" /></span>
                <span class="obd-td"><span class="obd-sk obd-sk-sq" /><span class="obd-sk" style="width: 120px" /></span>
                <span class="obd-td"><span class="obd-sk" style="width: 48px" /></span>
                <span class="obd-td"><span class="obd-sk" style="width: 88px" /></span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style>
.obd-preview {
  position: absolute;
  z-index: 0;
  top: 56px;
  bottom: 0;
  left: 50%;
  width: 1088px;
  padding: 24px 0 0 8px;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
  mask-image: linear-gradient(transparent 0, #000 20px, #000 64%, transparent 96%);
}
.obd-win {
  position: relative;
  display: flex;
  width: 1080px;
  overflow: hidden;
  border-radius: 12px 0 0 0;
  background: var(--ob-page);
  box-shadow: var(--ob-shadow);
  transition: transform 1.1s cubic-bezier(0.65, 0, 0.35, 1);
}
.obd-win::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--ob-card) 70%, transparent) 50%, transparent 70%);
  pointer-events: none;
  transform: translateX(-100%);
  animation: obd-sheen 3.2s ease-in-out 1.2s infinite;
}
.obd-side {
  display: grid;
  flex: none;
  align-content: start;
  gap: 22px;
  width: 232px;
  padding: 10px 12px;
}
.obd-ws {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  margin: 0 -4px;
  padding: 0 8px;
  font-weight: 500;
}
.obd-ws-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.obd-ws-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--ob-faint);
  opacity: 0.6;
}
.obd-mono {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: var(--ob-dark);
  color: var(--ob-on-dark);
  font-size: 9.92px;
  font-weight: 500;
  line-height: 1;
}
.obd-mono-sm {
  width: 14px;
  height: 14px;
  font-size: 8.68px;
}
.obd-nav {
  display: grid;
  gap: 12px;
  padding: 0 4px;
}
.obd-nav-row {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 10px;
}
.obd-sk {
  display: block;
  flex: none;
  height: 8px;
  border-radius: 4px;
  background: var(--ob-sk);
}
.obd-sk-sq {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}
.obd-sk-sq16 {
  width: 16px;
  height: 16px;
}
.obd-sk-value {
  width: 44px;
  height: 16px;
  border-radius: 5px;
}
.obd-sk-title {
  width: 96px;
  height: 12px;
}
.obd-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  margin: 8px 0;
  border-radius: 10px 0 0 10px;
  background: var(--ob-card);
  box-shadow: var(--ob-shadow);
}
.obd-win[data-layout="flat"] .obd-body {
  margin: 0;
  border-radius: 0;
  box-shadow: inset 0.5px 0 0 var(--ob-line);
}
.obd-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 0 16px;
  color: var(--ob-faint);
  box-shadow: inset 0 -0.5px 0 var(--ob-line);
}
.obd-bar-title {
  color: var(--ob-muted);
  font-weight: 500;
  white-space: nowrap;
}
.obd-bar-tools {
  display: flex;
  gap: 6px;
  margin-left: auto;
}
.obd-tool {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--ob-tint);
  box-shadow: 0 0 0 0.5px var(--ob-line);
}
.obd-tabs {
  display: flex;
  flex: none;
  gap: 8px;
  height: 48px;
  padding: 10px 16px;
  box-shadow: inset 0 -0.5px 0 var(--ob-line);
}
.obd-tab {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 12px 0 10px;
  border-radius: 7px;
  box-shadow: 0 0 0 0.5px var(--ob-line);
}
.obd-tab[data-on] {
  background: var(--ob-tint);
}
.obd-tab-label {
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.obd-content {
  display: grid;
  gap: 28px;
  padding: 20px 16px 40px;
}
.obd-kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}
.obd-card {
  overflow: hidden;
  border-radius: 10px;
  box-shadow: 0 0 0 0.5px var(--ob-line);
}
.obd-kpi {
  display: grid;
  align-content: start;
  gap: 14px;
  min-height: 82px;
  padding: 16px;
}
.obd-kpi-label {
  color: var(--ob-muted);
  font-size: 12px;
  line-height: 8px;
}
.obd-kpi-value {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 18px;
  font-weight: 500;
  line-height: 16px;
}
.obd-section {
  display: grid;
  gap: 14px;
}
.obd-head {
  display: grid;
  align-content: start;
  gap: 8px;
  height: 28px;
}
.obd-head-title {
  font-size: 14px;
  font-weight: 500;
  line-height: 12px;
  white-space: nowrap;
}
.obd-agent {
  display: grid;
  align-content: start;
  gap: 14px;
  min-height: 168px;
  padding: 16px;
}
.obd-agent-who {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 420px;
  height: 28px;
}
.obd-text {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.obd-tag {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--ob-line);
  color: var(--ob-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 11px;
  white-space: nowrap;
  vertical-align: middle;
}
.obd-agent-who .obd-tag {
  margin-left: 2px;
}
.obd-tag-blue {
  background: color-mix(in srgb, var(--ob-blue) 10%, transparent);
  color: var(--ob-blue);
}
.obd-tag-green {
  background: rgba(95, 200, 138, 0.14);
  color: var(--ob-green);
}
.obd-tag-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  animation: obd-pulse 1.4s ease-in-out infinite;
}
.obd-bubble {
  display: grid;
  align-content: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 4px 12px 12px;
  background: var(--ob-tint);
  box-shadow: 0 0 0 0.5px var(--ob-line);
}
.obd-agent .obd-bubble {
  width: 420px;
  min-height: 60px;
}
.obd-agent .obd-bubble[data-empty] {
  width: 28px;
  min-height: 52px;
}
.obd-bubble-q {
  background: var(--ob-card);
  box-shadow: var(--ob-shadow);
}
.obd-say-sk {
  display: grid;
  gap: 8px;
}
.obd-agent-aka {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 20px;
}
.obd-label {
  margin-right: 2px;
  color: var(--ob-faint);
  font-size: 12px;
}
.obd-chart-label {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 36px;
  padding: 0 14px;
  box-shadow: inset 0 -0.5px 0 var(--ob-line);
}
.obd-plot {
  display: flex;
  gap: 14px;
  height: 210px;
  padding: 14px 14px 12px;
}
.obd-axis {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding-bottom: 4px;
}
.obd-bars {
  display: flex;
  flex: 1;
  align-items: flex-end;
  gap: 6px;
  padding-bottom: 4px;
  background-image: repeating-linear-gradient(var(--ob-line) 0, var(--ob-line) 1px, transparent 1px, transparent 25%);
}
.obd-bars i {
  flex: 1;
  border-radius: 3px 3px 1px 1px;
  background: var(--ob-sk);
  transform-origin: bottom;
  animation: obd-bar 0.8s cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
.obd-tr {
  display: grid;
  grid-template-columns: 44px 200px 120px 1fr;
  height: 34px;
  box-shadow: inset 0 -0.5px 0 var(--ob-line);
}
.obd-tr[data-head] {
  height: 36px;
  background: var(--ob-tint);
}
.obd-td {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0 12px;
  box-shadow: inset -0.5px 0 0 var(--ob-line);
}
.obd-td:last-child {
  box-shadow: none;
}
.obd-td-dot {
  justify-content: center;
  padding: 0;
}
.obd-tr[data-queued] .obd-td {
  opacity: 0.45;
}
.obd-chat {
  display: grid;
  grid-template-columns: 400px;
  align-content: start;
  gap: 12px;
  min-height: 252px;
  padding: 16px;
}
.obd-msg {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.obd-reply {
  display: grid;
  flex: 1;
  gap: 4px;
  min-width: 0;
}
.obd-chat-name {
  overflow: hidden;
  padding-left: 2px;
  color: var(--ob-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.obd-hand {
  display: flex;
  align-items: center;
  height: 20px;
  padding-left: 26px;
  color: var(--ob-ink);
  font-size: 12px;
}
.obd-hand .obd-tag {
  margin-left: 6px;
}
.obd-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.obd-pair .obd-kpi {
  min-height: 180px;
}
.obd-in {
  animation: obd-in 0.42s cubic-bezier(0.23, 1, 0.32, 1) backwards;
}
.obd-in-slow {
  animation-duration: 0.52s;
}
.obd-land {
  animation: obd-land 0.6s cubic-bezier(0.23, 1, 0.32, 1) both;
}
.obd-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #5fc88a;
  animation: obd-pulse 1.6s ease-in-out infinite;
}
@keyframes obd-in {
  from { opacity: 0; filter: blur(2px); transform: translateY(4px) scale(0.96); }
}
@keyframes obd-land {
  0% { transform: scale(0.97); }
  45% { transform: scale(1.02); }
}
@keyframes obd-bar {
  from { transform: scaleY(0); }
}
@keyframes obd-pulse {
  50% { opacity: 0.35; }
}
@keyframes obd-sheen {
  0% { transform: translateX(-100%); }
  60%, 100% { transform: translateX(100%); }
}
/* Below 1280px the preview's sidebar folds to an icon rail */
@container (max-width: 1280px) {
  .obd-side {
    width: 52px;
    padding: 10px 8px;
  }
  .obd-ws {
    justify-content: center;
    margin: 0;
    padding: 0;
  }
  .obd-ws > :not(:first-child) {
    display: none;
  }
  .obd-nav {
    justify-items: center;
    padding: 0;
  }
  .obd-nav > .obd-sk,
  .obd-nav-row > :not(:first-child) {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .obd-win { transition: none; }
  .obd-win::after { display: none; }
  .obd-in, .obd-land, .obd-bars i, .obd-tag-dot, .obd-live-dot { animation: none; }
}
</style>
