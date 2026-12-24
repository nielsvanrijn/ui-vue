<script lang="ts">
export type ChatTool = 'web' | 'image' | 'memory'

export interface Memory {
  id: string
  text: string
  /** When it was kept, e.g. "Saved 2 days ago" */
  saved: string
}

export interface PreferenceValues {
  /** Model id, or "auto" */
  chatModel: string
  imageModel: string
  /** One of LANGUAGES' values */
  language: string
  theme: 'system' | 'light' | 'dark'
  /** The chat may use connected apps without being tagged */
  appActions: boolean
  tools: Record<ChatTool, boolean>
  instructions: { on: boolean, about: string, style: string }
  memories: Memory[]
}

export const SAMPLE_PREFERENCES: PreferenceValues = {
  chatModel: 'claude-sonnet',
  imageModel: 'gpt-image',
  language: 'en',
  theme: 'system',
  appActions: false,
  tools: { web: true, image: true, memory: false },
  instructions: {
    on: true,
    about: 'I lead product design at Acme, a 40-person B2B SaaS company. I mostly ask about UX copy, research synthesis and planning.',
    style: '',
  },
  memories: [
    { id: 'm1', text: 'Prefers answers in English, but German examples for customer-facing copy', saved: 'Saved 2 days ago' },
    { id: 'm2', text: 'Works in Figma and Linear; the team ships every second Thursday', saved: 'Saved last week' },
    { id: 'm3', text: 'Likes short bullet points over long paragraphs', saved: 'Saved 3 weeks ago' },
  ],
}

const EMPTY_PREFERENCES: PreferenceValues = {
  ...SAMPLE_PREFERENCES,
  instructions: { on: true, about: '', style: '' },
  memories: [],
}

