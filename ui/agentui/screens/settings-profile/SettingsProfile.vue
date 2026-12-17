<script lang="ts">
import type { SelectOption } from '../../inputs/select/Select.vue'

const ROLES = ['Founder or executive', 'Product', 'Design', 'Engineering', 'Marketing', 'Sales', 'Operations', 'Other']
const TIMEZONES = ['Europe/Vienna', 'Europe/London', 'Europe/Berlin', 'Europe/Amsterdam', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'UTC']
const WEEKDAYS = ['Monday', 'Sunday', 'Saturday']

const options = (list: string[], icon?: string): SelectOption[] => list.map(v => ({ value: v, label: v, icon }))
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import Dialog from '../../feedback/dialog/Dialog.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Select from '../../inputs/select/Select.vue'
import TextArea from '../../inputs/text-area/TextArea.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import { initials } from '../app-shell/shell'
import SettingsHeading from './SettingsHeading.vue'
import SettingsLayout from './SettingsLayout.vue'
import SettingsRow from './SettingsRow.vue'
import { SAMPLE_PROFILE, announce, type ProfileValues, type SettingsUser } from './settings'

const props = defineProps<{
  /** The profile; the sample profile when left out */
  profile?: ProfileValues
  /** While the profile loads: its controls as gray shapes */
  loading?: boolean
  /** Account at the bottom of the sidebar; built from the profile by default */
  user?: SettingsUser
}>()

const emit = defineEmits<{
  /** The whole profile, whenever something is saved: text on blur, choices at once */
  save: [profile: ProfileValues]
  /** A settings page, or "Back to app" */
  navigate: [label: string]
}>()

const v = reactive<ProfileValues>({ ...SAMPLE_PROFILE })
let saved = ''
watch(() => props.profile, (p) => {
  Object.assign(v, { ...SAMPLE_PROFILE, role: undefined, avatar: undefined, ...p })
  saved = JSON.stringify(v)
}, { immediate: true })

const name = computed(() => `${v.firstName} ${v.lastName}`.trim() || v.email)
const account = computed<SettingsUser>(() => props.user ?? { name: name.value, email: v.email, avatar: v.avatar })

function save(message = 'Profile saved') {
  const now = JSON.stringify(v)
  if (now === saved) return
  saved = now
  emit('save', { ...v })
  announce(message)
}

// Picture
const file = useTemplateRef<HTMLInputElement>('file')
function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  if (f.size > 10 * 1024 * 1024) return announce('That picture is over 10 MB', 'error')
  const reader = new FileReader()
  reader.onload = () => {
    v.avatar = String(reader.result)
    save('Picture updated')
  }
  reader.readAsDataURL(f)
}
function removeAvatar() {
  v.avatar = undefined
  save('Picture removed')
}

// Email: read-only until Change
const editingEmail = ref(false)
const emailRow = useTemplateRef<HTMLElement>('emailRow')
async function changeEmail() {
  editingEmail.value = true
  await nextTick()
  const input = emailRow.value?.querySelector('input')
  input?.focus()
  input?.select()
}
function commitEmail() {
  editingEmail.value = false
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) {
    v.email = JSON.parse(saved).email
    return announce('That doesn’t look like an email address', 'error')
  }
  save('Email updated')
}

// Password
const passwordOpen = ref(false)
const password = ref('')
const passwordError = ref('')
function openPassword() {
  password.value = ''
  passwordError.value = ''
  passwordOpen.value = true
}
function savePassword() {
  if (password.value.length < 8) {
    passwordError.value = 'Use at least 8 characters'
    return
  }
  const first = !v.hasPassword
  v.hasPassword = true
  passwordOpen.value = false
  save(first ? 'Password added' : 'Password changed')
}
</script>

