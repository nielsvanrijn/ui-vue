<script lang="ts">
import type { SelectOption } from '../../inputs/select/Select.vue'

export type NotificationChannel = 'both' | 'email' | 'mobile' | 'inbox'

export interface NotificationType {
  id: string
  title: string
  note?: string
  channel: NotificationChannel
}

export interface NotificationValues {
  digest: boolean
  /** HH:MM in the person's time zone */
  digestTime: string
  weeklyReport: boolean
  types: NotificationType[]
  quietHours: { on: boolean, from: string, to: string }
}

export const SAMPLE_NOTIFICATIONS: NotificationValues = {
  digest: true,
  digestTime: '08:00',
  weeklyReport: false,
  types: [
    { id: 'mentions', title: 'Mentions', note: 'Someone mentions you in a chat or a file', channel: 'both' },
    { id: 'replies', title: 'Replies', note: 'Answers to your comments', channel: 'both' },
    { id: 'approvals', title: 'Approvals', note: 'An agent waits for your OK before it acts', channel: 'both' },
    { id: 'finished', title: 'Finished runs', note: 'An agent you started is done', channel: 'mobile' },
    { id: 'failed', title: 'Failed runs', note: 'A run stopped with an error or ran out of budget', channel: 'both' },
    { id: 'shared', title: 'Shared with you', note: 'Chats, folders and agents others share', channel: 'email' },
    { id: 'access', title: 'Access requests', note: 'People asking to join a folder or agent you own', channel: 'email' },
    { id: 'usage', title: 'Usage limits', note: 'Your plan reaches 80% and 100% of its credits', channel: 'email' },
  ],
  quietHours: { on: false, from: '22:00', to: '07:00' },
}

export const CHANNELS: (SelectOption & { value: NotificationChannel })[] = [
  { value: 'both', label: 'Email and mobile', icon: 'i-hugeicons-notification-02' },
  { value: 'email', label: 'Email', icon: 'i-hugeicons-mail-01' },
  { value: 'mobile', label: 'Mobile', icon: 'i-hugeicons-smart-phone-01' },
  { value: 'inbox', label: 'Inbox only', icon: 'i-hugeicons-inbox' },
]

