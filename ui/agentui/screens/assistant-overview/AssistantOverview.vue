<script lang="ts">
export interface OverviewRow {
  title: string
  meta: string
  /** Project, for a file's title */
  project?: string
}

export const RECENT: OverviewRow[] = [
  { title: 'Q3 launch messaging', meta: '2 hours ago' },
  { title: 'Ad hooks for the linen overshirt', meta: 'Yesterday' },
  { title: 'Logo usage on partner sites', meta: '3 days ago' },
]
export const FILES: OverviewRow[] = [
  { title: 'q3-launch-plan.md', meta: '1 hour ago', project: 'Q3 Campaign' },
  { title: 'budget-by-channel.csv', meta: 'Yesterday', project: 'Q3 Campaign' },
  { title: 'competitor-pricing.csv', meta: 'Tue', project: 'Research' },
]

function split(name: string) {
  const i = name.lastIndexOf('.')
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, '']
}
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { FILE_ICON, fileKind, useWorkArea, type ShellChat } from '../app-shell/shell'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import ChatSidebar from '../assistant-home/ChatSidebar.vue'
import ChatStart from '../assistant-home/ChatStart.vue'
import { CHAT_CHATS, CHAT_NAV, CHAT_PROJECTS, START_ARTIFACTS, START_SOURCES, type ScreenUser } from '../assistant-home/chat'
import ActivityGrid, { sampleActivity } from './ActivityGrid.vue'

withDefaults(defineProps<{
  workspace?: string
  user?: ScreenUser
  /** The board shows placeholders in the shape of the real cards */
  loading?: boolean
  /** A new workspace: one empty state instead of the board */
  empty?: boolean
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  loading: false,
  empty: false,
})

const emit = defineEmits<{
  /** A sidebar item; Chat or Folders from the cards' rows and their "N more" */
  navigate: [label: string]
}>()

const active = ref('New chat')
const wa = useWorkArea({ newTab: { sources: START_SOURCES }, artifacts: START_ARTIFACTS }, false)
const start = useTemplateRef<InstanceType<typeof ChatStart>>('start')
const days = sampleActivity()
const credits = { used: 1284, limit: 2000 }
const fmt = new Intl.NumberFormat('en-US')
const over = computed(() => credits.used > credits.limit)

