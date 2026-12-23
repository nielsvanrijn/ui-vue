<script lang="ts">
type CheckState = 'idle' | 'running' | 'ok' | 'warn' | 'skip'

interface Check {
  id: string
  title: string
  state: CheckState
  detail?: string
  took?: string
}

interface Field {
  id: string
  label: string
  icon: string
  value: string
  /** The value it had before the fix, struck through until saved */
  was?: string
}

type Health = 'idle' | 'testing' | 'broken' | 'works' | 'saved'

const HEALTH: Record<Health, { label: string, icon: string, tone: string }> = {
  idle: { label: 'Not tested', icon: 'i-hugeicons-minus-sign', tone: 'muted' },
  testing: { label: 'Testing…', icon: '', tone: 'info' },
  broken: { label: 'Couldn\'t connect', icon: 'i-hugeicons-alert-02', tone: 'warn' },
  works: { label: 'Works – not saved', icon: 'i-hugeicons-tick-02', tone: 'info' },
  saved: { label: 'Connected', icon: 'i-hugeicons-tick-02', tone: 'good' },
}

const CHECKS = [
  { id: 'server', title: 'Reached the server' },
  { id: 'key', title: 'API key is active' },
  { id: 'org', title: 'Key and organization match' },
  { id: 'model', title: 'The model answers' },
  { id: 'usage', title: 'Usage left' },
]

const OLD_ORG = 'org-8FqLx2mT'
const NEW_ORG = 'org-Nw7cKp4R'
const PROMPT = 'Write post fails with a 401 since Monday – can you fix the OpenAI connection?'
const SUGGESTIONS = [PROMPT, 'Test the OpenAI connection']
const MARK = [0, 1, 0, 1, 1, 1, 1, 0, 1]
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellChat } from '../app-shell/shell'
import ChatSidebar from '../assistant-home/ChatSidebar.vue'
import { CHAT_NAV, CHAT_PROJECTS, type ScreenUser } from '../assistant-home/chat'
import AssistantPane from '../ai-chat-agents/AssistantPane.vue'
import ChatSplit from '../ai-chat-agents/ChatSplit.vue'
import { paneChats, usePaneThread } from '../ai-chat-agents/pane'
import Button from '../../buttons/button/Button.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Spinner from '../../feedback/spinner/Spinner.vue'

const props = withDefaults(defineProps<{
  /** The message the screen opens with */
  prompt?: string
  chats?: ShellChat[]
  /** Gray lines in the chat and the connection */
  loading?: boolean
  /** Nothing asked yet: the assistant offers to test the connection */
  empty?: boolean
  workspace?: string
  user?: ScreenUser
}>(), {
  prompt: PROMPT,
  chats: () => paneChats({ id: 'c-conn', title: 'Fix the OpenAI connection', project: 'Q3 Campaign' }),
  loading: false,
  empty: false,
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
})

const emit = defineEmits<{
  /** A message was sent */
  prompt: [prompt: string]
  /** The checks run, from the assistant or from Test connection */
  test: []
  /** The assistant's fix was taken – not saved yet */
  apply: [field: string, value: string]
  /** The connection was saved */
  save: []
  navigate: [label: string]
}>()

const active = ref('Fix the OpenAI connection')
const { messages, streaming, say, ask, reset } = usePaneThread()
const fields = ref<Field[]>([])
const checks = ref<Check[]>([])
const health = ref<Health>('idle')
const glow = ref(false)
const asks = ref<Record<string, { title: string, text: string, actions: { id: string, label: string, icon?: string }[], resolved?: string }>>({})
const announce = ref('')

function freshFields(): Field[] {
  return [
    { id: 'key', label: 'API key', icon: 'i-hugeicons-key-01', value: 'sk-proj-••••••••••••3fQa' },
    { id: 'organization', label: 'Organization', icon: 'i-hugeicons-building-03', value: OLD_ORG },
    { id: 'base', label: 'Base URL', icon: 'i-hugeicons-link-01', value: 'https://api.openai.com/v1' },
  ]
}
function freshChecks(): Check[] {
  return CHECKS.map(c => ({ ...c, state: 'idle' }))
}