const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${String(from + i).padStart(2, '0')}:00`)
// Morning hours get a sun, evening ones a moon
const timeOptions = (list: string[]): SelectOption[] => list.map(t => ({ value: t, label: t, icon: +t.slice(0, 2) >= 6 && +t.slice(0, 2) < 18 ? 'i-hugeicons-sun-03' : 'i-hugeicons-moon-02' }))
const DIGEST_TIMES = timeOptions(hours(6, 20))
const NIGHT_FROM = timeOptions(hours(19, 23))
const NIGHT_TO = timeOptions(hours(5, 10))

const clone = (n: NotificationValues): NotificationValues => JSON.parse(JSON.stringify(n))
</script>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Select from '../../inputs/select/Select.vue'
import Switch from '../../inputs/switch/Switch.vue'
import SettingsHeading from '../settings-profile/SettingsHeading.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import SettingsRow from '../settings-profile/SettingsRow.vue'
import { announce, type SettingsUser } from '../settings-profile/settings'

const props = withDefaults(defineProps<{
  /** The settings; the sample person when left out */
  notifications?: NotificationValues
  /** Shown under "Send at" */
  timezone?: string
  user?: SettingsUser
  /** While the settings load: switches, times and each type's channel as gray shapes */
  loading?: boolean
}>(), { timezone: 'Europe/Vienna' })

const emit = defineEmits<{
  /** All settings, whenever something changes */
  save: [notifications: NotificationValues]
  /** A settings page, or "Back to app" */
  navigate: [label: string]
}>()

const v = reactive<NotificationValues>(clone(SAMPLE_NOTIFICATIONS))
watch(() => props.notifications, (n) => {
  Object.assign(v, clone(n ?? SAMPLE_NOTIFICATIONS))
}, { immediate: true })

function save(message = 'Notification settings saved') {
  emit('save', clone(v))
  announce(message)
}

const labelOf = (c: NotificationChannel) => CHANNELS.find(o => o.value === c)?.label ?? c

function setChannel(t: NotificationType, channel: string) {
  t.channel = channel as NotificationChannel
  save(`${t.title}: ${labelOf(t.channel).toLowerCase()}`)
}

// Notify on: one choice for every row
const everyRow = computed<DropdownMenuItem[]>(() => CHANNELS.map(c => ({
  label: c.label,
  icon: c.icon,
  onSelect: () => {
    v.types.forEach(t => (t.channel = c.value))
    save(`Every type: ${c.label.toLowerCase()}`)
  },
})))
</script>

<template>
  <SettingsLayout active="Notifications" title="Notifications" description="Choose what you hear about and where. Everything still lands in your inbox." :user="user" @navigate="emit('navigate', $event)">
    <SettingsHeading title="Digest" description="One email instead of many – what happened while you were away." />
    <section class="sl-card" aria-label="Digest">
      <SettingsRow title="Daily digest" description="Approvals waiting, runs that finished or failed, and mentions" inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else v-model="v.digest" aria-label="Daily digest" @update:model-value="save(`Daily digest ${$event ? 'on' : 'off'}`)" />
      </SettingsRow>
      <SettingsRow v-if="v.digest || loading" title="Send at" :description="`In your time zone, ${timezone}`" class="sl-rise">
        <Skeleton v-if="loading" :width="112" :height="32" :radius="7" />
        <Select v-else :model-value="v.digestTime" :options="DIGEST_TIMES" aria-label="Digest time" class="w-28" @update:model-value="v.digestTime = $event; save(`Digest at ${$event}`)" />
      </SettingsRow>
      <SettingsRow title="Weekly usage report" description="Credits spent, the busiest agents and the models used, every Monday" inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else v-model="v.weeklyReport" aria-label="Weekly usage report" @update:model-value="save(`Weekly report ${$event ? 'on' : 'off'}`)" />
      </SettingsRow>
    </section>

    <SettingsHeading title="Notification types" description="Choose where each one is delivered." />
    <section class="sl-card" aria-label="Notification types">
      <div class="sn-head">
        <span>Notify me about</span>
        <DropdownMenu click-focus="item" :items="everyRow" align="end" :width="176" aria-label="Notify on – for every type">
          <template #trigger="{ triggerProps }">
            <button type="button" class="sn-every" v-bind="triggerProps" aria-label="Notify on – for every type" :disabled="loading">
              Notify on
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3" />
            </button>
          </template>
        </DropdownMenu>
      </div>
      <SettingsRow v-for="t in v.types" :key="t.id" :title="t.title" :description="t.note" size="md">
        <Skeleton v-if="loading" :width="176" :height="32" :radius="7" />
        <Select v-else :model-value="t.channel" :options="CHANNELS" :aria-label="`Where to send ${t.title}`" class="w-44" @update:model-value="setChannel(t, $event)" />
      </SettingsRow>
    </section>

    <SettingsHeading title="Quiet hours" />
    <section class="sl-card" aria-label="Quiet hours">
      <SettingsRow title="Hold pushes at night" description="Mobile pushes wait until morning; emails are sent as usual" inline>
        <Skeleton v-if="loading" :width="32" :height="20" radius="999px" />
        <Switch v-else v-model="v.quietHours.on" aria-label="Hold pushes at night" @update:model-value="save(`Quiet hours ${$event ? 'on' : 'off'}`)" />
      </SettingsRow>
      <SettingsRow v-if="v.quietHours.on && !loading" title="From" description="Pushes after this wait for the morning" class="sl-rise">
        <Select :model-value="v.quietHours.from" :options="NIGHT_FROM" aria-label="Quiet hours from" class="w-28" @update:model-value="v.quietHours.from = $event; save()" />
        <span class="text-(--as-muted)">to</span>
        <Select :model-value="v.quietHours.to" :options="NIGHT_TO" aria-label="Quiet hours to" class="w-28" @update:model-value="v.quietHours.to = $event; save()" />
      </SettingsRow>
    </section>
  </SettingsLayout>
</template>

<style>
.sn-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 40px;
  padding: 0 12px 0 16px;
  color: var(--as-muted);
  font-size: 12px;
}
.sn-every {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 176px;
  height: 28px;
  margin-right: -6px;
  padding: 0 6px;
  border-radius: 6px;
  color: var(--as-muted);
}
.sn-every:hover:not(:disabled),
.sn-every[aria-expanded="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
@container (max-width: 600px) {
  .sn-head > :first-child {
    display: none;
  }
  .sn-head {
    justify-content: flex-end;
    padding: 0 14px;
  }
  .sn-every {
    width: auto;
  }
}
</style>
