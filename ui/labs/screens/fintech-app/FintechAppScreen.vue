<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import FintechActivity from './FintechActivity.vue'
import FintechAmount from './FintechAmount.vue'
import FintechConfirm from './FintechConfirm.vue'
import FintechHome from './FintechHome.vue'
import FintechLockScreen from './FintechLockScreen.vue'
import FintechPhone from './FintechPhone.vue'
import FintechSavings from './FintechSavings.vue'
import { BALANCE, ENTRIES, euro, euroShort, GOAL, PEOPLE, REQUEST, type Alert, type Draft, type Entry, type PaymentRequest, type Person } from './data'

type Tab = 'home' | 'activity' | 'savings'
const TABS: { id: Tab, label: string, icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'i-lucide-house' },
  { id: 'activity', label: 'Activity', icon: 'i-lucide-receipt-text' },
  { id: 'savings', label: 'Savings', icon: 'i-lucide-piggy-bank' },
]

const asked = (): Alert => ({ id: 0, title: 'Request sent', body: `You asked Mila for ${euro(REQUEST.amount)}`, when: '12 min ago' })

const tab = ref<Tab>('home')
const balance = ref(BALANCE)
/** Follows `balance`, but only rolls once Home is in view again */
const shownBalance = ref(BALANCE)
const request = ref<PaymentRequest | undefined>(REQUEST)
const entries = ref<Entry[]>([...ENTRIES])
const added = ref(0)
const reached = ref(false)
const saved = computed(() => GOAL.parts.reduce((sum, p) => sum + p.amount, added.value))

/** The page over the tabs */
const step = ref<'amount' | 'confirm'>()
const kind = ref<'send' | 'request'>('send')
const draft = ref<Draft>()
/** The draft answers the open request, so there is no amount page to go back to */
const answering = ref(false)
const paid = ref(false)

/** Whose phone lies next to yours: whoever got your last payment */
const friend = ref<Person>(PEOPLE.noor)
const alerts = ref<Alert[]>([asked()])

const toast = ref<{ text: string, undo?: () => void }>()
let toastTimer: ReturnType<typeof setTimeout> | undefined
let count = 0
/** Remounts the app for a clean start */
const run = ref(0)

const root = useTemplateRef<HTMLElement>('root')
const base = useTemplateRef<HTMLElement>('base')
const fit = ref(1)
let observer: ResizeObserver | undefined
let opener: HTMLElement | null = null

const ink = computed(() => (step.value ? paid.value : tab.value === 'home') ? '#fff' : 'var(--ui-text-highlighted)')
const indicator = computed(() => step.value && paid.value ? '#fff' : 'var(--ui-text-highlighted)')

function say(text: string, undo?: () => void) {
  clearTimeout(toastTimer)
  toast.value = { text, undo }
  toastTimer = setTimeout(() => (toast.value = undefined), undo ? 6000 : 3500)
}

function notify(title: string, body: string) {
  alerts.value = [{ id: ++count, title, body, when: 'now' }, ...alerts.value.slice(0, 2)]
}

function open(next: 'amount' | 'confirm') {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  toast.value = undefined
  paid.value = false
  step.value = next
}

function start(next: 'send' | 'request') {
  kind.value = next
  draft.value = undefined
  answering.value = false
  open('amount')
}

function answer() {
  if (!request.value) return
  draft.value = { kind: 'send', ...request.value }
  answering.value = true
  open('confirm')
}

function close() {
  step.value = undefined
  shownBalance.value = balance.value
  nextTick(() => {
    // The button that opened the page can be gone, like the paid request
    if (opener?.isConnected && !opener.closest('.fta-fold-leave-active')) opener.focus({ preventScroll: true })
    else base.value?.focus({ preventScroll: true })
  })
}

function back() {
  if (answering.value) close()
  else step.value = 'amount'
}

function next(value: Draft) {
  draft.value = value
  if (value.kind === 'send') {
    step.value = 'confirm'
    return
  }
  const { person, amount, note } = value
  entries.value = [{ id: `n${++count}`, day: 'Today', title: person.name, detail: note || 'Request', amount, person, waiting: true }, ...entries.value]
  close()
  say(`Asked ${person.name} for ${euro(amount)}`)
}

function onPaid() {
  if (!draft.value) return
  const { person, amount, note } = draft.value
  paid.value = true
  balance.value = Math.round((balance.value - amount) * 100) / 100
  entries.value = [{ id: `n${++count}`, day: 'Today', title: person.name, detail: note || 'Payment', amount: -amount, person }, ...entries.value]
  if (answering.value) request.value = undefined
  if (friend.value.id !== person.id) {
    friend.value = person
    alerts.value = []
  }
  notify(`Mila sent you ${euro(amount)}`, note || 'It’s in your account')
}

