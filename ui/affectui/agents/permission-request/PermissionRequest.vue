<script lang="ts">
export type PermissionScope = 'once' | 'timed' | 'always'
export type PermissionRisk = 'safe' | 'risky' | 'destructive'

export interface PermissionDecision {
  allow: boolean
  scope: PermissionScope
  /** When it was decided, ms since epoch */
  at: number
  /** When a timed grant runs out, ms since epoch */
  until?: number
}

export interface PermissionAgent {
  name: string
  model?: string
  /** Iconify name of a small mark, e.g. the model maker's logo – initials when left out */
  avatar?: string
}

export interface PermissionPreviewItem {
  id: string
  label: string
  /** Right-aligned, e.g. "+12 −4" – a diff is tinted green and red */
  meta?: string
  /** Iconify name */
  icon?: string
}

const ALL_SCOPES: PermissionScope[] = ['once', 'timed', 'always']

/** 60 → "1 hour", 30 → "30 min", 90 → "1.5 hours" */
function spanLabel(min: number) {
  if (min < 60) return `${min} min`
  const h = Math.round((min / 60) * 10) / 10
  return `${h} ${h === 1 ? 'hour' : 'hours'}`
}

function clock(at: number) {
  return new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

function leftLabel(ms: number) {
  const min = Math.ceil(ms / 60_000)
  if (min >= 60) return `${Math.floor(min / 60)} h left`
  return `${Math.max(1, min)} min left`
}

/** Splits "+12 −4" into tinted parts; anything else stays one plain part */
function metaParts(meta: string) {
  const tokens = meta.trim().split(/\s+/)
  if (!tokens.every(t => /^[+\-−]\d[\d,.]*$/.test(t))) return [{ text: meta, tone: '' }]
  return tokens.map(t => ({ text: t, tone: t.startsWith('+') ? 'add' : 'del' }))
}

function initials(name: string) {
  return name.split(/\s+/).map(w => w.charAt(0)).join('').slice(0, 2).toUpperCase()
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface PermissionRequestProps {
  /** Who asks */
  agent: PermissionAgent
  /** What it wants to do, read after "wants to", e.g. "push to main" */
  action: string
  /** Where, e.g. "acme/web" – shown under the title with toolIcon */
  target?: string
  /** Iconify name of the tool's mark next to the target */
  toolIcon?: string
  /** Risky and destructive carry a tag; destructive also turns Allow red and leaves out Always */
  risk?: PermissionRisk
  /** The agent's own words on why it needs this */
  reason?: string
  /** Exactly what will happen – files, recipients, amounts */
  preview?: PermissionPreviewItem[]
  previewTitle?: string
  /** Rows shown before "N more" */
  previewLimit?: number
  /** The choices of how long; one choice hides the switch */
  scopes?: PermissionScope[]
  /** Controlled choice, for v-model:scope */
  scope?: PermissionScope
  defaultScope?: PermissionScope
  /** Minutes a timed grant holds */
  duration?: number
  /** Controlled decision, for v-model:decision – null while it waits */
  decision?: PermissionDecision | null
  defaultDecision?: PermissionDecision | null
  /** The clock, ms since epoch – without it the card ticks every second while a timed grant runs */
  now?: number
}

const props = withDefaults(defineProps<PermissionRequestProps>(), {
  risk: 'risky',
  previewTitle: 'What will happen',
  previewLimit: 3,
  scopes: () => ALL_SCOPES,
  scope: undefined,
  defaultScope: 'once',
  duration: 60,
  decision: undefined,
  defaultDecision: null,
  now: undefined,
})

const emit = defineEmits<{
  'update:scope': [scope: PermissionScope]
  /** Allow, Deny – and null for Revoke, Change or Ask again */
  'update:decision': [decision: PermissionDecision | null]
}>()

defineSlots<{
  /** Replaces the agent's mark */
  'avatar'?: () => unknown
  /** Replaces the tool's mark next to the target */
  'tool-icon'?: () => unknown
  /** Replaces a preview row's icon */
  'preview-icon'?: (props: { item: PermissionPreviewItem }) => unknown
}>()

const uid = useId()

/* ---------- Scope ---------- */

const choices = computed(() => {
  const list = props.scopes.filter(s => ALL_SCOPES.includes(s))
  const allowed = props.risk === 'destructive' ? list.filter(s => s !== 'always') : list
  return allowed.length ? allowed : ['once' as const]
})
const alwaysBlocked = computed(() => props.risk === 'destructive' && props.scopes.includes('always'))

const ownScope = ref<PermissionScope>(props.defaultScope)
const currentScope = computed<PermissionScope>(() => {
  const s = props.scope ?? ownScope.value
  return choices.value.includes(s) ? s : choices.value[0]!
})
function setScope(s: PermissionScope) {
  if (props.scope === undefined) ownScope.value = s
  emit('update:scope', s)
}

const scopeLabel = (s: PermissionScope) => (s === 'once' ? 'Just once' : s === 'timed' ? spanLabel(props.duration) : 'Always')
const allowLabel = computed(() => {
  const s = currentScope.value
  return s === 'once' ? 'Allow once' : s === 'timed' ? `Allow for ${spanLabel(props.duration)}` : 'Allow always'
})

const scopeButtons = ref<HTMLButtonElement[]>([])
function onScopeKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  e.stopPropagation()
  moveScope(e.key === 'ArrowRight' ? 1 : -1, true)
}
function moveScope(step: number, focus = false) {
  const list = choices.value
  const i = list.indexOf(currentScope.value)
  const next = list[(i + step + list.length) % list.length]!
  setScope(next)
  if (focus) nextTick(() => scopeButtons.value[list.indexOf(next)]?.focus())
}

/* ---------- Decision ---------- */

const ownDecision = ref<PermissionDecision | null>(props.defaultDecision)
const current = computed(() => (props.decision !== undefined ? props.decision : ownDecision.value))

// Times only render on the client, so server and browser never disagree on the time zone
const mounted = ref(false)
const tick = ref(0)
const clockNow = computed(() => props.now ?? (tick.value || Date.now()))

function decide(next: PermissionDecision | null) {
  if (props.decision === undefined) ownDecision.value = next
  emit('update:decision', next)
}

function allow() {
  const at = props.now ?? Date.now()
  const scope = currentScope.value
  decide({ allow: true, scope, at, until: scope === 'timed' ? at + props.duration * 60_000 : undefined })
}
function deny() {
  decide({ allow: false, scope: currentScope.value, at: props.now ?? Date.now() })
}

function onKey(e: KeyboardEvent) {
  if (current.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    deny()
  }
  else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) {
    e.preventDefault()
    allow()
  }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target as HTMLElement).closest('input, textarea')) {
    e.preventDefault()
    moveScope(e.key === 'ArrowRight' ? 1 : -1)
  }
}

