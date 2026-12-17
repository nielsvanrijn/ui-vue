<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, useId, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import Button from '../../buttons/button/Button.vue'
import Switch from '../../inputs/switch/Switch.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import { isEmail, slugify, STEPS, TEAM_SIZES, TEMPLATES, TOOLS, type OnboardingStep, type OnboardingValues } from './onboarding'

const props = withDefaults(defineProps<{
  /** Step shown first; the steps before it count as done */
  defaultStep?: OnboardingStep
  /** Addresses already in the invite field, e.g. from the sign-up form */
  defaultInvites?: string[]
  /** Workspace name in the sidebar, the greeting and the first field */
  workspace?: string
  /** Account at the bottom of the sidebar; the first name is used in the greeting */
  user?: { name: string, avatar?: string, email?: string }
}>(), {
  defaultStep: 2,
  defaultInvites: () => ['jamie@acme.com'],
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})
const emit = defineEmits<{ complete: [values: OnboardingValues], navigate: [label: string] }>()

const id = useId()
const start = Math.min(4, Math.max(1, props.defaultStep)) as OnboardingStep
const step = ref<OnboardingStep | 'done'>(start)
const dir = ref<'next' | 'prev'>('next')
const done = reactive(new Set<OnboardingStep>(([1, 2, 3, 4] as const).filter(s => s < start)))
const active = ref('Home')

const values = reactive<OnboardingValues>({
  workspace: props.workspace,
  slug: slugify(props.workspace),
  teamSize: '2–10',
  tools: ['slack'],
  invites: [...props.defaultInvites],
  role: 'Member',
  template: TEMPLATES[0]!.id,
})
const slugTouched = ref(false)
const inviteDraft = ref('')
const inviteError = ref('')
const copied = ref(false)
const heading = useTemplateRef<HTMLElement>('heading')
let copyTimer: ReturnType<typeof setTimeout> | undefined

const firstName = computed(() => props.user.name.split(' ')[0])
const count = computed(() => done.size)
const template = computed(() => TEMPLATES.find(t => t.id === values.template))

function subFor(s: OnboardingStep) {
  if (!done.has(s)) return step.value === s ? 'In progress' : STEPS[s - 1]!.time
  if (s === 1) return `${values.workspace} · ${values.teamSize === 'Just me' ? 'Just me' : `${values.teamSize} people`}`
  if (s === 2) return `${values.tools.length} connected`
  if (s === 3) return values.invites.length ? `${values.invites.length} invited` : 'Link only'
  return template.value?.name ?? 'Skipped'
}

function go(to: OnboardingStep | 'done') {
  const from = step.value === 'done' ? 5 : step.value
  dir.value = (to === 'done' ? 5 : to) < from ? 'prev' : 'next'
  step.value = to
  focusHeading = true
}

// The new step mounts after the old one has left, so focus its heading once it has entered
let focusHeading = false
function onEntered() {
  if (focusHeading) heading.value?.focus({ preventScroll: true })
  focusHeading = false
}

function next(markDone: boolean) {
  if (step.value === 'done') return
  if (markDone) done.add(step.value)
  if (step.value === 4) {
    if (!markDone) values.template = undefined
    emit('complete', { ...values, tools: [...values.tools], invites: [...values.invites] })
    go('done')
  }
  else {
    go((step.value + 1) as OnboardingStep)
  }
}

function restart() {
  done.clear()
  Object.assign(values, { workspace: props.workspace, slug: slugify(props.workspace), teamSize: '2–10', tools: ['slack'], invites: [...props.defaultInvites], role: 'Member', template: TEMPLATES[0]!.id })
  slugTouched.value = false
  go(1)
}

function setName(name: string) {
  values.workspace = name
  if (!slugTouched.value) values.slug = slugify(name)
}

function toggleTool(tool: string, on: boolean) {
  values.tools = on ? [...new Set([...values.tools, tool])] : values.tools.filter(t => t !== tool)
}

function addInvites(text: string) {
  const parts = text.split(/[,\s]+/).map(p => p.trim()).filter(Boolean)
  const bad = parts.find(p => !isEmail(p))
  for (const p of parts) if (isEmail(p) && !values.invites.includes(p.toLowerCase())) values.invites.push(p.toLowerCase())
  inviteDraft.value = bad ?? ''
  inviteError.value = bad ? `${bad} isn't an email address` : ''
}