/* ---------- Timers ---------- */
let gen = 0
const timers = new Set<ReturnType<typeof setTimeout>>()
function sleep(ms: number, g: number) {
  return new Promise<boolean>((done) => {
    const t = setTimeout(() => {
      timers.delete(t)
      done(g === gen)
    }, ms)
    timers.add(t)
  })
}
function stop() {
  gen++
  for (const t of timers) clearTimeout(t)
  timers.clear()
}
onBeforeUnmount(stop)

const fixed = computed(() => fields.value.find(f => f.id === 'organization')?.value === NEW_ORG)
const testing = computed(() => health.value === 'testing')

const CHECK_MS = [520, 550, 570, 580, 560]

/** Runs the five checks one after another; resolves with whether all passed */
async function runChecks(g: number) {
  emit('test')
  health.value = 'testing'
  checks.value = freshChecks()
  const ok = fixed.value
  const results: Record<string, Omit<Check, 'id' | 'title'>> = {
    server: { state: 'ok', detail: '200 OK from api.openai.com', took: '142ms' },
    key: { state: 'ok', detail: 'Project key, created Oct 2', took: '96ms' },
    org: ok ? { state: 'ok', detail: `Northwind · ${NEW_ORG}`, took: '88ms' } : { state: 'warn', detail: `The key is in Northwind, the field says ${OLD_ORG}`, took: '88ms' },
    model: ok ? { state: 'ok', detail: 'gpt-5.1 answered a test call · 9 tokens', took: '1.2s' } : { state: 'skip', detail: 'Skipped – needs the organization check' },
    usage: { state: 'ok', detail: '$412 of $500 left this month', took: '64ms' },
  }
  for (const [i, c] of checks.value.entries()) {
    if (i && !(await sleep(65, g))) return false
    c.state = 'running'
    c.detail = 'Checking…'
    const r = results[c.id]!
    if (!(await sleep(CHECK_MS[i]!, g))) return false
    Object.assign(c, r)
    announce.value = `${c.title}: ${r.state === 'ok' ? 'passed' : r.state === 'warn' ? 'failed' : 'skipped'}. ${r.detail}`
  }
  if (!(await sleep(ok ? 190 : 130, g))) return false
  health.value = ok ? 'works' : 'broken'
  return ok
}

async function diagnose(text: string) {
  stop()
  const g = gen
  fields.value = freshFields()
  checks.value = freshChecks()
  health.value = 'broken'
  asks.value = {}
  chipsUsed.value = new Set()
  reset([{ id: 'u0', role: 'user', text }])
  say('I\'ll test the connection step by step – nothing changes until you say so.')
  if (!(await sleep(700, g))) return
  if (!(await runChecks(g))) {
    if (g !== gen) return
    say(`Found it: the **Organization** field still says \`${OLD_ORG}\`, the workspace you left on Nov 12. The key belongs to **Northwind** (\`${NEW_ORG}\`). OpenAI turns down every call where the two don't match – that's the 401.`, 'apply')
    asks.value.apply = {
      title: `Use ${NEW_ORG} and test again?`,
      text: 'Nothing is saved until every check passes and you say so',
      actions: [{ id: 'apply', label: 'Apply and test', icon: 'i-hugeicons-play' }, { id: 'no', label: 'Not now' }],
    }
  }
}

async function answer(askId: string, action: string) {
  const a = asks.value[askId]
  if (!a || a.resolved) return
  const g = gen
  if (askId === 'apply') {
    if (action !== 'apply') {
      a.resolved = 'Not now'
      if (await sleep(380, g)) say('Okay – nothing changed. The connection keeps failing until the organization matches the key.', 'next-apply')
      return
    }
    a.resolved = 'Applied – testing again'
    fix()
    if (await sleep(520, g)) await testFixed(g)
  }
  else if (askId === 'save') {
    if (action !== 'save') {
      a.resolved = 'Not yet'
      if (await sleep(375, g)) say('Okay – it stays unsaved for now. Save it here or from the chat whenever you\'re ready.', 'next-save')
      return
    }
    void save()
  }
}

function fix() {
  const org = fields.value.find(f => f.id === 'organization')!
  if (org.value === NEW_ORG) return
  org.was = org.value
  org.value = NEW_ORG
  emit('apply', 'organization', NEW_ORG)
  glow.value = true
  setTimeout(() => (glow.value = false), 1400)
}

