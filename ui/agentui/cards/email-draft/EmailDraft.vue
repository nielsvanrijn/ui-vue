<script lang="ts">
import { defaultContacts, defaultTones } from './draft'

const DEFAULT_LINK = { label: 'Review quote', href: '#' }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { escapeRe, first, initials, NO_ONE, type DraftContact, type DraftPhase, type DraftTone } from './draft'

const props = withDefaults(defineProps<{
  /** Reference of the record, e.g. a subscription or invoice number */
  reference?: string
  /** Account or company under the reference */
  account?: string
  /** Amount shown on the right */
  amount?: string
  /** Status chip next to the reference */
  status?: string
  /** Who wrote the draft */
  agent?: string
  contacts?: DraftContact[]
  attachment?: string | null
  /** Text variants to switch between – the first one is shown first */
  tones?: DraftTone[]
  /** Label and target of the link appended to the email */
  link?: { label: string, href: string }
}>(), {
  reference: 'SUB-1182',
  account: 'Northwind Logistics',
  amount: '$8,900',
  status: 'Renews in 5 days',
  agent: 'Renewal agent',
  contacts: () => defaultContacts,
  attachment: 'Renewal-quote.pdf',
  tones: () => defaultTones,
  link: () => DEFAULT_LINK,
})
const emit = defineEmits<{
  send: [email: { to: DraftContact, body: string, attachment: string | null }]
  discard: []
}>()

const to = ref<DraftContact>(props.contacts[0] ?? NO_ONE)
const file = ref<string | null>(props.attachment)
const tone = ref(props.tones[0]?.id ?? '')
// Edited text wins over the generated variant until the tone or recipient changes
const edited = ref<string | null>(null)
const editing = ref(false)
const menu = ref(false)
const phase = ref<DraftPhase>('draft')
const toneKey = ref(0)
const textRef = shallowRef<HTMLTextAreaElement>()
const menuRef = shallowRef<HTMLElement>()
const timers: ReturnType<typeof setTimeout>[] = []

const generated = computed(() => props.tones.find(t => t.id === tone.value)?.body(to.value) ?? '')
const body = computed(() => edited.value ?? generated.value)

// Close the recipient menu on an outside press or Escape
function onDown(e: PointerEvent) {
  if (!menuRef.value?.contains(e.target as Node)) menu.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') menu.value = false
}
watch(menu, (open) => {
  const add = open ? document.addEventListener : document.removeEventListener
  add.call(document, 'pointerdown', onDown as EventListener)
  add.call(document, 'keydown', onKey as EventListener)
})

// The edit field grows with its text
watch([editing, body], () => {
  const el = textRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}, { flush: 'post' })

function startEditing() {
  edited.value = body.value
  editing.value = true
  nextTick(() => {
    const el = textRef.value
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  })
}

function pickTone(id: string) {
  if (id === tone.value && edited.value === null) return
  tone.value = id
  edited.value = null
  editing.value = false
  toneKey.value++
}

function pickContact(c: DraftContact) {
  const prev = to.value
  to.value = c
  menu.value = false
  // Keep manual edits, but follow the new name in the text – the full name first, then the first name alone
  const full = prev.name.trim()
  const parts = [full && escapeRe(full), first(prev) && `\\b${escapeRe(first(prev))}\\b`].filter(Boolean)
  if (edited.value !== null && parts.length)
    edited.value = edited.value.replace(new RegExp(parts.join('|'), 'g'), m => (m === full ? c.name.trim() : first(c)))
}

function send() {
  if (phase.value !== 'draft' || !to.value.email) return
  editing.value = false
  phase.value = 'sending'
  timers.push(setTimeout(() => {
    phase.value = 'sent'
    emit('send', { to: to.value, body: `${body.value} ${props.link.label}: ${props.link.href}`, attachment: file.value })
  }, 900))
}

function discard() {
  editing.value = false
  phase.value = 'discarded'
  emit('discard')
}

const undo = () => (phase.value = 'draft')

function onEditKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    send()
  }
  if (e.key === 'Escape') editing.value = false
}