function onInviteInput(e: Event) {
  const text = (e.target as HTMLInputElement).value
  inviteError.value = ''
  if (/[,\s]/.test(text)) addInvites(text)
  else inviteDraft.value = text
}

function onInviteKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && inviteDraft.value.trim()) {
    e.preventDefault()
    addInvites(inviteDraft.value)
  }
  else if (e.key === 'Backspace' && !inviteDraft.value && values.invites.length) {
    e.preventDefault()
    inviteDraft.value = values.invites.pop()!
  }
}

function sendInvites() {
  if (inviteDraft.value.trim()) addInvites(inviteDraft.value)
  if (!inviteError.value) next(true)
}

async function copyLink() {
  try {
    await navigator.clipboard?.writeText(`https://app.workspace.ai/${values.slug}/join`)
  }
  catch {}
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = false), 1600)
}

function moveTemplate(e: KeyboardEvent) {
  const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!delta) return
  e.preventDefault()
  const at = TEMPLATES.findIndex(t => t.id === values.template)
  const to = (Math.max(0, at) + delta + TEMPLATES.length) % TEMPLATES.length
  values.template = TEMPLATES[to]!.id
  ;(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="radio"]')[to]?.focus()
}

function navigate(label: string) {
  active.value = label
  emit('navigate', label)
}