const LANGUAGES = [
  { value: 'en', label: 'English', flag: '🇬🇧' },
  { value: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { value: 'fr', label: 'Français', flag: '🇫🇷' },
  { value: 'es', label: 'Español', flag: '🇪🇸' },
]

const THEMES = [
  { value: 'system' as const, label: 'System', icon: 'i-hugeicons-computer' },
  { value: 'light' as const, label: 'Light', icon: 'i-hugeicons-sun-03' },
  { value: 'dark' as const, label: 'Dark', icon: 'i-hugeicons-moon-02' },
]

const TOOLS: { id: ChatTool, title: string, text: string, icon: string }[] = [
  { id: 'web', title: 'Web search', text: 'Looks things up when it needs fresh facts', icon: 'i-hugeicons-global-search' },
  { id: 'image', title: 'Image generation', text: 'Draws pictures when you ask for one', icon: 'i-hugeicons-image-02' },
  { id: 'memory', title: 'Memory', text: 'Remembers things you tell it across chats', icon: 'i-hugeicons-brain' },
]

const clone = (p: PreferenceValues): PreferenceValues => JSON.parse(JSON.stringify(p))
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Select from '../../inputs/select/Select.vue'
import Switch from '../../inputs/switch/Switch.vue'
import TextArea from '../../inputs/text-area/TextArea.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import SettingsHeading from '../settings-profile/SettingsHeading.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import SettingsRow from '../settings-profile/SettingsRow.vue'
import { announce, type SettingsUser } from '../settings-profile/settings'
import AutoExplainer from '../settings-models/AutoExplainer.vue'
import ModelSelect from '../settings-models/ModelSelect.vue'
import { AUTO, SAMPLE_PROVIDERS, modelOptions, type Provider } from '../settings-models/models'

const props = withDefaults(defineProps<{
  /** The person's preferences; the sample person when left out */
  preferences?: PreferenceValues
  /** The workspace's providers, as in Settings / Models: only models that are on can be picked */
  providers?: Provider[]
  user?: SettingsUser
  /** While the settings load: models, language, appearance, switches, tools, instructions and memories as gray shapes */
  loading?: boolean
  /** Nothing saved yet: no custom instructions and no memories */
  empty?: boolean
}>(), {
  providers: () => SAMPLE_PROVIDERS,
})

const emit = defineEmits<{
  /** All preferences, whenever something is saved: text fields on blur, everything else at once */
  save: [preferences: PreferenceValues]
  /** A settings page, "Back to app", or "New chat" from the empty memories */
  navigate: [label: string]
}>()

const v = reactive<PreferenceValues>(clone(SAMPLE_PREFERENCES))
let savedText = { about: '', style: '' }
watch(() => [props.preferences, props.empty] as const, ([p, empty]) => {
  Object.assign(v, clone(p ?? (empty ? EMPTY_PREFERENCES : SAMPLE_PREFERENCES)))
  savedText = { about: v.instructions.about, style: v.instructions.style }
}, { immediate: true })

function save(message?: string, type?: 'success' | 'default' | 'error') {
  emit('save', clone(v))
  if (message) announce(message, type)
}

// Models: only what the workspace has on; a default that was turned off falls back
const chatOptions = computed(() => modelOptions(props.providers, 'chat'))
const imageOptions = computed(() => modelOptions(props.providers, 'image'))
const chatValue = computed(() => (chatOptions.value.some(o => o.value === v.chatModel) ? v.chatModel : AUTO))
const imageValue = computed(() => (imageOptions.value.some(o => o.value === v.imageModel) ? v.imageModel : imageOptions.value[0]?.value ?? null))
function setChat(id: string) {
  v.chatModel = id
  save(`New chats use ${chatOptions.value.find(o => o.value === id)?.label}`)
}
function setImage(id: string) {
  v.imageModel = id
  save(`Pictures use ${imageOptions.value.find(o => o.value === id)?.label}`)
}

const language = computed(() => LANGUAGES.find(l => l.value === v.language))
function setLanguage(value: string) {
  v.language = value
  save(`Language: ${language.value?.label}`)
}
function setTheme(theme: PreferenceValues['theme']) {
  v.theme = theme
  save(theme === 'system' ? 'Following your system' : `${theme === 'light' ? 'Light' : 'Dark'} mode`)
}
const themeNote = computed(() => (v.theme === 'system' ? 'System follows your device' : `Always ${v.theme}`))

function setAppActions(on: boolean) {
  v.appActions = on
  save(on ? 'App actions found on their own' : 'App actions only when tagged')
}
function toggleTool(id: ChatTool) {
  v.tools[id] = !v.tools[id]
  save(`${TOOLS.find(t => t.id === id)?.title} ${v.tools[id] ? 'on' : 'off'}`)
}

function setInstructions(on: boolean) {
  v.instructions.on = on
  save(on ? 'Instructions on' : 'Instructions paused')
}
function commitText(key: 'about' | 'style') {
  if (v.instructions[key] === savedText[key]) return
  savedText[key] = v.instructions[key]
  save('Instructions saved')
}

function forget(id: string) {
  v.memories = v.memories.filter(m => m.id !== id)
  save('Forgotten', 'default')
}
// Clear all asks once more in the heading: Cancel or Forget everything
const clearing = ref(false)
const forgetAll = useTemplateRef<HTMLElement>('forgetAll')
async function askClear() {
  clearing.value = true
  await nextTick()
  forgetAll.value?.focus()
}
function clearAll() {
  clearing.value = false
  v.memories = []
  save('Memory cleared')
}
</script>

<template>
  <SettingsLayout active="Preferences" title="Preferences" description="Make the assistant work the way you do." :user="user" @navigate="emit('navigate', $event)">
    <SettingsHeading title="Models" />
    <section class="sl-card" aria-label="Models">
      <SettingsRow title="Default model" description="Picked whenever you start a new chat">
        <Skeleton v-if="loading" :width="200" :height="32" :radius="7" />
        <ModelSelect v-else :model-value="chatValue" :options="chatOptions" label="Default model" @update:model-value="setChat" />
      </SettingsRow>
      <AutoExplainer v-if="chatValue === AUTO && !loading" :providers="providers" />
      <div v-else class="sp-promo sl-rise">
        <span class="sp-promo-tile" aria-hidden="true"><UIcon name="i-hugeicons-magic-wand-01" /></span>
        <span class="sl-row-text">
          <b class="sl-row-title">Get more out of your plan with Auto</b>
          <small class="sl-row-desc">It picks the right model for each message, so quick questions don't use up your credits.</small>
        </span>
        <Button variant="primary" size="sm" :disabled="loading" @click="setChat(AUTO)">
          Switch to Auto
        </Button>
      </div>
      <SettingsRow title="Image model" description="Used when you ask for a picture">
        <Skeleton v-if="loading" :width="200" :height="32" :radius="7" />
        <ModelSelect v-else :model-value="imageValue" :options="imageOptions" placeholder="No image model on" :disabled="!imageOptions.length" label="Image model" @update:model-value="setImage" />
      </SettingsRow>
    </section>

    <section class="sl-card" aria-label="Language and appearance">
      <SettingsRow title="Language" description="For menus and the assistant's answers">
        <Skeleton v-if="loading" :width="160" :height="32" :radius="7" />
        <Select v-else :model-value="v.language" :options="LANGUAGES" aria-label="Language" class="w-40" @update:model-value="setLanguage">
          <template #icon="{ option }">
            <span class="sp-flag">{{ LANGUAGES.find(l => l.value === option.value)?.flag }}</span>
          </template>
        </Select>
      </SettingsRow>
      <SettingsRow title="Appearance" :description="themeNote">
        <Skeleton v-if="loading" :width="208" :height="24" :radius="8" />
        <SegmentedControl v-else :model-value="v.theme" :options="THEMES" size="sm" variant="tray" aria-label="Appearance" @update:model-value="setTheme" />
      </SettingsRow>
    </section>

    <section class="sl-card" aria-label="App actions">
      <SettingsRow description="The chat can use connected apps without you tagging them first" inline>
        <template #title>
          <span class="sp-title">Find app actions on its own<span class="sl-pill" data-size="sm">Beta</span></span>
        </template>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.appActions" aria-label="Find app actions on its own" @update:model-value="setAppActions" />
      </SettingsRow>
    </section>

    <SettingsHeading title="Chat tools" description="Extra tools for your own chats. Agents bring their own." />
    <div class="sp-tools" role="group" aria-label="Chat tools">
      <button
        v-for="t in TOOLS"
        :key="t.id"
        type="button"
        role="checkbox"
        class="sp-tool"
        :aria-checked="loading ? false : v.tools[t.id]"
        :disabled="loading"
        @click="toggleTool(t.id)"
      >
        <span class="sp-tool-top">
          <UIcon :name="t.icon" class="sp-tool-icon" />
          <Skeleton v-if="loading" :width="16" :height="16" :radius="5" />
          <span v-else class="sp-check" aria-hidden="true">
            <svg v-if="v.tools[t.id]" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg>
          </span>
        </span>
        <b>{{ t.title }}</b>
        <small>{{ t.text }}</small>
      </button>
    </div>

    <SettingsHeading title="Custom instructions" description="Added to every message you send, so you don't have to repeat yourself." />
    <section class="sl-card" aria-label="Custom instructions">
      <SettingsRow title="Use my instructions" description="Turn them off for a while without losing them" inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else :model-value="v.instructions.on" aria-label="Use my instructions" @update:model-value="setInstructions" />
      </SettingsRow>
      <div class="sp-fields" :data-off="!v.instructions.on || undefined">
        <template v-if="loading">
          <div v-for="label in ['About you', 'How it should answer']" :key="label" class="sp-field-loading" aria-hidden="true">
            <b>{{ label }}</b>
            <div>
              <Skeleton width="80%" :height="8" />
              <Skeleton width="56%" :height="8" />
            </div>
          </div>
        </template>
        <template v-else>
          <TextArea
            v-model="v.instructions.about"
            label="About you"
            placeholder="What should the model know about you to answer better?"
            :min-rows="5"
            :maxlength="1500"
            counter
            expandable
            :disabled="!v.instructions.on"
            @blur="commitText('about')"
          />
          <TextArea
            v-model="v.instructions.style"
            label="How it should answer"
            placeholder="E.g. Short and direct. Bullet points for lists. Say when you're unsure."
            :min-rows="5"
            :maxlength="1500"
            counter
            expandable
            :disabled="!v.instructions.on"
            @blur="commitText('style')"
          />
        </template>
      </div>
    </section>

    <SettingsHeading title="Memory" description="What the assistant has kept from your chats. Only you can see it.">
      <template v-if="v.memories.length && !loading" #actions>
        <span v-if="clearing" class="sl-confirm sl-rise" @keydown.esc="clearing = false">
          <Button variant="secondary" size="sm" @click="clearing = false">
            Cancel
          </Button>
          <button ref="forgetAll" type="button" class="sl-danger-go" @click="clearAll">
            Forget everything
          </button>
        </span>
        <Button v-else variant="secondary" size="sm" @click="askClear">
          Clear all
        </Button>
      </template>
    </SettingsHeading>
    <p v-if="!loading && !v.tools.memory && v.memories.length" class="sp-note">
      <UIcon name="i-hugeicons-information-circle" />
      <span>Memory is off, so nothing new is kept. Turn it on under Chat tools.</span>
    </p>
    <section v-if="loading" class="sl-card" aria-label="Memories" aria-busy="true">
      <SettingsRow v-for="i in 3" :key="i" size="md" aria-hidden="true">
        <template #title>
          <Skeleton :width="[420, 360, 260][i - 1]" :height="8" line />
        </template>
        <template #description>
          <Skeleton :width="90" :height="6" line="16px" />
        </template>
      </SettingsRow>
    </section>
    <section v-else-if="v.memories.length" class="sl-card" aria-label="Memories">
      <SettingsRow v-for="m in v.memories" :key="m.id" size="md" class="sp-memory" :description="m.saved" inline>
        <template #title>
          <span class="sp-memory-text" :title="m.text">{{ m.text }}</span>
        </template>
        <button type="button" class="sl-icon-btn sp-forget" :aria-label="`Forget: ${m.text}`" title="Forget" @click="forget(m.id)">
          <UIcon name="i-hugeicons-cancel-01" />
        </button>
      </SettingsRow>
    </section>
    <EmptyState v-else class="sp-empty" icon="i-hugeicons-brain" title="No memories yet" :text="v.tools.memory ? 'Things you tell it to remember show up here.' : 'Memory is off. Turn it on and it keeps what matters across chats.'">
      <template #action>
        <Button v-if="v.tools.memory" variant="secondary" size="sm" icon="i-hugeicons-message-01" @click="emit('navigate', 'New chat')">
          Start a chat
        </Button>
        <Button v-else variant="secondary" size="sm" icon="i-hugeicons-brain" @click="toggleTool('memory')">
          Turn on memory
        </Button>
      </template>
    </EmptyState>
  </SettingsLayout>
</template>

<style>
.sl-card > .sm-auto,
.sl-card > .sp-promo {
  box-shadow: none;
}
.sp-promo {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 0 12px 12px 16px;
  padding: 14px 14px 14px 16px;
  border-radius: 10px;
  background: var(--sl-note);
}
.sp-promo > .sl-row-text {
  flex: 1;
}
.sp-promo .sl-row-title {
  white-space: normal;
}
.sp-promo-tile {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-strong);
}
.sp-promo-tile > .iconify {
  width: 16px;
  height: 16px;
}
.sp-flag {
  font-size: 14px;
  line-height: 16px;
}
.sp-title {
  display: flex;
  align-items: center;
  gap: 6px;
}
.sp-title .sl-pill {
  font-size: 11px;
}