const open = computed(() => phase.value === 'draft' || phase.value === 'sending')
const badge = computed(() =>
  phase.value === 'sent'
    ? { text: 'Sent', tone: 'ok' }
    : phase.value === 'discarded'
      ? { text: 'Discarded', tone: 'muted' }
      : { text: 'Ready for review', tone: 'ok' },
)

// Only the email part glides to its new height; the transition starts after the first frame
const outer = shallowRef<HTMLElement>()
const inner = shallowRef<HTMLElement>()
const smooth = ref(false)
let ro: ResizeObserver | undefined
let frame = 0
onMounted(() => {
  const sync = () => outer.value && inner.value && (outer.value.style.height = `${inner.value.offsetHeight}px`)
  sync()
  ro = new ResizeObserver(sync)
  if (inner.value) ro.observe(inner.value)
  frame = requestAnimationFrame(() => (smooth.value = true))
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(frame)
  timers.forEach(t => clearTimeout(t))
  document.removeEventListener('pointerdown', onDown)
  document.removeEventListener('keydown', onKey)
})

defineExpose({ send, discard, undo })
</script>

<template>
  <div class="edc" :data-phase="phase">
    <!-- The record the email is about -->
    <div class="edc__record">
      <div class="edc__ref">
        <span class="edc__id" :title="reference">{{ reference }}</span>
        <span v-if="status" class="edc__status" dir="auto" :title="status">{{ status }}</span>
        <span class="edc__amount">{{ amount }}</span>
      </div>
      <span class="edc__account" dir="auto">{{ account }}</span>
    </div>

    <!-- Email ↔ receipt – the last row below always stays in view -->
    <div ref="outer" class="edc__outer" :data-menu="menu ? '' : undefined" :data-smooth="smooth ? '' : undefined">
      <div ref="inner">
        <div v-if="open" class="edc__draft" :data-sending="phase === 'sending' ? '' : undefined">
          <div class="edc__meta">
            <div ref="menuRef" class="edc__to">
              <span class="edc__label">To</span>
              <button
                v-if="to.email"
                type="button"
                class="edc__recipient"
                aria-haspopup="listbox"
                :aria-expanded="menu"
                :title="`${to.name} <${to.email}>`"
                @click="menu = !menu"
              >
                <span class="edc__name" dir="auto">{{ to.name }}</span>
                <span class="edc__email">{{ to.email }}</span>
                <UIcon name="i-lucide-chevron-down" class="edc__chevron" />
              </button>
              <span v-else class="edc__email">No recipient</span>
              <ul v-if="menu" class="edc__menu" role="listbox" aria-label="Recipient">
                <li v-for="(c, i) in contacts" :key="`${c.email}-${i}`">
                  <button type="button" role="option" :aria-selected="c.email === to.email" @click="pickContact(c)">
                    <span class="edc__avatar" aria-hidden="true">{{ initials(c.name) }}</span>
                    <span class="edc__menu-text" dir="auto">
                      {{ c.name }}
                      <small>{{ c.email }}</small>
                    </span>
                    <UIcon v-if="c.email === to.email" name="i-lucide-check" class="edc__tick edc__ok" />
                  </button>
                </li>
              </ul>
            </div>
            <span v-if="file" class="edc__file">
              <UIcon name="i-lucide-paperclip" class="edc__file-icon edc__clip" />
              <span class="edc__file-name" :title="file">{{ file }}</span>
              <button type="button" :aria-label="`Remove ${file}`" @click="file = null">
                <UIcon name="i-lucide-x" class="edc__x" />
              </button>
            </span>
            <button v-else-if="attachment" type="button" class="edc__attach" @click="file = attachment">
              <UIcon name="i-lucide-plus" class="edc__plus" />
              <span class="edc__file-name" :title="attachment">Attach {{ attachment }}</span>
            </button>
          </div>

          <div class="edc__body">
            <textarea
              v-if="editing"
              ref="textRef"
              v-model="edited"
              class="edc__edit"
              dir="auto"
              aria-label="Email text"
              @keydown="onEditKey"
              @blur="editing = false"
            />
            <p v-else :key="toneKey" class="edc__text" dir="auto" title="Click to edit" @click="startEditing">
              {{ body }} <a :href="link.href" @click.stop>{{ link.label }}</a>
            </p>
          </div>

          <div class="edc__tune">
            <div class="edc__tones" role="group" aria-label="Tone">
              <button
                v-for="t in tones"
                :key="t.id"
                type="button"
                :aria-pressed="tone === t.id && edited === null"
                @click="pickTone(t.id)"
              >
                {{ t.label }}
              </button>
              <button type="button" class="edc__edit-btn" :aria-pressed="editing" aria-label="Edit text" @click="startEditing">
                <UIcon name="i-lucide-pencil" class="edc__pen" />
              </button>
            </div>
            <span class="edc__hint">⌘ Enter to send</span>
          </div>
        </div>

        <div v-else class="edc__receipt" role="status">
          <span class="edc__receipt-icon" :data-tone="phase === 'sent' ? 'ok' : 'muted'" aria-hidden="true">
            <UIcon :name="phase === 'sent' ? 'i-lucide-check' : 'i-lucide-x'" :class="phase === 'sent' ? 'edc__ok' : 'edc__x'" />
          </span>
          <span class="edc__receipt-text">
            <template v-if="phase === 'sent'">Sent to <b dir="auto">{{ to.name }}</b>{{ file ? ` with ${file}` : '' }}</template>
            <template v-else>Draft discarded</template>
          </span>
          <button type="button" class="edc__undo" @click="undo">
            Undo
          </button>
        </div>
      </div>
    </div>

    <!-- The last row: who wrote it, its state, and the decision -->
    <div class="edc__foot">
      <span class="edc__agent" :title="agent">{{ agent }}</span>
      <span :key="badge.text" class="edc__badge" :data-tone="badge.tone">{{ badge.text }}</span>
      <div v-if="open" class="edc__buttons">
        <button type="button" class="edc__secondary" :disabled="phase === 'sending'" @click="discard">
          Discard
        </button>
        <button type="button" class="edc__primary" :disabled="phase === 'sending' || !to.email" @click="send">
          <template v-if="phase === 'sending'">
            <span class="edc__spinner" aria-hidden="true" />
            Sending
          </template>
          <template v-else>
            Send email
          </template>
        </button>
      </div>
    </div>
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .edc */
.edc {
  --edc-card: #fff;
  --edc-strong: #000;
  --edc-ink: rgba(0, 0, 0, 0.88);
  --edc-text: rgba(0, 0, 0, 0.61);
  --edc-muted: rgba(0, 0, 0, 0.45);
  --edc-faint: rgba(0, 0, 0, 0.27);
  --edc-icon: rgba(0, 0, 0, 0.447);
  --edc-line: rgba(0, 0, 0, 0.06);
  --edc-fill: rgba(0, 0, 0, 0.06);
  --edc-wash: rgba(0, 0, 0, 0.03);
  --edc-solid: rgba(0, 0, 0, 0.88);
  --edc-on-solid: #fcfcfc;
  --edc-accent: rgba(0, 96, 226, 0.765);
  --edc-ok: #1e8a4f;
  --edc-ok-bg: color-mix(in srgb, #5fc88a 8%, transparent);
  --edc-warn: #b48906;
  --edc-warn-bg: color-mix(in srgb, #e8b000 12%, transparent);
  /* Strokes are shadows: a 0.5px hairline plus a soft lift */
  --edc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --edc-shadow-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --edc-focus: rgba(0, 96, 226, 0.7);
  --edc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  position: relative;
  box-sizing: border-box;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 480px;
  border-radius: 10px;
  background: var(--edc-card);
  box-shadow: var(--edc-shadow);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--edc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .edc {
  --edc-card: #1c1c1e;
  --edc-strong: #fff;
  --edc-ink: rgba(255, 255, 255, 0.9);
  --edc-text: rgba(255, 255, 255, 0.62);
  --edc-muted: rgba(255, 255, 255, 0.46);
  --edc-faint: rgba(255, 255, 255, 0.3);
  --edc-icon: rgba(255, 255, 255, 0.5);
  --edc-line: rgba(255, 255, 255, 0.08);
  --edc-fill: rgba(255, 255, 255, 0.08);
  --edc-wash: rgba(255, 255, 255, 0.04);
  --edc-solid: rgba(255, 255, 255, 0.92);
  --edc-on-solid: #161618;
  --edc-accent: #4fb0fe;
  --edc-ok: #5fc88a;
  --edc-ok-bg: color-mix(in srgb, #7dcf9f 14%, transparent);
  --edc-warn: #e6c24d;
  --edc-warn-bg: color-mix(in srgb, #e6c24d 14%, transparent);
  --edc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --edc-shadow-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6);
  --edc-focus: rgba(77, 141, 255, 0.8);
}
.edc *, .edc *::before, .edc *::after { box-sizing: border-box; }
:where(.edc) button {
  appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.edc button:focus-visible, .edc a:focus-visible { outline: 2px solid var(--edc-focus); outline-offset: 2px; }
.edc .iconify { display: block; flex: none; width: 16px; height: 16px; }
/* Lucide glyphs fill more of their box than the original's: shrink them to its sizes */
.edc .edc__chevron { scale: 0.667; }
.edc .edc__x { scale: 0.833; }
.edc .edc__ok { scale: 0.8; }
.edc .edc__clip { scale: 0.8; }
.edc .edc__pen { scale: 0.75; }
.edc .edc__plus { scale: 0.857; }

/* ---------- The record, heading the card ---------- */
.edc__record { display: grid; padding: 12px 16px; border-bottom: 0.5px solid var(--edc-line); }
.edc__ref { display: flex; align-items: center; gap: 8px; min-width: 0; }
/* The status gives way first, then the reference – the amount never does */
.edc__id { flex: 0 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 15px; font-weight: 500; line-height: 24px; color: var(--edc-strong); }
.edc__status {
  flex: 0 100 auto;
  min-width: 0;
  overflow: hidden;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--edc-warn-bg);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  color: var(--edc-warn);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.edc__amount { flex: none; margin-left: auto; font-size: 15px; font-weight: 500; line-height: 24px; font-variant-numeric: tabular-nums; color: var(--edc-strong); }
.edc__account { overflow-wrap: anywhere; font-size: 12px; line-height: 16px; color: var(--edc-text); }

/* ---------- The email: only this part changes height ---------- */
.edc__outer { position: relative; overflow: clip; }
/* The recipient menu may reach out of the card while it's open – the height doesn't move then */
.edc__outer[data-menu] { overflow: visible; z-index: 2; }
.edc__outer[data-smooth] { transition: height 360ms var(--edc-ease); }

.edc__draft { animation: edc-in 320ms var(--edc-ease) backwards; transition: opacity 220ms ease; }
.edc__draft[data-sending] { opacity: 0.6; pointer-events: none; }

.edc__meta {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px 10px 16px;
  border-bottom: 0.5px solid var(--edc-line);
}
.edc__to { position: relative; display: flex; align-items: center; gap: 8px; min-width: 0; }
.edc__label { flex: none; font-size: 13px; color: var(--edc-muted); }
/* Recipient: the button-switch look – a hairline, the address in gray */
.edc__recipient {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 28px;
  padding: 0 6px 0 10px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--edc-line);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--edc-ink);
  transition: background-color 160ms ease;
}
.edc__recipient:hover, .edc__recipient[aria-expanded="true"] { background: var(--edc-wash); }
/* A long name shortens; the address gives way before it */
.edc__name { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.edc__email { flex: 0 100 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 400; color: var(--edc-muted); }
.edc .edc__chevron { color: var(--edc-icon); transition: transform 220ms var(--edc-ease); }
.edc__recipient[aria-expanded="true"] .edc__chevron { transform: rotate(180deg); }

/* Recipient menu: a white popover */
.edc__menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 26px;
  z-index: 5;
  display: grid;
  gap: 2px;
  width: 260px;
  max-width: calc(100cqw - 40px);
  max-height: 288px;
  overflow-y: auto;
  overscroll-behavior: contain;
  margin: 0;
  padding: 4px;
  list-style: none;
  border-radius: 10px;
  background: var(--edc-card);
  box-shadow: var(--edc-shadow-pop);
  animation: edc-menu 200ms var(--edc-ease) backwards;
  transform-origin: top left;
}
.edc__menu button {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 6px 8px;
  border-radius: 6px;
  text-align: left;
  font-size: 13px;
  line-height: 20px;
  color: var(--edc-ink);
}
.edc__menu button:hover { background: var(--edc-fill); }
.edc__avatar {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 6px;
  background: var(--edc-fill);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.5px;
  color: var(--edc-text);
}
.edc__menu-text { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.edc__menu-text small { overflow: hidden; font-size: 12px; line-height: 16px; white-space: nowrap; text-overflow: ellipsis; color: var(--edc-muted); }
.edc .edc__tick { color: var(--edc-accent); }

/* Attachment */
.edc__file { display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-size: 13px; white-space: nowrap; color: var(--edc-text); }
.edc__file-icon { color: var(--edc-icon); }
.edc__file-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.edc__file button {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  margin-left: -2px;
  border-radius: 6px;
  color: var(--edc-icon);
  transition: background-color 160ms ease, color 160ms ease;
}
.edc .edc__file button .iconify { width: 14px; height: 14px; }
.edc__file button:hover { background: var(--edc-wash); color: var(--edc-ink); }
.edc__attach {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 28px;
  padding: 0 8px 0 6px;
  border-radius: 6px;
  font-size: 13px;
  white-space: nowrap;
  color: var(--edc-text);
  transition: background-color 160ms ease, color 160ms ease;
  animation: edc-fade 220ms ease backwards;
}
.edc__attach .iconify { color: var(--edc-icon); }
.edc__attach:hover { background: var(--edc-wash); color: var(--edc-ink); }

/* Body */
.edc__body { padding: 14px 16px 2px; }
.edc__text {
  margin: -4px -6px;
  padding: 4px 6px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  color: var(--edc-ink);
  white-space: pre-line;
  overflow-wrap: anywhere;
  cursor: text;
  transition: background-color 160ms ease;
  animation: edc-fade 280ms ease backwards;
}
.edc__text:hover { background: var(--edc-wash); }
.edc__text a {
  color: var(--edc-strong);
  font-weight: 500;
  text-decoration: underline;
  text-decoration-color: var(--edc-faint);
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
  transition: text-decoration-color 160ms ease;
}
.edc__text a:hover { text-decoration-color: currentColor; }
.edc__edit {
  display: block;
  width: calc(100% + 12px);
  margin: -4px -6px;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: var(--edc-wash);
  box-shadow: inset 0 0 0 0.5px var(--edc-line);
  outline: none;
  resize: none;
  overflow: hidden;
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  color: var(--edc-strong);
  caret-color: var(--edc-accent);
}
.edc .edc__edit:focus-visible { outline: none; }

/* Tones and the pencil */
.edc__tune { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 12px 14px 16px; }
.edc__tones { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-width: 0; }
.edc__tones button {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 4px 10px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--edc-line);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  color: var(--edc-text);
  transition: background-color 160ms ease, color 160ms ease;
}
.edc__tones button:hover { background: var(--edc-wash); color: var(--edc-ink); }
.edc__tones button[aria-pressed="true"] { background: var(--edc-fill); color: var(--edc-ink); }
/* Edit: a ghost icon button */
.edc__tones .edc__edit-btn { justify-content: center; width: 28px; margin-left: 4px; padding: 0; box-shadow: none; color: var(--edc-icon); }
.edc__tones .edc__edit-btn:hover { color: var(--edc-ink); }
.edc__tones .edc__edit-btn[aria-pressed="true"] { background: var(--edc-fill); color: var(--edc-ink); }
.edc__hint { flex: none; font-size: 12px; line-height: 16px; white-space: nowrap; color: var(--edc-faint); }

/* ---------- Receipt after send / discard ---------- */
.edc__receipt { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 16px; font-size: 13px; color: var(--edc-text); animation: edc-in 320ms var(--edc-ease) backwards; }
.edc__receipt b { font-weight: 500; color: var(--edc-strong); }
.edc__receipt-icon { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 6px; background: var(--edc-fill); color: var(--edc-icon); }
.edc__receipt-icon[data-tone="ok"] { background: var(--edc-ok-bg); color: var(--edc-ok); }
.edc .edc__receipt-icon .iconify { width: 14px; height: 14px; }
.edc__receipt-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.edc__undo { flex: none; height: 28px; padding: 0 10px; border-radius: 6px; font-size: 13px; font-weight: 500; color: var(--edc-ink); transition: background-color 160ms ease; }
.edc__undo:hover { background: var(--edc-wash); }

/* ---------- The last row ---------- */
/* Discard and Send drop to their own row when the row runs out of room */
.edc__foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 48px; padding: 10px 10px 10px 16px; border-top: 0.5px solid var(--edc-line); }
.edc__agent { min-width: 0; overflow: hidden; font-size: 13px; white-space: nowrap; text-overflow: ellipsis; color: var(--edc-ink); }
.edc__badge { flex: none; padding: 2px 6px; border-radius: 5px; font-size: 12px; font-weight: 500; line-height: 16px; white-space: nowrap; animation: edc-fade 260ms ease backwards; }
.edc__badge[data-tone="ok"] { background: var(--edc-ok-bg); color: var(--edc-ok); }
.edc__badge[data-tone="muted"] { background: var(--edc-fill); color: var(--edc-text); }
.edc__buttons { display: flex; flex: none; gap: 8px; margin-left: auto; }
.edc__secondary, .edc__primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
  transition: background-color 160ms ease, box-shadow 160ms ease, transform 160ms var(--edc-ease);
}
/* Discard: the card's color with its hairline shadow */
.edc__secondary { background: var(--edc-card); box-shadow: var(--edc-shadow); color: var(--edc-strong); }
.edc__secondary:hover:not(:disabled) { background: linear-gradient(var(--edc-wash), var(--edc-wash)), var(--edc-card); }
/* Send: the dark chip */
.edc__primary { background: var(--edc-solid); color: var(--edc-on-solid); }
.edc__primary:hover:not(:disabled) { background: var(--edc-strong); }
.edc__secondary:disabled, .edc__primary:disabled { cursor: default; }
.edc__secondary:not(:disabled):active, .edc__primary:not(:disabled):active { transform: scale(0.97); }
.edc__spinner {
  width: 12px;
  height: 12px;
  border: 1.5px solid color-mix(in srgb, var(--edc-on-solid) 30%, transparent);
  border-top-color: var(--edc-on-solid);
  border-radius: 50%;
  animation: edc-spin 700ms linear infinite;
}

@keyframes edc-in { from { opacity: 0; transform: translateY(4px); } }
@keyframes edc-fade { from { opacity: 0; } }
@keyframes edc-menu { from { opacity: 0; transform: scale(0.97) translateY(-4px); } }
@keyframes edc-spin { to { transform: rotate(360deg); } }

/* Narrow containers (phones): the address, hint and author step back */
@container (max-width: 440px) {
  .edc__email, .edc__hint { display: none; }
}
@container (max-width: 380px) {
  .edc__record { padding: 12px 14px; }
  .edc__meta { flex-wrap: wrap; row-gap: 6px; }
  .edc__meta, .edc__tune, .edc__receipt, .edc__foot { padding-left: 14px; }
  .edc__body { padding-left: 14px; padding-right: 14px; }
  .edc[data-phase="draft"] .edc__agent, .edc[data-phase="sending"] .edc__agent { display: none; }
  .edc__tones { gap: 2px; }
  .edc__tones button { padding: 4px 8px; }
  .edc__tones .edc__edit-btn { margin-left: 2px; }
}
/* Touch screens: taller hit targets */
@media (pointer: coarse) {
  .edc__recipient, .edc__tones button, .edc__secondary, .edc__primary, .edc__undo, .edc__attach { height: 34px; }
  .edc__tones .edc__edit-btn { width: 34px; }
  .edc__file button { width: 30px; height: 30px; }
  .edc__menu button { padding: 9px 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .edc__outer[data-smooth] { transition: none; }
  .edc__draft, .edc__receipt, .edc__text, .edc__badge, .edc__menu, .edc__attach { animation: none; }
}
.dark .edc__primary:hover:not(:disabled) { background: #fff; }
</style>