onBeforeUnmount(() => clearTimeout(copyTimer))
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="[
      { label: 'Home', icon: 'i-hugeicons-home-01' },
      { label: 'Chat', icon: 'i-hugeicons-bubble-chat' },
      { label: 'Analytics', icon: 'i-hugeicons-analytics-01' },
      { label: 'Integrations', icon: 'i-hugeicons-dashboard-square-02' },
    ]"
    :projects="['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']"
    @navigate="navigate"
  >
    <div class="onb-scroll">
      <header class="sticky top-0 z-10 flex h-12 items-center bg-(--as-main) pr-3 pl-5">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-(--as-muted)">
          <button type="button" class="hover:text-(--as-ink)" @click="navigate('Home')">Home</button>
          <span class="text-(--as-faint)" aria-hidden="true">/</span>
          <span class="font-medium text-(--as-ink)" aria-current="page">Getting started</span>
        </nav>
      </header>

      <div class="onb">
        <aside class="onb-aside" aria-label="Setup checklist">
          <div>
            <span class="onb-kicker">{{ step === 'done' ? 'All set' : 'Getting started' }}</span>
            <h1 class="mt-1.5 text-xl/[26px] font-medium tracking-[-0.02em] text-(--as-ink)">Welcome to {{ values.workspace || workspace }}, {{ firstName }}</h1>
            <p class="mt-1 leading-[19px] text-(--as-muted)">{{ step === 'done' ? 'Your workspace is ready.' : 'A few quick steps – about two minutes.' }}</p>
          </div>
          <div class="flex flex-col gap-2.5">
            <div class="flex flex-col gap-1.5 px-2">
              <span class="h-[3px] overflow-hidden rounded-full bg-(--as-chip)" aria-hidden="true">
                <i class="block h-full rounded-full bg-(--as-ink) transition-[width] duration-500 ease-(--as-ease)" :style="{ width: `${(count / 4) * 100}%` }" />
              </span>
              <span class="text-xs text-(--as-muted)"><span class="text-(--as-ink)">{{ count }}</span> of 4 done</span>
            </div>
            <ol class="grid gap-px">
              <li v-for="(s, i) in STEPS" :key="s.title">
                <button
                  type="button"
                  class="onb-item"
                  :data-state="done.has((i + 1) as OnboardingStep) ? 'done' : step === i + 1 ? 'current' : 'todo'"
                  :aria-current="step === i + 1 ? 'step' : undefined"
                  @click="go((i + 1) as OnboardingStep)"
                >
                  <span class="onb-mark" aria-hidden="true">
                    <UIcon v-if="done.has((i + 1) as OnboardingStep)" name="i-hugeicons-tick-02" class="size-[11px]" />
                  </span>
                  <span class="grid min-w-0 gap-px text-left">
                    <span class="onb-label">{{ s.title }}</span>
                    <span class="onb-sub truncate">{{ subFor((i + 1) as OnboardingStep) }}</span>
                  </span>
                </button>
              </li>
            </ol>
          </div>
          <button type="button" class="flex items-center gap-2.5 rounded-xl p-2 text-left hover:bg-(--as-hover)">
            <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-(--as-chip) text-(--as-text)">
              <UIcon name="i-hugeicons-customer-support" class="size-[15px]" />
            </span>
            <span class="grid gap-px">
              <b class="font-medium text-(--as-ink)">Need a hand?</b>
              <span class="text-xs text-(--as-muted)">Book a free 15-minute setup call</span>
            </span>
          </button>
        </aside>

        <div class="onb-card">
          <Transition :name="`onb-${dir}`" mode="out-in" @after-enter="onEntered">
            <!-- 1 · Workspace -->
            <form v-if="step === 1" key="1" novalidate @submit.prevent="values.workspace.trim() && next(true)">
              <div class="onb-head">
                <span class="onb-kicker">Step 1 of 4</span>
                <h2 ref="heading" tabindex="-1" class="onb-title">Set up your workspace</h2>
                <p class="onb-text">Give it a name and an address your team will recognize.</p>
              </div>
              <div class="grid gap-5">
                <div class="grid gap-2">
                  <label :for="`${id}-name`" class="onb-field-label">Workspace name</label>
                  <input :id="`${id}-name`" :value="values.workspace" class="onb-input" placeholder="e.g. Acme" autocomplete="organization" @input="setName(($event.target as HTMLInputElement).value)">
                </div>
                <div class="grid gap-2">
                  <label :for="`${id}-slug`" class="onb-field-label">Workspace URL</label>
                  <span class="onb-input flex items-center">
                    <span class="text-(--as-muted)">app.workspace.ai/</span>
                    <input
                      :id="`${id}-slug`"
                      v-model="values.slug"
                      class="h-full min-w-0 flex-1 bg-transparent outline-none"
                      placeholder="acme"
                      spellcheck="false"
                      :aria-describedby="`${id}-slug-hint`"
                      @input="slugTouched = true; values.slug = slugify(values.slug)"
                    >
                  </span>
                  <span :id="`${id}-slug-hint`" class="text-xs text-(--as-muted)">Your team signs in at <b class="font-medium text-(--as-text)">app.workspace.ai/{{ values.slug || '…' }}</b></span>
                </div>
                <div class="grid gap-2">
                  <span :id="`${id}-size`" class="onb-field-label">How many people will use it?</span>
                  <SegmentedControl v-model="values.teamSize" :options="TEAM_SIZES.map(s => ({ value: s, label: s }))" full-width :aria-labelledby="`${id}-size`" />
                </div>
              </div>
              <div class="onb-foot">
                <button type="button" class="onb-skip" @click="next(false)">Skip for now</button>
                <Button type="submit" size="sm" icon-right="i-hugeicons-arrow-right-01" :disabled="!values.workspace.trim()">Continue</Button>
              </div>
            </form>

            <!-- 2 · Tools -->
            <form v-else-if="step === 2" key="2" novalidate @submit.prevent="next(true)">
              <div class="onb-head">
                <span class="onb-kicker">Step 2 of 4</span>
                <h2 ref="heading" tabindex="-1" class="onb-title">Connect your tools</h2>
                <p class="onb-text">Your agents can read from and act in the apps you connect. Change this anytime.</p>
              </div>
              <ul class="as-card grid rounded-xl py-1">
                <li v-for="(tool, i) in TOOLS" :key="tool.id" class="flex h-14 items-center gap-3 px-3.5" :class="i ? 'shadow-[inset_0_1px_0_var(--as-line-soft)]' : ''">
                  <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-white shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12),0_1px_1.5px_rgba(0,0,0,0.08)]">
                    <UIcon :name="tool.logo" class="size-4" :class="tool.tint" />
                  </span>
                  <span class="grid min-w-0 flex-1 gap-0.5">
                    <span class="flex items-center gap-2 leading-[18px] font-medium text-(--as-ink)">
                      {{ tool.name }}
                      <span v-if="values.tools.includes(tool.id)" class="rounded-md bg-success/10 px-[7px] py-px text-[11.5px]/4 font-normal text-success">Connected</span>
                    </span>
                    <span class="truncate text-[12.5px]/[18px] text-(--as-muted)">{{ tool.text }}</span>
                  </span>
                  <Switch :model-value="values.tools.includes(tool.id)" :aria-label="`Connect ${tool.name}`" @update:model-value="toggleTool(tool.id, $event)" />
                </li>
              </ul>
              <div class="onb-foot">
                <button type="button" class="onb-skip" @click="next(false)">Skip for now</button>
                <span class="flex gap-2">
                  <Button variant="secondary" size="sm" icon="i-hugeicons-arrow-left-01" @click="go(1)">Back</Button>
                  <Button type="submit" size="sm" icon-right="i-hugeicons-arrow-right-01">Continue</Button>
                </span>
              </div>
            </form>

            <!-- 3 · Team -->
            <form v-else-if="step === 3" key="3" novalidate @submit.prevent="sendInvites">
              <div class="onb-head">
                <span class="onb-kicker">Step 3 of 4</span>
                <h2 ref="heading" tabindex="-1" class="onb-title">Invite your team</h2>
                <p class="onb-text">Work together on chats, folders and agents. They'll get an email invite.</p>
              </div>
              <div class="grid gap-2">
                <label :for="`${id}-invite`" class="onb-field-label">Email addresses</label>
                <div class="flex gap-2">
                  <div class="onb-input flex min-w-0 flex-1 flex-wrap items-center gap-1.5 !px-1.5 py-1" :data-invalid="inviteError ? '' : undefined">
                    <span v-for="mail in values.invites" :key="mail" class="flex h-6 items-center gap-1.5 rounded-md bg-(--as-chip) pr-1 pl-1">
                      <span class="grid size-4 place-items-center rounded-full bg-(--as-chip-hover) text-[10px] text-(--as-text)" aria-hidden="true">{{ mail.charAt(0).toUpperCase() }}</span>
                      <span class="text-(--as-ink)">{{ mail }}</span>
                      <button type="button" class="grid size-4 place-items-center rounded text-(--as-muted) hover:text-(--as-ink)" :aria-label="`Remove ${mail}`" @click="values.invites = values.invites.filter(m => m !== mail)">
                        <UIcon name="i-hugeicons-cancel-01" class="size-3" />
                      </button>
                    </span>
                    <input
                      :id="`${id}-invite`"
                      :value="inviteDraft"
                      class="h-6 min-w-[120px] flex-1 bg-transparent px-1.5 outline-none placeholder:text-(--as-muted)"
                      :placeholder="values.invites.length ? 'Add more…' : 'name@company.com'"
                      aria-label="Email addresses"
                      :aria-invalid="inviteError ? 'true' : undefined"
                      :aria-describedby="`${id}-invite-hint`"
                      @input="onInviteInput"
                      @keydown="onInviteKey"
                    >
                  </div>
                  <span class="onb-input relative flex w-[104px] shrink-0 items-center !p-0">
                    <select v-model="values.role" class="h-full w-full appearance-none bg-transparent pr-7 pl-2.5 outline-none" aria-label="Role">
                      <option>Member</option>
                      <option>Admin</option>
                      <option>Guest</option>
                    </select>
                    <UIcon name="i-hugeicons-arrow-down-01" class="pointer-events-none absolute right-2.5 size-3.5 text-(--as-muted)" />
                  </span>
                </div>
                <span :id="`${id}-invite-hint`" class="text-xs" :class="inviteError ? 'text-error' : 'text-(--as-muted)'" aria-live="polite">
                  {{ inviteError || 'Separate several addresses with a comma or space.' }}
                </span>
              </div>
              <div class="as-card mt-5 flex items-center gap-3 rounded-xl px-3.5 py-3">
                <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-(--as-chip) text-(--as-text)">
                  <UIcon name="i-hugeicons-link-04" class="size-[15px]" />
                </span>
                <span class="grid min-w-0 flex-1">
                  <span class="font-medium text-(--as-ink)">Or share an invite link</span>
                  <span class="truncate text-xs text-(--as-muted)">app.workspace.ai/{{ values.slug }}/join</span>
                </span>
                <Button variant="secondary" size="sm" :icon="copied ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" @click="copyLink">
                  {{ copied ? 'Copied' : 'Copy link' }}
                </Button>
              </div>
              <div class="onb-foot">
                <button type="button" class="onb-skip" @click="next(false)">Skip for now</button>
                <span class="flex gap-2">
                  <Button variant="secondary" size="sm" icon="i-hugeicons-arrow-left-01" @click="go(2)">Back</Button>
                  <Button type="submit" size="sm" icon-right="i-hugeicons-arrow-right-01">Send invites</Button>
                </span>
              </div>
            </form>

            <!-- 4 · Agent -->
            <form v-else-if="step === 4" key="4" novalidate @submit.prevent="next(true)">
              <div class="onb-head">
                <span class="onb-kicker">Step 4 of 4</span>
                <h2 ref="heading" tabindex="-1" class="onb-title">Create your first agent</h2>
                <p class="onb-text">Start from a template – you can change its instructions and tools later.</p>
              </div>
              <div class="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Agent template" @keydown="moveTemplate">
                <button
                  v-for="t in TEMPLATES"
                  :key="t.id"
                  type="button"
                  role="radio"
                  class="onb-template"
                  :aria-checked="values.template === t.id"
                  :tabindex="values.template === t.id || (!values.template && t === TEMPLATES[0]) ? 0 : -1"
                  @click="values.template = t.id"
                >
                  <span class="flex items-start justify-between">
                    <span class="grid size-7 place-items-center rounded-lg bg-(--as-chip) text-(--as-ink)"><UIcon :name="t.icon" class="size-4" /></span>
                    <span class="onb-radio" aria-hidden="true"><UIcon v-if="values.template === t.id" name="i-hugeicons-tick-02" class="size-[11px]" /></span>
                  </span>
                  <span class="mt-4 font-medium text-(--as-ink)">{{ t.name }}</span>
                  <span class="mt-1 text-[12.5px]/[18px] text-(--as-muted)">{{ t.text }}</span>
                  <span class="mt-auto pt-4 text-xs text-(--as-faint)">{{ t.when }}</span>
                </button>
              </div>
              <div class="onb-foot">
                <button type="button" class="onb-skip" @click="next(false)">Skip for now</button>
                <span class="flex gap-2">
                  <Button variant="secondary" size="sm" icon="i-hugeicons-arrow-left-01" @click="go(3)">Back</Button>
                  <Button type="submit" size="sm">Create agent</Button>
                </span>
              </div>
            </form>

            <!-- Done -->
            <div v-else key="done">
              <span class="onb-done-check" aria-hidden="true"><UIcon name="i-hugeicons-tick-02" class="size-4" /></span>
              <div class="onb-head mt-4">
                <h2 ref="heading" tabindex="-1" class="onb-title !mt-0">{{ values.workspace || workspace }} is ready</h2>
                <p class="onb-text">
                  {{ template ? `Your ${template.name} agent is set up and waiting for its first task.` : 'Pick an agent template whenever you like – everything else is set up.' }}
                </p>
              </div>
              <ul class="as-card grid rounded-xl">
                <li v-for="(link, i) in [
                  { label: 'Chat', icon: 'i-hugeicons-bubble-chat', title: template ? `Say hello to your ${template.name} agent` : 'Start a chat', text: 'Open a chat and give it its first task.' },
                  { label: 'Integrations', icon: 'i-hugeicons-dashboard-square-02', title: 'Connect more tools', text: `${values.tools.length} connected – add the rest when you need them.` },
                  { label: 'Analytics', icon: 'i-hugeicons-analytics-01', title: 'See how your workspace is doing', text: 'Usage, agent runs and time saved.' },
                ]" :key="link.label" :class="i ? 'shadow-[inset_0_1px_0_var(--as-line-soft)]' : ''">
                  <button type="button" class="flex h-14 w-full items-center gap-3 px-3.5 text-left hover:bg-(--as-hover)" @click="navigate(link.label)">
                    <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-(--as-chip) text-(--as-text)"><UIcon :name="link.icon" class="size-[15px]" /></span>
                    <span class="grid min-w-0 flex-1">
                      <span class="font-medium text-(--as-ink)">{{ link.title }}</span>
                      <span class="truncate text-xs text-(--as-muted)">{{ link.text }}</span>
                    </span>
                    <UIcon name="i-hugeicons-arrow-right-01" class="size-3.5 text-(--as-muted)" />
                  </button>
                </li>
              </ul>
              <div class="onb-foot">
                <button type="button" class="onb-skip" @click="restart">Start over</button>
                <Button size="sm" icon-right="i-hugeicons-arrow-right-01" @click="navigate('Chat')">Open chat</Button>
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<style>
.onb-scroll {
  container-type: inline-size;
  min-height: 100%;
}
.onb {
  display: grid;
  grid-template-columns: 248px minmax(0, 600px);
  align-items: start;
  justify-content: center;
  column-gap: 64px;
  row-gap: 32px;
  padding: 16px 40px 64px;
}
.onb-aside {
  position: sticky;
  top: 60px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding-top: 12px;
}
@container (max-width: 980px) {
  .onb {
    grid-template-columns: minmax(0, 600px);
    padding: 16px 24px 48px;
  }
  .onb-aside {
    position: static;
    padding-top: 0;
  }
}
.onb-kicker {
  display: block;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}