<template>
  <SettingsLayout active="Profile" title="Profile" :user="account" @navigate="emit('navigate', $event)">
    <template #description>
      Manage your personal details. <a href="#learn-more" class="sl-link">Learn more</a>
    </template>

    <p class="sl-note">
      <UIcon name="i-hugeicons-information-circle" />
      Changes to your profile apply to all of your workspaces.
    </p>

    <section class="sl-card" aria-label="Profile">
      <SettingsRow title="Profile picture" description="PNG, JPEG or GIF, under 10 MB">
        <Skeleton v-if="loading" :width="40" :height="40" radius="50%" />
        <span v-else class="sp-avatar">
          <img v-if="v.avatar" :src="v.avatar" alt="">
          <span v-else aria-hidden="true">{{ initials(name) }}</span>
        </span>
        <button v-if="v.avatar && !loading" type="button" class="sl-icon-btn" aria-label="Remove picture" @click="removeAvatar">
          <UIcon name="i-hugeicons-delete-02" />
        </button>
        <Button variant="secondary" size="sm" icon="i-hugeicons-upload-04" :disabled="loading" @click="file?.click()">
          Upload
        </Button>
        <input ref="file" type="file" accept="image/png,image/jpeg,image/gif" hidden @change="onFile">
      </SettingsRow>
      <SettingsRow as="label" title="First name">
        <Skeleton v-if="loading" :width="240" :height="32" :radius="7" />
        <TextField v-else v-model="v.firstName" class="w-60" autocomplete="given-name" @blur="save()" @keydown.enter="($event.target as HTMLInputElement).blur()" />
      </SettingsRow>
      <SettingsRow as="label" title="Last name">
        <Skeleton v-if="loading" :width="240" :height="32" :radius="7" />
        <TextField v-else v-model="v.lastName" class="w-60" autocomplete="family-name" @blur="save()" @keydown.enter="($event.target as HTMLInputElement).blur()" />
      </SettingsRow>
      <SettingsRow title="Role" description="Helps tailor suggestions to your work">
        <Skeleton v-if="loading" :width="240" :height="32" :radius="7" />
        <Select
          v-else
          :model-value="v.role ?? null"
          :options="options(ROLES)"
          placeholder="Choose your role"
          aria-label="Role"
          class="w-60"
          @update:model-value="v.role = $event; save()"
        />
      </SettingsRow>
      <div ref="emailRow">
        <SettingsRow title="Email">
          <Skeleton v-if="loading" :width="200" :height="32" :radius="7" />
          <TextField
            v-else
            v-model="v.email"
            class="w-50"
            type="email"
            aria-label="Email"
            :title="v.email"
            :readonly="!editingEmail"
            autocomplete="email"
            @blur="editingEmail && commitEmail()"
            @keydown.enter="($event.target as HTMLInputElement).blur()"
          />
          <Button variant="secondary" size="sm" :disabled="loading || editingEmail" @click="changeEmail">
            Change
          </Button>
        </SettingsRow>
      </div>
    </section>

    <SettingsHeading title="Time preferences" description="Used for reminders, schedules and reports." />
    <section class="sl-card" aria-label="Time preferences">
      <SettingsRow title="Timezone">
        <Skeleton v-if="loading" :width="240" :height="32" :radius="7" />
        <Select v-else :model-value="v.timezone" :options="options(TIMEZONES, 'i-hugeicons-globe-02')" aria-label="Timezone" class="w-60" @update:model-value="v.timezone = $event; save()" />
      </SettingsRow>
      <SettingsRow title="Start week on">
        <Skeleton v-if="loading" :width="240" :height="32" :radius="7" />
        <Select v-else :model-value="v.weekStart" :options="options(WEEKDAYS, 'i-hugeicons-calendar-03')" aria-label="Start week on" class="w-60" @update:model-value="v.weekStart = $event; save()" />
      </SettingsRow>
    </section>

    <SettingsHeading title="Personal context" description="Describe what you do and how you work, so the assistant can adapt to you." />
    <div v-if="loading" class="sp-loading-area" aria-hidden="true">
      <Skeleton width="82%" :height="8" />
      <Skeleton width="60%" :height="8" />
    </div>
    <TextArea
      v-else
      v-model="v.context"
      class="sp-context"
      aria-label="Personal context"
      placeholder="E.g. I lead product at a small team, prefer short answers and write in British English."
      :min-rows="4"
      :maxlength="500"
      counter
      @blur="save()"
    />

    <section class="sl-card sp-password" aria-label="Password">
      <SettingsRow title="Password">
        <template #description>
          <Skeleton v-if="loading" :width="180" :height="8" line />
          <template v-else>
            {{ v.hasPassword ? 'You sign in with your email and password' : 'You sign in with a link sent to your email' }}
          </template>
        </template>
        <Button variant="secondary" size="sm" :disabled="loading" @click="openPassword">
          {{ v.hasPassword ? 'Change password' : 'Add password' }}
        </Button>
      </SettingsRow>
    </section>

    <Dialog
      v-model:open="passwordOpen"
      size="sm"
      :title="v.hasPassword ? 'Change password' : 'Add a password'"
      description="Then you can sign in with your email and this password, as well as with a link."
    >
      <form id="sp-password" @submit.prevent="savePassword">
        <TextField v-model="password" type="password" label="New password" autocomplete="new-password" :error="passwordError || undefined" hint="At least 8 characters" />
      </form>
      <template #footer="{ close }">
        <button type="button" class="dlg-btn" @click="close">
          Cancel
        </button>
        <button type="submit" form="sp-password" class="dlg-btn" data-tone="primary">
          Save password
        </button>
      </template>
    </Dialog>
  </SettingsLayout>
</template>

<style>
.sp-avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  height: 40px;
  overflow: hidden;
  border-radius: 50%;
  background: var(--as-accent-soft);
  color: var(--as-accent);
  font-weight: 500;
}
.sp-avatar > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sp-context {
  margin-top: 0;
}
.sl-head + .sp-context,
.sl-head + .sp-loading-area {
  margin-top: 0;
}
.sp-loading-area {
  display: grid;
  align-content: start;
  gap: 12px;
  height: 94px;
  box-sizing: border-box;
  padding: 14px 10px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-field);
}
.sp-loading-area + .sp-password {
  margin-top: 46px;
}
.sp-context + .sp-password {
  margin-top: 24px;
}
</style>