const expired = computed(() => {
  const d = current.value
  return !!d && d.allow && d.scope === 'timed' && d.until != null && clockNow.value >= d.until
})

const decided = computed(() => {
  const d = current.value
  if (!d) return null
  const who = props.agent.name
  if (expired.value) return { tone: 'expired', title: 'Access expired', sub: `${who} will ask again`, button: 'Ask again' }
  if (!d.allow) return { tone: 'denied', title: 'Denied', sub: `${who} was told and won't do it`, button: 'Change' }
  if (d.scope === 'timed') {
    const left = (d.until ?? d.at) - clockNow.value
    return { tone: 'allowed', title: `Allowed for ${spanLabel(props.duration)}`, sub: mounted.value ? `${leftLabel(left)} · until ${clock(d.until ?? d.at)}` : '', button: 'Revoke' }
  }
  if (d.scope === 'always') return { tone: 'allowed', title: 'Allowed always', sub: mounted.value ? `Since ${clock(d.at)} · until you revoke` : '', button: 'Revoke' }
  return { tone: 'allowed', title: 'Allowed once', sub: mounted.value ? `At ${clock(d.at)} · it won't carry over` : '', button: 'Change' }
})

const drain = computed(() => {
  const d = current.value
  if (!d || !d.allow || d.scope !== 'timed' || d.until == null || expired.value) return null
  return Math.max(0, Math.min(1, (d.until - clockNow.value) / (d.until - d.at)))
})

const announce = computed(() => {
  if (!decided.value) return ''
  return expired.value ? `Access expired: ${props.action}` : `${decided.value.title}: ${props.action}`
})

/* ---------- Clock and fold ---------- */

let timer: ReturnType<typeof setInterval> | undefined
function syncTimer() {
  const d = current.value
  const ticking = props.now === undefined && !!d?.allow && d.scope === 'timed' && !expired.value
  if (ticking && !timer) timer = setInterval(() => (tick.value = Date.now()), 1000)
  else if (!ticking && timer) {
    clearInterval(timer)
    timer = undefined
  }
}