function decline() {
  const declined = request.value
  if (!declined) return
  request.value = undefined
  say(`Declined ${declined.person.name}’s request`, () => {
    request.value = declined
    toast.value = undefined
  })
  base.value?.focus({ preventScroll: true })
}

function addToGoal(amount: number) {
  balance.value = shownBalance.value = Math.round((balance.value - amount) * 100) / 100
  added.value += amount
  entries.value = [{ id: `n${++count}`, day: 'Today', title: GOAL.name, detail: 'Savings', amount: -amount, icon: 'i-lucide-piggy-bank' }, ...entries.value]
}

function onReached() {
  reached.value = true
  if (friend.value.id === 'noor' || friend.value.id === 'jonas') notify(`${GOAL.name} is paid for`, `Mila added the last bit. ${euroShort(GOAL.target)} saved.`)
}

function reset() {
  clearTimeout(toastTimer)
  toast.value = undefined
  step.value = undefined
  tab.value = 'home'
  balance.value = shownBalance.value = BALANCE
  request.value = REQUEST
  entries.value = [...ENTRIES]
  added.value = 0
  reached.value = false
  friend.value = PEOPLE.noor
  alerts.value = [asked()]
  run.value++
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !step.value) return
  // Keeps the stage in full screen
  e.preventDefault()
  if (step.value === 'confirm' && !paid.value) back()
  else close()
}

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    const { width, height } = entry.contentRect
    fit.value = Math.min(1.15, (height - 40) / 854, (width - 24) / 419)
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearTimeout(toastTimer)
})
</script>

<template>
  <div ref="root" class="fta @container h-full overflow-hidden" @keydown="onKey">
    <svg class="absolute size-0" aria-hidden="true">
      <!-- A damson on its stalk -->
      <symbol id="fta-mark" viewBox="0 0 24 24">
        <ellipse cx="11" cy="14" rx="6.200" ry="7.800" transform="rotate(38 11 14)" fill="#fff" />
        <path d="M14.800 8.600C10 9 6.600 12.400 6.300 18.400" fill="none" stroke="#86235a" stroke-width="1.600" stroke-linecap="round" />
        <path d="M15.600 7.600 19.800 3.200" stroke="#ffc75a" stroke-width="2" stroke-linecap="round" />
      </symbol>
    </svg>

    <div class="grid h-full place-items-center @min-[1100px]:grid-cols-[1fr_auto_1fr]">
      <aside class="hidden w-68 @min-[1100px]:block">
        <div class="flex items-center gap-2.5">
          <span class="grid size-9 place-items-center rounded-[10px] bg-[#86235a]"><svg viewBox="0 0 24 24" class="size-5.5" aria-hidden="true"><use href="#fta-mark" /></svg></span>
          <span class="text-xl font-semibold tracking-[-0.02em] text-highlighted">Damson</span>
        </div>
        <ul class="mt-7 space-y-5 text-[15px]/6 text-toned">
          <li>
            <p class="font-semibold text-highlighted">Pay Noor’s request</p>
            <p>Slide to pay. Fireworks go up when the money arrives.</p>
          </li>
          <li>
            <p class="font-semibold text-highlighted">Finish the savings goal</p>
            <p>Add the last €40 under Savings. A star lands on the cabin and its dust settles.</p>
          </li>
        </ul>
        <button type="button" class="fta-link mt-6 inline-flex items-center gap-2" @click="reset">
          <UIcon name="i-lucide-rotate-ccw" class="size-4" />Start over
        </button>
      </aside>

      <FintechPhone :scale="fit" :ink="ink" :indicator="indicator">
        <div :key="run" class="relative size-full bg-default text-default">
          <div ref="base" tabindex="-1" class="flex size-full flex-col outline-none" :inert="!!step">
            <div class="relative min-h-0 flex-1">
              <FintechHome
                v-show="tab === 'home'"
                :balance="shownBalance"
                :request="request"
                :entries="entries"
                :goal="GOAL"
                :saved="saved"
                :reached="reached"
                @send="start('send')"
                @request="start('request')"
                @pay="answer"
                @decline="decline"
                @savings="tab = 'savings'"
                @activity="tab = 'activity'"
              />
              <FintechActivity v-if="tab === 'activity'" :entries="entries" />
              <FintechSavings v-if="tab === 'savings'" :goal="GOAL" :saved="saved" :added="added" :balance="balance" :reached="reached" @add="addToGoal" @reached="onReached" />

              <Transition name="fta-toast">
                <div v-if="toast" class="fta-toast absolute inset-x-4 bottom-3 z-30 flex h-13 items-center justify-between gap-3 rounded-2xl pr-2 pl-4 text-[15px] font-medium">
                  <span role="status">{{ toast.text }}</span>
                  <button v-if="toast.undo" type="button" class="h-9 cursor-pointer rounded-xl px-3 font-semibold text-[#ffc75a]" @click="toast.undo()">Undo</button>
                </div>
              </Transition>
            </div>

            <nav aria-label="Damson" class="grid shrink-0 grid-cols-3 border-t border-default pt-1.5 pb-7">
              <button v-for="t in TABS" :key="t.id" type="button" class="fta-tab" :aria-current="tab === t.id ? 'page' : undefined" @click="tab = t.id">
                <UIcon :name="t.icon" class="size-6" />{{ t.label }}
              </button>
            </nav>
          </div>

          <Transition name="fta-page">
            <FintechAmount v-if="step === 'amount'" :key="kind" class="z-40" :kind="kind" :balance="balance" :draft="draft" @close="close" @next="next" />
            <FintechConfirm v-else-if="step === 'confirm' && draft" class="z-40" :draft="draft" @back="back" @paid="onPaid" @done="close" />
          </Transition>
        </div>
      </FintechPhone>

      <figure class="hidden flex-col items-center @min-[1100px]:flex">
        <FintechPhone :scale="fit * 0.74" ink="#fff" indicator="#fff">
          <FintechLockScreen :alerts="alerts" />
        </FintechPhone>
        <figcaption class="mt-5 text-[15px] text-toned">{{ friend.name }}’s phone</figcaption>
      </figure>
    </div>
  </div>
