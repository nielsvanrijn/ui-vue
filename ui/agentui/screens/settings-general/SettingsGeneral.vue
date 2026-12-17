<script lang="ts">
export interface WorkspaceValues {
  name: string
  slug: string
  context: string
  /** Picture as a URL or data URL; the name's first letter without it */
  icon?: string
}

export const SAMPLE_WORKSPACE: WorkspaceValues = { name: 'Acme', slug: 'acme', context: '' }

const toSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
</script>

<script setup lang="ts">
import { reactive, ref, useTemplateRef, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import TextArea from '../../inputs/text-area/TextArea.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import SettingsDanger from '../settings-profile/SettingsDanger.vue'
import SettingsHeading from '../settings-profile/SettingsHeading.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import SettingsRow from '../settings-profile/SettingsRow.vue'
import { announce, type SettingsUser } from '../settings-profile/settings'

const props = defineProps<{
  /** The workspace; the sample workspace when left out */
  workspace?: WorkspaceValues
  /** Account at the bottom of the sidebar */
  user?: SettingsUser
  /** While the workspace loads: its icon, name, address and context as gray shapes */
  loading?: boolean
}>()

const emit = defineEmits<{
  /** The whole workspace, whenever something is saved: text on blur, the icon at once */
  save: [workspace: WorkspaceValues]
  /** Deletion confirmed by typing the workspace's name */
  delete: []
  /** A settings page, or "Back to app" */
  navigate: [label: string]
}>()

const v = reactive<WorkspaceValues>({ ...SAMPLE_WORKSPACE })
const saved = ref<WorkspaceValues>({ ...SAMPLE_WORKSPACE })
watch(() => props.workspace, (w) => {
  Object.assign(v, { ...SAMPLE_WORKSPACE, icon: undefined, ...w })
  saved.value = { ...v }
}, { immediate: true })

function save(message = 'Workspace saved') {
  if (!v.name.trim()) {
    v.name = saved.value.name
    return announce('The workspace needs a name', 'error')
  }
  v.slug = toSlug(v.slug)
  if (!v.slug) {
    v.slug = saved.value.slug
    return announce('The address needs at least one letter or number', 'error')
  }
  if (JSON.stringify(v) === JSON.stringify(saved.value)) return
  saved.value = { ...v }
  emit('save', { ...v })
  announce(message)
}

const blurOnEnter = (e: KeyboardEvent) => (e.target as HTMLElement).blur()

const file = useTemplateRef<HTMLInputElement>('file')
function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  if (f.size > 512 * 1024) return announce('That icon is over 512 KB', 'error')
  const reader = new FileReader()
  reader.onload = () => {
    v.icon = String(reader.result)
    save('Icon updated')
  }
  reader.readAsDataURL(f)
}
function removeIcon() {
  v.icon = undefined
  save('Icon removed')
}

function onDelete() {
  emit('delete')
  announce(`${v.name} is being deleted`, 'default')
}
</script>

<template>
  <SettingsLayout active="General" title="General" description="Set up the basics of your workspace." :user="user" @navigate="emit('navigate', $event)">
    <section class="sl-card" aria-label="Workspace">
      <SettingsRow title="Workspace icon" description="Square, PNG or JPEG, up to 512 KB">
        <Skeleton v-if="loading" :width="36" :height="36" :radius="10" />
        <span v-else class="sg-icon">
          <img v-if="v.icon" :src="v.icon" alt="">
          <span v-else aria-hidden="true">{{ (v.name.trim()[0] ?? '?').toUpperCase() }}</span>
        </span>
        <button v-if="v.icon && !loading" type="button" class="sl-icon-btn" aria-label="Remove icon" @click="removeIcon">
          <UIcon name="i-hugeicons-delete-02" />
        </button>
        <Button variant="secondary" size="sm" icon="i-hugeicons-upload-04" :disabled="loading" @click="file?.click()">
          Upload
        </Button>
        <input ref="file" type="file" accept="image/png,image/jpeg" hidden @change="onFile">
      </SettingsRow>
      <SettingsRow as="label" title="Workspace name" description="Shown in the sidebar and in invites">
        <Skeleton v-if="loading" :width="260" :height="32" :radius="7" />
        <TextField v-else v-model="v.name" class="w-65" :maxlength="60" @blur="save()" @keydown.enter="blurOnEnter" />
      </SettingsRow>
      <SettingsRow as="label" title="Workspace URL" description="Changing it breaks links people have saved">
        <Skeleton v-if="loading" :width="260" :height="32" :radius="7" />
        <TextField v-else v-model="v.slug" class="w-65" prefix="app.workspace.ai/" aria-label="Workspace URL" spellcheck="false" @blur="save('Address changed')" @keydown.enter="blurOnEnter" />
      </SettingsRow>
    </section>

    <SettingsHeading title="Company context">
      <template #description>
        Added to every chat in this workspace, so the assistant already knows how your company works.<br>
        Keep it short – it counts toward every message.
      </template>
    </SettingsHeading>
    <div v-if="loading" class="sg-loading-area" aria-hidden="true">
      <Skeleton width="86%" :height="8" />
      <Skeleton width="72%" :height="8" />
      <Skeleton width="40%" :height="8" />
    </div>
    <TextArea
      v-else
      v-model="v.context"
      class="sg-context"
      aria-label="Company context"
      placeholder="E.g. We have three business units – Sales, Operations and Finance. Common terms: CRM (customer relationship management), SLA (service level agreement). Regional leads escalate to the COO."
      hint="Two or three short paragraphs work best: what the company does, how it's organised and the terms people use. Leave out slogans and history."
      :min-rows="6"
      :maxlength="2000"
      counter
      expandable
      @blur="save('Company context saved')"
    />

    <SettingsHeading title="Danger zone" />
    <section class="sl-card" aria-label="Danger zone">
      <SettingsDanger
        title="Delete workspace"
        :description="`All chats, files and agents of ${saved.name} go for good, for every member.`"
        label="Delete workspace"
        :confirm-text="saved.name"
        :disabled="loading"
        @confirm="onDelete"
      />
    </section>
  </SettingsLayout>
</template>

<style>
.sg-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--sl-tile);
  box-shadow: inset 0 0 0 0.5px var(--as-line-strong), 0 1px 2px rgba(0, 0, 0, 0.06);
  color: var(--as-strong);
  font-weight: 500;
}
.sg-icon > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sl-head + .sg-context,
.sl-head + .sg-loading-area {
  margin-top: 0;
}
.sg-loading-area {
  display: grid;
  align-content: start;
  gap: 12px;
  height: 134px;
  box-sizing: border-box;
  margin-bottom: 38px;
  padding: 14px 10px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-field);
}
</style>