async function testFixed(g: number) {
  if (!(await runChecks(g))) return
  say('All 5 checks pass – a test call to `gpt-5.1` answered in 1.2s.', 'save')
  asks.value.save = {
    title: 'Save the connection?',
    text: 'Write post and 2 other workflows use it from their next run',
    actions: [{ id: 'save', label: 'Save connection' }, { id: 'no', label: 'Not yet' }],
  }
}

async function save() {
  if (health.value !== 'works') return
  const a = asks.value.save
  if (a && !a.resolved) a.resolved = 'Saved'
  for (const f of fields.value) f.was = undefined
  health.value = 'saved'
  emit('save')
  if (await sleep(380, gen)) say('Saved. Write post uses it from its next run – the **3 posts** that failed since Monday can run again now.', 'next-done')
}

/* ---------- Follow-up prompts under a message ---------- */
const NEXT: Record<string, string[]> = {
  'next-apply': ['Apply the fix'],
  'next-save': ['Save the connection'],
  'next-done': ['Re-run the 3 failed posts', 'Test the Slack connection'],
}
const chipsUsed = ref(new Set<string>())
async function follow(block: string, text: string) {
  chipsUsed.value = new Set([...chipsUsed.value, block])
  emit('prompt', text)
  const g = gen
  ask(text)
  if (text === 'Save the connection') {
    if (await sleep(380, g)) void save()
    return
  }
  if (!(await sleep(470, g))) return
  if (text === 'Apply the fix') {
    fix()
    say('Applying it and testing again.')
    if (await sleep(500, g)) await testFixed(g)
  }
  else if (text === 'Re-run the 3 failed posts') {
    say('Started – the 3 posts run again now. I\'ll tell you if one fails.')
  }
  else {
    say('Slack is next – open it under Connections and I\'ll test it the same way.')
  }
}

async function retest() {
  if (testing.value) return
  stop()
  const g = gen
  const passed = await runChecks(g)
  if (g !== gen) return
  if (passed && fields.value.some(f => f.was)) {
    say('All 5 checks pass. Save the connection when you\'re ready.', 'save')
    asks.value.save = {
      title: 'Save the connection?',
      text: 'Write post and 2 other workflows use it from their next run',
      actions: [{ id: 'save', label: 'Save connection' }, { id: 'no', label: 'Not yet' }],
    }
  }
}

function send(text: string) {
  emit('prompt', text)
  if (props.loading) return
  if (/fix|401|fail|test/i.test(text) || props.empty || !messages.value.length) void diagnose(text)
  else {
    ask(text)
    say('I\'ll keep that in mind. The checks on the right show where the connection stands – ask me to test it again any time.')
  }
}

function intro() {
  stop()
  fields.value = freshFields()
  checks.value = freshChecks()
  health.value = 'idle'
  asks.value = {}
  reset([])
  say('I can test a connection step by step, find what\'s wrong and fix it with you – nothing changes until you say so.')
}
const idle = computed(() => !messages.value.some(m => m.role === 'user'))
function start() {
  if (props.empty || !props.prompt) intro()
  else void diagnose(props.prompt)
}
onMounted(() => {
  if (!props.loading) start()
})
watch(() => props.loading, (v) => {
  if (!v && !fields.value.length) start()
})

const passed = computed(() => checks.value.filter(c => c.state === 'ok').length)
const checksLabel = computed(() => (checks.value.some(c => c.state === 'running') ? 'Testing…' : checks.value.every(c => c.state === 'idle') ? 'Not tested yet' : `${passed.value} of ${checks.value.length} passed`))
const waitingAsk = computed(() => Object.values(asks.value).some(a => !a.resolved))
const busy = computed(() => streaming.value || testing.value)