const root = ref<HTMLElement>()
const inner = ref<HTMLElement>()
const row = ref<HTMLElement>()
const height = ref<number>()
let ro: ResizeObserver | undefined

onMounted(() => {
  mounted.value = true
  tick.value = Date.now()
  syncTimer()
  if (inner.value) {
    ro = new ResizeObserver(() => (height.value = inner.value?.offsetHeight))
    ro.observe(inner.value)
  }
})
onBeforeUnmount(() => {
  clearInterval(timer)
  ro?.disconnect()
})
watch([current, () => props.now, expired], syncTimer)

// Keep the focus in the card when it folds
watch(() => !!current.value, (isDecided) => {
  if (!isDecided || !root.value?.contains(document.activeElement)) return
  nextTick(() => row.value?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }))
})

const shown = computed(() => (props.preview ?? []).slice(0, props.previewLimit))
const more = computed(() => Math.max(0, (props.preview?.length ?? 0) - props.previewLimit))
const defaultIcon = (item: PermissionPreviewItem) => item.icon ?? 'i-lucide-file-text'
</script>

<template>
  <div ref="root" class="prc @container" :data-risk="risk">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <div class="prc-card" :style="height ? { height: `${height}px` } : undefined">
      <div ref="inner">
        <Transition name="prc-fold" mode="out-in">
          <div
            v-if="!decided"
            key="ask"
            role="dialog"
            :aria-labelledby="`${uid}-title`"
            :aria-describedby="reason ? `${uid}-reason` : undefined"
            @keydown="onKey"
          >
            <div class="prc-body">
              <header class="prc-head">
                <span class="prc-avatar" aria-hidden="true">
                  <slot name="avatar">
                    <UIcon v-if="agent.avatar" :name="agent.avatar" class="size-[17px]" />
                    <span v-else>{{ initials(agent.name) }}</span>
                  </slot>
                </span>
                <span class="prc-who">
                  <span :id="`${uid}-title`" class="prc-title"><b>{{ agent.name }}</b> wants to <b>{{ action }}</b></span>
                  <span v-if="target" class="prc-target" :title="target">
                    <span v-if="toolIcon || $slots['tool-icon']" class="prc-tool" aria-hidden="true">
                      <slot name="tool-icon"><UIcon :name="toolIcon!" class="size-[13px]" /></slot>
                    </span>
                    <span class="truncate">{{ target }}</span>
                  </span>
                </span>
                <span v-if="risk !== 'safe'" class="prc-risk">
                  <UIcon :name="risk === 'destructive' ? 'i-lucide-octagon-alert' : 'i-lucide-triangle-alert'" class="size-[13px]" />
                  {{ risk === 'destructive' ? 'Destructive' : 'Risky' }}
                </span>
              </header>
              <p v-if="reason" :id="`${uid}-reason`" class="prc-reason">
                {{ reason }}
              </p>
            </div>

            <section v-if="preview?.length" class="prc-preview" :aria-labelledby="`${uid}-preview`">
              <h4 :id="`${uid}-preview`" class="prc-preview-title">
                {{ previewTitle }} <span class="prc-count">{{ preview.length }}</span>
              </h4>
              <ul class="prc-list">
                <li v-for="(item, i) in shown" :key="item.id" class="prc-item" :style="{ '--i': i }">
                  <span class="prc-item-icon" aria-hidden="true">
                    <slot name="preview-icon" :item="item">
                      <UIcon :name="defaultIcon(item)" class="size-[17px]" />
                    </slot>
                  </span>
                  <span class="prc-item-label" :title="item.label">{{ item.label }}</span>
                  <span v-if="item.meta" class="prc-item-meta">
                    <span v-for="(part, j) in metaParts(item.meta)" :key="j" :data-tone="part.tone || undefined">{{ part.text }}</span>
                  </span>
                </li>
                <li v-if="more" class="prc-more" :style="{ '--i': shown.length }">
                  {{ more }} more
                </li>
              </ul>
            </section>

            <div class="prc-foot">
              <div
                v-if="choices.length > 1"
                class="prc-scopes"
                role="radiogroup"
                aria-label="How long"
                :style="{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }"
                @keydown="onScopeKey"
              >
                <button
                  v-for="s in choices"
                  :key="s"
                  ref="scopeButtons"
                  type="button"
                  role="radio"
                  class="prc-scope"
                  :aria-checked="s === currentScope"
                  :tabindex="s === currentScope ? 0 : -1"
                  @click="setScope(s)"
                >
                  {{ scopeLabel(s) }}
                </button>
              </div>
              <span v-if="alwaysBlocked" class="prc-note">Destructive actions can't be allowed for always</span>
              <div class="prc-actions">
                <button type="button" class="prc-btn prc-deny" @click="deny">
                  Deny <kbd class="prc-kbd">Esc</kbd>
                </button>
                <button type="button" class="prc-btn prc-allow" :aria-label="allowLabel" @click="allow">
                  <span class="prc-allow-label">
                    <Transition name="prc-label" mode="out-in">
                      <span :key="allowLabel">{{ allowLabel }}</span>
                    </Transition>
                  </span>
                  <kbd class="prc-kbd" aria-hidden="true">↵</kbd>
                </button>
              </div>
            </div>
          </div>

          <div v-else ref="row" key="row" class="prc-row" :data-tone="decided.tone">
            <span class="prc-mark" aria-hidden="true">
              <!-- Icons: Hugeicons Free (MIT) -->
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9.25" />
                <path v-if="decided.tone === 'allowed'" d="M8.5 12.5l2.5 2.5 4.5-5.5" />
                <path v-else-if="decided.tone === 'denied'" d="M14.5 9.5l-5 5M9.5 9.5l5 5" />
                <path v-else d="M12 7.5V12l2.5 2" />
              </svg>
            </span>
            <span class="prc-row-text">
              <span class="prc-row-title" :title="`${decided.title} · ${action}`">{{ decided.title }}<span class="prc-row-action"> · {{ action }}</span></span>
              <span class="prc-row-sub" :title="decided.sub">{{ decided.sub || ' ' }}</span>
            </span>
            <button type="button" class="prc-row-btn" @click="decide(null)">
              {{ decided.button }}
            </button>
            <span v-if="drain != null" class="prc-drain" aria-hidden="true">
              <span :style="{ transform: `scaleX(${drain})` }" />
            </span>
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style>
.prc {
  --ui-prc-ink: rgba(0, 0, 0, 0.88);
  --ui-prc-strong: #000;
  --ui-prc-text: rgba(0, 0, 0, 0.61);
  --ui-prc-muted: rgba(0, 0, 0, 0.45);
  --ui-prc-faint: rgba(0, 0, 0, 0.27);
  --ui-prc-icon: rgba(0, 0, 0, 0.447);
  --ui-prc-card: #fff;
  --ui-prc-fill: rgba(0, 0, 0, 0.06);
  --ui-prc-wash: rgba(0, 0, 0, 0.03);
  --ui-prc-line: rgba(0, 0, 0, 0.06);
  --ui-prc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ui-prc-primary: #171717;
  --ui-prc-on-primary: #fff;
  --ui-prc-focus: rgba(0, 96, 226, 0.7);
  --ui-prc-ok-fg: #007d2ee0;
  --ui-prc-ok-bg: #00a43319;
  --ui-prc-warn-fg: #b25e00;
  --ui-prc-warn-bg: #ff9c0029;
  --ui-prc-danger-fg: #d72400da;
  --ui-prc-danger-bg: #f52b0018;
  --ui-prc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  width: 100%;
  max-width: 420px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--ui-prc-text);
}
.dark .prc, [data-theme='dark'] .prc {
  --ui-prc-ink: rgba(255, 255, 255, 0.9);
  --ui-prc-strong: #fff;
  --ui-prc-text: rgba(255, 255, 255, 0.62);
  --ui-prc-muted: rgba(255, 255, 255, 0.45);
  --ui-prc-faint: rgba(255, 255, 255, 0.28);
  --ui-prc-icon: rgba(255, 255, 255, 0.5);
  --ui-prc-card: #1c1c1f;
  --ui-prc-fill: rgba(255, 255, 255, 0.08);
  --ui-prc-wash: rgba(255, 255, 255, 0.04);
  --ui-prc-line: rgba(255, 255, 255, 0.08);
  --ui-prc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --ui-prc-primary: #ededed;
  --ui-prc-on-primary: #111113;
  --ui-prc-focus: rgba(77, 141, 255, 0.8);
  --ui-prc-ok-fg: #5fc88a;
  --ui-prc-ok-bg: #00f04a1f;
  --ui-prc-warn-fg: #ffb35c;
  --ui-prc-warn-bg: #fb6a0025;
  --ui-prc-danger-fg: #ff8a7a;
  --ui-prc-danger-bg: #ff35232b;
}