function go(label: string) {
  active.value = label
  if (label === 'New chat') start.value?.reset()
  emit('navigate', label)
}
function openChat(c: ShellChat) {
  active.value = c.title
  emit('navigate', c.title)
}
const fileColor = (name: string) => `var(--as-file-${fileKind(name)})`
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="CHAT_NAV"
    :projects="CHAT_PROJECTS"
    :chats="CHAT_CHATS"
    :work-area="wa"
    @navigate="go"
    @open-chat="openChat"
  >
    <template #sidebar="{ collapsed }">
      <ChatSidebar
        :collapsed="collapsed"
        :nav="CHAT_NAV"
        :projects="CHAT_PROJECTS"
        :chats="CHAT_CHATS"
        :active="active"
        :open-folders="['Q3 Campaign']"
        @navigate="go"
        @open-chat="openChat"
      />
    </template>

    <ChatStart ref="start" :loading="loading" wide>
      <template #title>
        <span class="aso-brand">
          <span class="as-logo size-[22px]! rounded-md! text-[13px]!">{{ workspace[0] }}</span>
          {{ workspace }}
        </span>
      </template>

      <template #below>
        <div v-if="empty && !loading" class="aso-card grid place-items-center py-2">
          <EmptyState bare title="Nothing here yet" text="Your activity, recent chats, usage and the files it makes for you show up here once you start." icon="i-hugeicons-dashboard-square-02">
            <template #action>
              <UButton color="neutral" variant="outline" size="sm" label="Start a chat" @click="start?.focus()" />
            </template>
          </EmptyState>
        </div>

        <div v-else class="@container" :aria-busy="loading || undefined">
          <div class="aso-board grid grid-cols-4 gap-2 @max-[720px]:grid-cols-2 @max-[440px]:grid-cols-1">
            <!-- Activity -->
            <section class="aso-card col-span-2 @max-[440px]:col-span-1" aria-labelledby="aso-activity">
              <h2 id="aso-activity" class="aso-head">
                <UIcon name="i-hugeicons-calendar-03" class="aso-head-icon" />Activity
              </h2>
              <Skeleton v-if="loading" :height="70" :radius="4" />
              <ActivityGrid v-else :days="days" />
              <p class="aso-foot">
                <template v-if="loading">
                  <Skeleton :width="200" :height="10" line /><Skeleton :width="54" :height="10" line />
                </template>
                <template v-else>
                  <span class="truncate">{{ days.reduce((s, d) => s + d.count, 0) }} chats · 214 files · 38 automations</span>
                  <span class="text-(--as-muted)">Feb – Nov</span>
                </template>
              </p>
            </section>

            <!-- Recent chats -->
            <section class="aso-card col-span-2 @max-[440px]:col-span-1" aria-labelledby="aso-recent">
              <div class="flex items-center justify-between gap-2">
                <h2 id="aso-recent" class="aso-head">
                  <UIcon name="i-hugeicons-clock-01" class="aso-head-icon" />Recent chats
                </h2>
                <button v-if="!loading" type="button" class="aso-more" @click="go('Chat')">
                  6 more
                </button>
              </div>
              <ul class="aso-list">
                <li v-for="r in RECENT" :key="r.title">
                  <div v-if="loading" class="aso-row">
                    <Skeleton :width="18" :height="18" :radius="6" /><Skeleton width="60%" :height="10" line /><Skeleton :width="50" :height="8" class="ml-auto" />
                  </div>
                  <button v-else type="button" class="aso-row" @click="go('Chat')">
                    <span class="aso-mark"><UIcon name="i-hugeicons-bubble-chat" class="size-3" /></span>
                    <span class="aso-title truncate" :title="r.title">{{ r.title }}</span>
                    <span class="aso-meta">{{ r.meta }}</span>
                  </button>
                </li>
              </ul>
            </section>

            <!-- Usage -->
            <section class="aso-card" aria-labelledby="aso-usage">
              <h2 id="aso-usage" class="aso-head">
                <UIcon name="i-hugeicons-dashboard-speed-02" class="aso-head-icon" />Usage
              </h2>
              <template v-if="loading">
                <Skeleton :width="110" :height="14" class="mt-[19px]" />
                <Skeleton :height="4" :radius="2" class="mt-2.5" />
                <Skeleton :width="70" :height="8" line />
              </template>
              <template v-else>
                <p class="aso-big mt-3.5">
                  {{ fmt.format(credits.used) }} <span class="text-xs text-(--as-muted)">/ {{ fmt.format(credits.limit) }} credits</span>
                </p>
                <span
                  class="aso-meter"
                  role="meter"
                  aria-label="Credits used this month"
                  aria-valuemin="0"
                  :aria-valuemax="credits.limit"
                  :aria-valuenow="credits.used"
                  :aria-valuetext="`${fmt.format(credits.used)} of ${fmt.format(credits.limit)} credits${over ? ', over the limit' : ''}`"
                >
                  <i :style="{ width: `${Math.min(100, (credits.used / credits.limit) * 100)}%` }" :data-over="over || undefined" />
                </span>
                <p class="m-0 text-[11.5px]/4 text-(--as-muted)">
                  {{ over ? 'Over the limit · resets Dec 1' : 'Resets Dec 1' }}
                </p>
              </template>
            </section>

            <!-- Files -->
            <section class="aso-card col-span-2 @max-[440px]:col-span-1" aria-labelledby="aso-files">
              <div class="flex items-center justify-between gap-2">
                <h2 id="aso-files" class="aso-head">
                  <UIcon name="i-hugeicons-file-02" class="aso-head-icon" />Files made for you
                </h2>
                <button v-if="!loading" type="button" class="aso-more" @click="go('Folders')">
                  11 more
                </button>
              </div>
              <ul class="aso-list">
                <li v-for="f in FILES" :key="f.title">
                  <div v-if="loading" class="aso-row">
                    <Skeleton :width="18" :height="18" :radius="6" /><Skeleton width="45%" :height="10" line /><Skeleton :width="44" :height="8" class="ml-auto" />
                  </div>
                  <button v-else type="button" class="aso-row" :title="`${f.title} · ${f.project}`" @click="go('Folders')">
                    <span class="aso-mark" :style="{ color: fileColor(f.title) }"><UIcon :name="FILE_ICON[fileKind(f.title)]" class="size-3" /></span>
                    <span class="aso-title flex min-w-0"><span class="truncate">{{ split(f.title)[0] }}</span>{{ split(f.title)[1] }}</span>
                    <span class="aso-meta">{{ f.meta }}</span>
                  </button>
                </li>
              </ul>
            </section>

            <!-- This month -->
            <section class="aso-card" aria-labelledby="aso-month">
              <h2 id="aso-month" class="aso-head">
                <UIcon name="i-hugeicons-calendar-01" class="aso-head-icon" />This month
              </h2>
              <dl class="m-0 mt-auto grid grid-cols-2 gap-2">
                <div v-for="s in [{ label: 'Chats', value: 36, delta: 12 }, { label: 'Files made', value: 14, delta: -3 }]" :key="s.label">
                  <dt class="truncate text-[11.5px]/4 text-(--as-muted)" :title="s.label">
                    {{ s.label }}
                  </dt>
                  <dd class="m-0 mt-0.5 flex items-baseline gap-x-1.5">
                    <Skeleton v-if="loading" :width="44" :height="14" line="24px" />
                    <template v-else>
                      <span class="aso-big">{{ s.value }}</span>
                      <span class="aso-delta" :data-dir="s.delta > 0 ? 'up' : 'down'" :aria-label="`${s.delta > 0 ? '+' : '−'}${Math.abs(s.delta)} on last month`">{{ s.delta > 0 ? '+' : '−' }}{{ Math.abs(s.delta) }}</span>
                    </template>
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </template>
    </ChatStart>
  </AppShell>