function go(label: string) {
  active.value = label
  emit('navigate', label)
}
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="CHAT_NAV"
    :projects="CHAT_PROJECTS"
    :chats="chats"
    :side-cards="false"
    :default-collapsed="true"
    @navigate="go"
    @open-chat="c => go(c.title)"
  >
    <template #sidebar="{ collapsed }">
      <ChatSidebar
        :collapsed="collapsed"
        :nav="CHAT_NAV"
        :projects="CHAT_PROJECTS"
        :chats="chats"
        :active="active"
        :open-folders="['Q3 Campaign']"
        @navigate="go"
        @open-chat="c => go(c.title)"
      />
    </template>

    <h1 class="sr-only">
      {{ active }}
    </h1>
    <ChatSplit label="Connection" resizable :dot="waitingAsk ? 'chat' : undefined">
      <template #chat>
        <AssistantPane :messages="messages" :mark="MARK" :busy="busy" :loading="loading" placeholder="Ask about the connection…" @send="send" @new-chat="intro">
          <template #block="{ message }">
            <div v-if="NEXT[message.block!]" class="-mt-1 flex flex-col">
              <template v-if="!chipsUsed.has(message.block!)">
                <button v-for="s in NEXT[message.block!]" :key="s" type="button" class="acn-suggest" @click="follow(message.block!, s)">
                  <UIcon name="i-hugeicons-arrow-right-01" class="mt-[3px] size-3.5 shrink-0 text-(--as-muted)" />{{ s }}
                </button>
              </template>
            </div>
            <div v-else-if="message.block && asks[message.block]" class="acn-ask">
              <span v-if="asks[message.block]!.resolved" class="flex items-center gap-2 text-[12.5px] text-(--as-muted)">
                <UIcon name="i-hugeicons-tick-02" class="size-3.5 text-(--acn-good)" />{{ asks[message.block]!.resolved }}
              </span>
              <template v-else>
                <b class="font-medium text-(--as-strong)">{{ asks[message.block]!.title }}</b>
                <span class="-mt-1.5 text-xs/[18px] text-(--as-muted)">{{ asks[message.block]!.text }}</span>
                <span class="flex flex-wrap gap-1.5" role="group" :aria-label="asks[message.block]!.title">
                  <button
                    v-for="(act, i) in asks[message.block]!.actions"
                    :key="act.id"
                    type="button"
                    class="acn-btn"
                    :data-primary="i === 0 || undefined"
                    @click="answer(message.block!, act.id)"
                  >
                    <UIcon v-if="act.icon" :name="act.icon" class="size-3.5" />{{ act.label }}
                  </button>
                </span>
              </template>
            </div>
          </template>
          <template #after>
            <div v-if="idle && !loading" class="-mt-2 flex flex-col">
              <button v-for="s in SUGGESTIONS" :key="s" type="button" class="acn-suggest" @click="send(s)">
                <UIcon name="i-hugeicons-arrow-right-01" class="mt-[3px] size-3.5 shrink-0 text-(--as-muted)" />{{ s }}
              </button>
            </div>
          </template>
        </AssistantPane>
      </template>

      <template #work>
        <section class="acn h-full overflow-y-auto" aria-label="OpenAI connection">
          <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
          <div v-if="loading" class="mx-auto flex max-w-[640px] flex-col gap-4 px-7 pt-7" aria-busy="true" aria-label="Loading the connection">
            <Skeleton :width="200" :height="12" :radius="6" />
            <Skeleton :width="70" :height="8" :radius="4" class="mt-4" />
            <Skeleton :height="10" :radius="5" />
            <Skeleton width="80%" :height="10" :radius="5" />
            <Skeleton width="90%" :height="10" :radius="5" />
            <Skeleton :width="70" :height="8" :radius="4" class="mt-4" />
            <Skeleton :height="10" :radius="5" />
            <Skeleton width="80%" :height="10" :radius="5" />
            <Skeleton width="90%" :height="10" :radius="5" />
          </div>

          <div v-else class="mx-auto grid max-w-[640px] gap-6 px-7 pt-7 pb-8">
            <header class="flex items-center gap-3">
              <span class="acn-tile"><UIcon name="i-simple-icons-openai" class="size-5" /></span>
              <span class="grid min-w-0 flex-1">
                <h2 class="m-0 truncate text-[15px]/[22px] font-semibold text-(--as-strong)" dir="auto">OpenAI</h2>
                <small class="truncate text-xs/[17px] text-(--as-muted)" dir="auto">API key · used by 3 workflows</small>
              </span>
              <span class="acn-chip" :data-tone="HEALTH[health].tone" role="status">
                <Spinner v-if="health === 'testing'" :size="12" />
                <UIcon v-else :name="HEALTH[health].icon" class="size-3.5" />
                {{ HEALTH[health].label }}
              </span>
            </header>

            <section class="grid gap-2.5" aria-label="Settings">
              <h3 class="acn-h3">
                Settings
              </h3>
              <dl class="acn-fields">
                <div v-for="f in fields" :key="f.id" :data-glow="(glow && f.was) || undefined">
                  <dt><UIcon :name="f.icon" class="size-[15px] shrink-0" />{{ f.label }}</dt>
                  <dd dir="auto">
                    <template v-if="f.was">
                      <del class="acn-was"><span class="sr-only">Before: </span>{{ f.was }}</del>
                      <ins class="acn-now"><span class="sr-only">Now: </span>{{ f.value }}</ins>
                    </template>
                    <template v-else>
                      {{ f.value }}
                    </template>
                  </dd>
                </div>
              </dl>
            </section>

            <section class="grid gap-2.5" aria-label="Checks">
              <h3 class="acn-h3">
                Checks<small class="ml-auto text-xs font-normal tabular-nums">{{ checksLabel }}</small>
              </h3>
              <ol class="acn-checks">
                <li v-for="c in checks" :key="c.id" :data-state="c.state" :aria-label="`${c.title}, ${c.state === 'idle' ? 'not run' : c.state === 'running' ? 'running' : c.state === 'ok' ? 'passed' : c.state === 'warn' ? 'failed' : 'skipped'}${c.detail && c.state !== 'idle' && c.state !== 'running' ? `: ${c.detail}` : ''}`">
                  <span :key="c.state" class="acn-badge" :data-state="c.state" aria-hidden="true">
                    <Spinner v-if="c.state === 'running'" :size="12" />
                    <UIcon v-else-if="c.state === 'ok'" name="i-hugeicons-tick-02" class="size-3" />
                    <UIcon v-else-if="c.state === 'warn'" name="i-hugeicons-alert-02" class="size-3" />
                    <UIcon v-else-if="c.state === 'skip'" name="i-hugeicons-minus-sign" class="size-3" />
                  </span>
                  <span class="grid min-w-0 flex-1 gap-0.5">
                    <b class="truncate font-medium" dir="auto">{{ c.title }}</b>
                    <small class="truncate" :class="c.state === 'running' && 'acn-shimmer'" dir="auto" :title="c.detail">{{ c.detail ?? 'Not run yet' }}</small>
                  </span>
                  <small class="text-xs text-(--as-muted) tabular-nums">{{ c.state === 'running' ? '' : c.took }}</small>
                </li>
              </ol>
            </section>

            <div class="flex justify-end">
              <Button variant="secondary" size="sm" icon="i-hugeicons-reload" :disabled="testing" @click="retest">
                Test connection
              </Button>
            </div>
          </div>
        </section>
      </template>
    </ChatSplit>
  </AppShell>