.prc-card {
  overflow: hidden;
  border-radius: 10px;
  background: var(--ui-prc-card);
  box-shadow: var(--ui-prc-shadow);
  transition: height 420ms var(--ui-prc-ease);
}
.prc button { cursor: pointer; }
.prc button:focus-visible { outline: 2px solid var(--ui-prc-focus); outline-offset: 1px; }

.prc-body { padding: 15px 18px 15px 17px; }
.prc-head { display: flex; align-items: center; gap: 11px; min-width: 0; }
.prc-avatar { display: grid; place-items: center; flex-shrink: 0; width: 30px; height: 30px; border-radius: 7px; background: var(--ui-prc-card); box-shadow: var(--ui-prc-shadow); font-size: 11px; font-weight: 500; color: var(--ui-prc-strong); }
.prc-who { display: grid; flex: 1; min-width: 0; }
.prc-title { min-width: 0; line-height: 22px; color: var(--ui-prc-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.prc-title b { font-weight: 500; color: var(--ui-prc-strong); }
.prc-target { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 12px; line-height: 17px; color: var(--ui-prc-muted); }
.prc-tool { display: grid; place-items: center; flex-shrink: 0; color: var(--ui-prc-strong); }
.prc-risk { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; align-self: flex-start; height: 19px; margin: 1px -3px 0 0; padding: 0 5px; border-radius: 4px; font-size: 11px; line-height: 16px; font-weight: 500; color: var(--ui-prc-warn-fg); background: var(--ui-prc-warn-bg); }
.prc[data-risk='destructive'] .prc-risk { color: var(--ui-prc-danger-fg); background: var(--ui-prc-danger-bg); }
.prc-reason { margin: 13px 0 0 41px; padding-left: 11px; border-left: 2px solid var(--ui-prc-fill); font-size: 13px; line-height: 19.5px; color: var(--ui-prc-text); }

.prc-preview { padding: 14px 11px 5px; border-top: 1px solid var(--ui-prc-line); }
.prc-preview-title { display: flex; align-items: center; gap: 7px; margin: 0 6px 4px; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--ui-prc-muted); }
.prc-count { display: inline-grid; place-items: center; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 4px; font-size: 10px; font-weight: 500; color: var(--ui-prc-text); background: var(--ui-prc-card); box-shadow: var(--ui-prc-shadow); font-variant-numeric: tabular-nums; }
.prc-list { display: grid; margin: 0; padding: 0; list-style: none; }
.prc-item { display: flex; align-items: center; gap: 11px; height: 32.5px; padding: 0 6px; border-radius: 6px; color: var(--ui-prc-ink); animation: prc-rise 360ms var(--ui-prc-ease) both; animation-delay: calc(60ms + var(--i) * 55ms); }
.prc-item:hover { background: var(--ui-prc-wash); }
.prc-item-icon { display: grid; place-items: center; flex-shrink: 0; width: 17px; color: var(--ui-prc-icon); }
.prc-item-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.prc-item-meta { display: inline-flex; gap: 4px; flex-shrink: 0; font-size: 12px; color: var(--ui-prc-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.prc-item-meta [data-tone='add'] { color: var(--ui-prc-ok-fg); }
.prc-item-meta [data-tone='del'] { color: var(--ui-prc-danger-fg); }
.prc-more { height: 30px; padding-left: 34px; line-height: 28px; color: var(--ui-prc-muted); animation: prc-rise 360ms var(--ui-prc-ease) both; animation-delay: calc(60ms + var(--i) * 55ms); }

.prc-foot { display: grid; padding: 14px 17px 17px; border-top: 1px solid var(--ui-prc-line); }
.prc-scopes { display: grid; gap: 8.5px; margin-bottom: 13px; }
.prc-scope { height: 26px; padding: 0 8px; border-radius: 6px; font-size: 12px; line-height: 18px; font-weight: 500; color: var(--ui-prc-text); background: var(--ui-prc-fill); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease; }
.prc-scope:hover { color: var(--ui-prc-ink); }
.prc-scope[aria-checked='true'] { color: var(--ui-prc-strong); background: var(--ui-prc-card); box-shadow: var(--ui-prc-shadow); }
.prc-note { margin: -7px 0 14px; font-size: 11px; line-height: 16px; color: var(--ui-prc-muted); }
.prc-actions { display: flex; justify-content: flex-end; gap: 9px; }
.prc-btn { display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px 0 13px; border-radius: 6px; font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; transition: background-color 160ms ease, transform 120ms ease; }
.prc-btn:active { transform: scale(0.98); }
.prc-deny { color: var(--ui-prc-ink); background: var(--ui-prc-card); box-shadow: var(--ui-prc-shadow); }
.prc-deny:hover { background: var(--ui-prc-wash); }
.prc-allow { gap: 9px; padding-right: 5px; color: var(--ui-prc-on-primary); background: var(--ui-prc-primary); }
.prc-allow:hover { opacity: 0.9; }
.prc[data-risk='destructive'] .prc-allow { color: #fff; background: var(--ui-prc-danger-fg); }
.prc-allow-label { display: inline-grid; }
.prc-kbd { display: inline-grid; place-items: center; min-width: 19px; height: 19px; padding: 0 4px; border-radius: 4px; font: inherit; font-size: 10px; line-height: 16px; font-weight: 500; color: var(--ui-prc-muted); background: var(--ui-prc-fill); }
.prc-allow .prc-kbd { color: color-mix(in srgb, var(--ui-prc-on-primary) 72%, transparent); background: color-mix(in srgb, var(--ui-prc-on-primary) 16%, transparent); }
.prc[data-risk='destructive'] .prc-allow .prc-kbd { color: rgba(255, 255, 255, 0.72); background: rgba(255, 255, 255, 0.16); }

.prc-row { position: relative; display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 10px 11px 10px 17px; }
.prc-mark { display: grid; place-items: center; flex-shrink: 0; width: 18px; color: var(--ui-prc-muted); animation: prc-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1) 120ms both; }
.prc-row[data-tone='allowed'] .prc-mark { color: var(--ui-prc-ok-fg); }
.prc-row[data-tone='denied'] .prc-mark { color: var(--ui-prc-danger-fg); }
.prc-row-text { display: grid; flex: 1; min-width: 0; }
.prc-row-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 22px; font-weight: 500; color: var(--ui-prc-strong); }
.prc-row-action { font-weight: 400; color: var(--ui-prc-muted); }
.prc-row-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 17px; color: var(--ui-prc-muted); font-variant-numeric: tabular-nums; }
.prc-row-btn { flex-shrink: 0; height: 30px; padding: 0 11px; border-radius: 6px; font-size: 12px; line-height: 20px; font-weight: 500; color: var(--ui-prc-text); transition: background-color 160ms ease, color 160ms ease; }
.prc-row-btn:hover { color: var(--ui-prc-ink); background: var(--ui-prc-fill); }
.prc-drain { position: absolute; inset: auto 0 0 0; height: 2px; background: var(--ui-prc-wash); }
.prc-drain > span { position: absolute; inset: 0; background: var(--ui-prc-ok-fg); opacity: 0.7; transform-origin: left; transition: transform 300ms linear; }

.prc-fold-leave-active { transition: opacity 180ms ease, filter 180ms ease; }
.prc-fold-enter-active { transition: opacity 240ms ease 40ms, transform 280ms var(--ui-prc-ease) 40ms; }
.prc-fold-leave-to { opacity: 0; filter: blur(3px); }
.prc-fold-enter-from { opacity: 0; transform: translateY(3px); }
.prc-label-enter-active, .prc-label-leave-active { transition: opacity 140ms ease, transform 160ms var(--ui-prc-ease), filter 140ms ease; }
.prc-label-enter-from { opacity: 0; transform: translateY(3px); filter: blur(2px); }
.prc-label-leave-to { opacity: 0; transform: translateY(-3px); filter: blur(2px); }

/* Narrow: the reason loses its indent, the buttons share the width and the hints go */
@container (max-width: 339px) {
  .prc-reason { margin-left: 0; }
  .prc-actions > .prc-btn { flex: 1; justify-content: center; }
  .prc-kbd { display: none; }
}
@media (pointer: coarse) {
  .prc-scope { height: 36px; }
  .prc-btn { height: 40px; padding: 0 14px; }
  .prc-kbd { display: none; }
}

@keyframes prc-rise { from { opacity: 0; transform: translateY(4px); } }
@keyframes prc-pop { 0% { opacity: 0; transform: scale(0.5); } 100% { opacity: 1; transform: scale(1); } }
@media (prefers-reduced-motion: reduce) {
  .prc *, .prc-card, .prc-fold-enter-active, .prc-fold-leave-active, .prc-label-enter-active, .prc-label-leave-active { animation: none !important; transition: none !important; }
}
</style>