</template>

<style>
.aso-brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 22px;
  font-weight: 600;
  line-height: 28px;
  letter-spacing: -0.44px;
}
.aso-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--as-line);
  border-radius: 12px;
  background: var(--as-main);
}
.aso-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}
.aso-head-icon {
  width: 14px;
  height: 14px;
  color: var(--as-muted);
}
.aso-foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin: 0;
  color: var(--as-text);
  font-size: 11.5px;
  line-height: 16px;
}
.aso-more {
  margin: -2px -6px -2px 0;
  padding: 2px 6px;
  border-radius: 6px;
  color: var(--as-text);
  font-size: 11.5px;
  line-height: 16px;
}
.aso-more:hover {
  background: var(--as-chip);
  color: var(--as-ink);
}
.aso-list {
  display: grid;
  gap: 2px;
  margin: 0 -6px;
  padding: 0;
  list-style: none;
}
.aso-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 24px;
  padding: 3px 6px;
  border-radius: 8px;
  text-align: left;
}
button.aso-row:hover {
  background: var(--as-hover);
}
.aso-mark {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 6px;
  background: var(--as-chip);
  color: var(--as-muted);
}
.aso-title {
  flex: 1;
  color: var(--as-ink);
  font-size: 12.5px;
  line-height: 18px;
}
.aso-meta {
  flex-shrink: 0;
  margin-left: auto;
  color: var(--as-muted);
  font-size: 11px;
  line-height: 15px;
}
.aso-big {
  color: var(--as-ink);
  font-size: 18px;
  font-weight: 500;
  line-height: 24px;
  letter-spacing: -0.18px;
}
.aso-meter {
  display: block;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--as-chip);
}
.aso-meter i {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: #0190fe;
}
.aso-meter i[data-over] {
  background: #c4320a;
}
.aso-delta {
  font-size: 11px;
  line-height: 16px;
}
.aso-delta[data-dir="up"] { color: #1e8a4f; }
.aso-delta[data-dir="down"] { color: #c4320a; }
:where(.dark, [data-theme="dark"]) .aso-delta[data-dir="up"] { color: #5fc88a; }
:where(.dark, [data-theme="dark"]) .aso-delta[data-dir="down"] { color: #ff8a7a; }
</style>