</template>

<style>
.fta {
  --ui-primary: #86235a;
  --ui-bg: #fff;
  --ui-bg-muted: #faf6f8;
  --ui-bg-elevated: #f5eef2;
  --ui-bg-accented: #e9dde4;
  --ui-border: #ece2e8;
  --ui-text-dimmed: #b9a5b0;
  --ui-text-muted: #75616c;
  --ui-text-toned: #55424d;
  --ui-text-highlighted: #1f0c18;
  --fta-bg: #fff;
  --fta-tint: #f9e6f0;
  --fta-tint-ink: #6d1a48;
  --fta-gold: #e0a02a;
  --fta-in: #14703f;
  background: #efe5ea;
}

.dark .fta {
  --ui-primary: #b03c79;
  --ui-bg: #150d13;
  --ui-bg-muted: #1c1319;
  --ui-bg-elevated: #251a22;
  --ui-bg-accented: #3a2a35;
  --ui-border: #2c2029;
  --ui-text-dimmed: #6f5c68;
  --ui-text-muted: #ab95a2;
  --ui-text-toned: #d3c1cb;
  --ui-text-highlighted: #fff;
  --fta-bg: #150d13;
  --fta-tint: #46182f;
  --fta-tint-ink: #ffd9ea;
  --fta-gold: #ffc75a;
  --fta-in: #6fd49c;
  background: #2a1d26;
}

.fta-in { color: var(--fta-in); }
.fta-scroll { scrollbar-width: none; }

.fta :is(button, a):focus-visible { outline-width: 2px; outline-style: solid; }
.fta :is(.fta-icon, .fta-sub, .fta-main, .fta-link, .fta-tab, .fta-key, .fta-goal):focus-visible { outline-color: var(--ui-primary); }
.fta .fta-top .fta-icon:focus-visible { outline-color: #fff; }

.fta-icon { display: grid; width: 40px; height: 40px; flex: none; place-items: center; border-radius: 50%; cursor: pointer; }
.fta-link { color: var(--ui-primary); font-size: 15px; font-weight: 600; cursor: pointer; }
.dark .fta-link { color: #f3a3c8; }

.fta-main {
  border-radius: 18px;
  background: var(--ui-primary);
  color: #fff;
  font-size: 17px;
  font-weight: 600;
  outline-offset: 3px;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}
.fta-main:disabled { background: var(--ui-bg-elevated); color: var(--ui-text-muted); cursor: not-allowed; }

.fta-tab {
  display: flex;
  height: 48px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border-radius: 14px;
  color: var(--ui-text-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.fta-tab[aria-current] { color: var(--ui-primary); font-weight: 600; }
.dark .fta-tab[aria-current] { color: #f3a3c8; }

.fta-toast { background: #2b0f22; color: #fff; }
.fta-toast-enter-active, .fta-toast-leave-active { transition: translate 0.3s cubic-bezier(0.3, 0, 0.1, 1), opacity 0.2s; }
.fta-toast-enter-from, .fta-toast-leave-to { opacity: 0; translate: 0 12px; }

.fta-page-enter-active, .fta-page-leave-active { transition: translate 0.45s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.2s; }
.fta-page-enter-from, .fta-page-leave-to { translate: 0 100%; }

@media (prefers-reduced-motion: reduce) {
  .fta-page-enter-from, .fta-page-leave-to { opacity: 0; translate: none; }
  .fta-toast-enter-from, .fta-toast-leave-to { translate: none; }
}
</style>