.onb-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 8px;
  border-radius: 9px;
  text-align: left;
}
.onb-item:hover {
  background: var(--as-hover);
}
.onb-item[data-state="current"],
.onb-item[aria-current] {
  background: var(--as-chip);
}
.onb-mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  margin-top: 1px;
  border-radius: 50%;
  color: var(--as-ink);
  box-shadow: inset 0 0 0 1.5px var(--as-line-strong);
}
.onb-item[data-state="current"] .onb-mark {
  box-shadow: inset 0 0 0 1.5px var(--as-ink);
}
.onb-item[data-state="done"] .onb-mark {
  background: var(--as-chip-hover);
  box-shadow: none;
}
.onb-label {
  color: var(--as-text);
  font-weight: 500;
  line-height: 18px;
}
.onb-item[data-state="current"] .onb-label {
  color: var(--as-ink);
}
.onb-item[data-state="done"] .onb-label {
  color: var(--as-muted);
}
.onb-sub {
  color: var(--as-faint);
  font-size: 12px;
  line-height: 16px;
}
.onb-item:not([data-state="todo"]) .onb-sub {
  color: var(--as-muted);
}
.onb-card {
  padding-top: 0;
}
.onb-head {
  margin-bottom: 20px;
}
.as-root .onb-title:focus-visible {
  outline: none;
}
.onb-title {
  margin-top: 6px;
  color: var(--as-strong);
  font-size: 22px;
  font-weight: 500;
  line-height: 30px;
  letter-spacing: -0.02em;
  outline: none;
}
.onb-text {
  margin-top: 4px;
  color: var(--as-muted);
  line-height: 20px;
}
.onb-field-label {
  color: var(--as-ink);
  font-weight: 500;
}
.onb-input {
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--as-card);
  color: var(--as-ink);
  box-shadow: var(--as-shadow-field);
  outline: none;
}
.onb-input:not(input) {
  height: auto;
  min-height: 38px;
}
.onb-input:focus-visible,
.onb-input:focus-within {
  outline: 2px solid var(--as-focus);
  outline-offset: 1px;
}
.onb-input[data-invalid] {
  box-shadow: inset 0 0 0 1px var(--ui-error);
}
.onb-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 24px;
}
.onb-skip {
  color: var(--as-muted);
}
.onb-skip:hover {
  color: var(--as-ink);
}
.onb-template {
  display: flex;
  flex-direction: column;
  min-height: 176px;
  padding: 14px;
  border-radius: 12px;
  background: var(--as-hover);
  text-align: left;
  box-shadow: 0 0 0 0.5px var(--as-line);
  transition: background-color 0.16s, box-shadow 0.16s;
}
.onb-template[aria-checked="true"] {
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 0 0 1px var(--as-line-strong);
}
.onb-radio {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--as-line-strong);
}
.onb-template[aria-checked="true"] .onb-radio {
  background: var(--as-ink);
  color: var(--as-main);
  box-shadow: none;
}
.onb-done-check {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #1e8a4f;
  color: #fff;
  animation: onb-pop 0.5s cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.onb-next-enter-active,
.onb-prev-enter-active {
  transition: opacity 0.24s, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}
.onb-next-leave-active,
.onb-prev-leave-active {
  transition: opacity 0.12s;
}
.onb-next-enter-from {
  opacity: 0;
  transform: translateX(12px);
}
.onb-prev-enter-from {
  opacity: 0;
  transform: translateX(-12px);
}
.onb-next-leave-to,
.onb-prev-leave-to {
  opacity: 0;
}
@keyframes onb-pop {
  from { opacity: 0; transform: scale(0.6); }
}
@media (prefers-reduced-motion: reduce) {
  .onb-next-enter-active, .onb-prev-enter-active, .onb-next-leave-active, .onb-prev-leave-active { transition: none; }
  .onb-done-check { animation: none; }
}
</style>