</template>

<style>
.acn {
  --acn-good: #1e8a4f;
  --acn-warn: #c2700c;
  --acn-info: #0070d6;
  --acn-bad: #e5484d;
  --acn-fields: rgba(0, 0, 0, 0.03);
  background: var(--as-card);
  box-shadow: -0.5px 0 0 var(--as-line);
  color: var(--as-text);
  font-size: 13px;
}
:where(.dark, [data-theme="dark"]) .acn {
  --acn-good: #7dcf9f;
  --acn-warn: #f5a524;
  --acn-info: #4fb0fe;
  --acn-bad: #ff6b5f;
  --acn-fields: rgba(255, 255, 255, 0.05);
}
.acn-ask {
  --acn-good: #1e8a4f;
}
:where(.dark, [data-theme="dark"]) .acn-ask {
  --acn-good: #7dcf9f;
}
.acn-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-strong);
}
.acn-chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 8px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 500;
  color: var(--acn-tone);
  background: color-mix(in srgb, var(--acn-tone) 14%, transparent);
}
.acn-chip[data-tone="info"] { --acn-tone: var(--acn-info); }
.acn-chip[data-tone="warn"] { --acn-tone: var(--acn-warn); }
.acn-chip[data-tone="good"] { --acn-tone: var(--acn-good); }
.acn-chip[data-tone="muted"] { --acn-tone: var(--as-muted); }
.acn-h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
}
.acn-fields {
  margin: 0;
  border-radius: 10px;
  background: var(--acn-fields);
}
.acn-fields > div {
  position: relative;
  display: grid;
  grid-template-columns: 128px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  min-height: 48px;
  padding: 8px 14px;
  border-radius: 10px;
}
.acn-fields > div + div {
  border-top: 1px solid var(--as-line);
  border-radius: 0;
}
.acn-fields > div[data-glow] {
  animation: acn-glow 1.4s var(--as-ease);
}
@keyframes acn-glow {
  from { background-color: color-mix(in srgb, var(--acn-info) 14%, transparent); }
}
.acn-fields dt {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--as-muted);
}
.acn-fields dd {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin: 0;
  color: var(--as-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.acn-was,
.acn-now {
  padding: 1px 6px;
  border-radius: 4px;
  text-decoration: none;
}
.acn-was {
  background: color-mix(in srgb, var(--acn-bad) 14%, transparent);
  color: var(--as-muted);
  text-decoration: line-through;
}
.acn-now {
  background: color-mix(in srgb, var(--acn-good) 14%, transparent);
  color: var(--acn-good);
}
.acn-checks {
  margin: 0;
  padding: 0;
  border-radius: 10px;
  box-shadow: var(--as-shadow-card);
  list-style: none;
}
.acn-checks li {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 60px;
  padding: 10px 14px;
}
.acn-checks li + li {
  border-top: 1px solid var(--as-line);
}
.acn-checks b {
  color: var(--as-strong);
  line-height: 18px;
}
.acn-checks small {
  color: var(--as-muted);
  font-size: 12px;
  line-height: 17px;
}
.acn-checks li[data-state="idle"] b {
  color: var(--as-muted);
}
.acn-checks li[data-state="warn"] span small {
  color: var(--acn-warn);
}
.acn-badge {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  color: var(--as-muted);
  animation: acn-pop 320ms var(--as-ease) backwards;
}
.acn-badge[data-state="idle"] {
  box-shadow: inset 0 0 0 1px var(--as-line-strong);
  animation: none;
}
.acn-badge[data-state="running"] {
  background: var(--as-chip);
  animation: none;
}
.acn-badge[data-state="ok"] {
  background: color-mix(in srgb, var(--acn-good) 16%, transparent);
  color: var(--acn-good);
}
.acn-badge[data-state="warn"] {
  background: color-mix(in srgb, var(--acn-warn) 16%, transparent);
  color: var(--acn-warn);
}
.acn-badge[data-state="skip"] {
  background: var(--as-chip);
}
@keyframes acn-pop {
  from {
    opacity: 0;
    transform: scale(0.6);
  }
  60% {
    opacity: 1;
    transform: scale(1.08);
  }
}

.acn-shimmer {
  background: linear-gradient(90deg, var(--as-muted) 30%, var(--as-strong) 50%, var(--as-muted) 70%) 0 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent !important;
  animation: acn-shine 1.6s linear infinite;
}
@keyframes acn-shine {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}
.acn-ask {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 10px;
  background: var(--as-chip);
  animation: acn-in 260ms var(--as-ease) backwards;
}
.acn-ask:has(> span:only-child) {
  padding: 8px 12px;
}
@keyframes acn-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
.acn-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
  font-size: 13px;
}
.acn-btn[data-primary] {
  background: var(--as-strong);
  box-shadow: none;
  color: var(--as-main);
}
.acn-btn:hover {
  opacity: 0.88;
}
.acn-btn:focus-visible,
.acn-suggest:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: 1px;
}
.acn-suggest {
  display: flex;
  gap: 8px;
  padding: 5px 6px;
  color: var(--as-ink);
  text-align: start;
  line-height: 20px;
}
@media (prefers-reduced-motion: reduce) {
  .acn-badge,
  .acn-ask,
  .acn-fields > div[data-glow] {
    animation: none;
  }
  .acn-shimmer {
    animation: none;
    background: none;
    color: var(--as-muted) !important;
  }
}
</style>