/* Chat tools: three tiles that work as checkboxes */
.sp-tools {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.sp-tool {
  display: grid;
  align-content: start;
  gap: 2px;
  padding: 12px 14px 14px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-muted);
  text-align: left;
  transition: background-color 140ms;
}
.sp-tool:not(:disabled):hover {
  background: color-mix(in srgb, var(--as-card), var(--as-strong) 2%);
}
.sp-tool-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.sp-tool-icon {
  width: 16px;
  height: 16px;
  color: var(--as-text);
}
.sp-tool > b {
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
}
.sp-tool > small {
  font-size: 12px;
  line-height: 16px;
}
:where(.dark, [data-theme="dark"]) .sp-tools {
  --sp-on: var(--as-accent);
}
.sp-check {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 1px var(--as-line-strong);
  color: #fff;
  transition: background-color 140ms, box-shadow 140ms;
}
.sp-tool[aria-checked="true"] .sp-check {
  background: var(--sp-on, var(--as-strong));
  box-shadow: none;
}
.sp-check > svg {
  width: 14px;
  height: 14px;
}

/* Custom instructions */
.sp-fields {
  display: grid;
  gap: 14px;
  padding: 12px 12px 14px 16px;
}
.sp-fields .tac-label,
.sp-field-loading > b {
  font-weight: 500;
}
.sp-field-loading {
  display: grid;
  gap: 6px;
}
.sp-field-loading > b {
  color: var(--as-ink);
  line-height: 20px;
}
.sp-field-loading > div {
  display: grid;
  align-content: start;
  gap: 12px;
  height: 114px;
  box-sizing: border-box;
  margin-bottom: 22px;
  padding: 14px 10px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-field);
}

/* Memory */
.sp-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--sl-note);
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.sp-note > .iconify {
  flex: none;
  width: 15px;
  height: 15px;
  margin-top: 1.5px;
}
.sp-note + .sl-card {
  margin-top: 12px;
}
.sp-memory .sl-row-title {
  color: var(--as-ink);
}
.sp-memory-text {
  overflow: hidden;
  text-overflow: ellipsis;
}
.sp-forget {
  opacity: 0;
  transition: opacity 140ms;
}
.sp-memory:hover .sp-forget,
.sp-forget:focus-visible {
  opacity: 1;
}
@media (pointer: coarse) {
  .sp-forget {
    opacity: 1;
  }
}
.est.sp-empty {
  margin-top: 12px;
}

/* Matches a 600px page; the container is the page's content box */
@container (max-width: 536px) {
  .sp-tools {
    grid-template-columns: 1fr;
  }
  .sp-promo {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    row-gap: 12px;
  }
  .sp-promo > :last-child {
    grid-column: 2;
    justify-self: start;
  }
}
</style>
