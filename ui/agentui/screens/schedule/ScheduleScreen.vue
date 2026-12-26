<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser } from '../app-shell/shell'
import type { ScheduleCalendar, ScheduleEvent } from './data'

export const SCHEDULE_NAV: ShellNavItem[] = [
  { label: 'Dashboard', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 4 },
  { label: 'Notifications', icon: 'i-hugeicons-notification-03' },
  { label: 'Schedule', icon: 'i-hugeicons-calendar-03' },
  { label: 'Customers', icon: 'i-hugeicons-user-group' },
]

export const SCHEDULE_GROUPS: ShellGroup[] = [{
  label: 'Spaces',
  items: [
    { label: 'Product design', icon: 'i-hugeicons-folder-01' },
    { label: 'Hiring', icon: 'i-hugeicons-briefcase-01' },
    { label: 'Sales workflow', icon: 'i-hugeicons-check-list' },
  ],
}]

export interface ScheduleScreenProps {
  workspace?: string
  user?: ShellUser
  /** Every meeting; the sample week around `today` when left out */
  events?: ScheduleEvent[]
  /** The calendars in the filter, one per tone */
  calendars?: ScheduleCalendar[]
  /** Today as YYYY-MM-DD – Wednesday of the current week by default */
  today?: string
  /** Minutes after midnight for now – what's up next starts from it */
  now?: number
  loading?: boolean
  empty?: boolean
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import Calendar from '../../data-display/calendar/Calendar.vue'
import CalendarMini from '../../data-display/calendar/CalendarMini.vue'
import { MONTHS, WEEKDAYS, addDays, clock, dayKey, initials, minutes, parseDay, weekStart } from '../../data-display/calendar/calendar'
import type { CalendarEvent, CalendarView } from '../../data-display/calendar/calendar'
import Dialog from '../../feedback/dialog/Dialog.vue'
import FilterMenu from '../../inputs/filter-menu/FilterMenu.vue'
import type { FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import Button from '../../buttons/button/Button.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { DEFAULT_CALENDARS, sampleEvents, sampleToday } from './data'
import type { Reply } from './data'

const props = withDefaults(defineProps<ScheduleScreenProps>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  events: undefined,
  calendars: () => DEFAULT_CALENDARS,
  today: undefined,
  now: 680,
})
const emit = defineEmits<{ navigate: [label: string], newMeeting: [] }>()

const active = ref('Schedule')
const todayKey = computed(() => props.today ?? sampleToday())
const all = computed(() => props.empty ? [] : props.events ?? sampleEvents(todayKey.value))

// Search and the calendar filter
const query = ref('')
const filter = ref<FilterValue>({})
const toneName = computed(() => Object.fromEntries(props.calendars.map(c => [c.tone, c.name])))
const filterGroups = computed(() => [{
  id: 'calendar',
  label: 'Calendar',
  options: props.calendars.map(c => ({ id: c.tone, label: c.name, color: `var(--sdl-${c.tone})` })),
}])
const picked = computed(() => filter.value.calendar ?? [])
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return all.value.filter(e =>
    (!picked.value.length || picked.value.includes(e.tone ?? 'blue'))
    && (!q || e.title.toLowerCase().includes(q) || e.people?.some(p => p.name.toLowerCase().includes(q))))
})

// Calendar state
const date = ref(todayKey.value)
const view = ref<CalendarView>('week')
watch(todayKey, (k) => { date.value = k })
const nowStamp = computed(() => `${todayKey.value}T${String(Math.floor(props.now / 60)).padStart(2, '0')}:${String(props.now % 60).padStart(2, '0')}`)
const isToday = computed(() => view.value === 'day' && date.value === todayKey.value)
const isThisWeek = computed(() => view.value === 'week' && dayKey(weekStart(parseDay(date.value))) === dayKey(weekStart(parseDay(todayKey.value))))
const short = (d: Date) => `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`
const rangeLabel = computed(() => {
  const d = parseDay(date.value)
  if (view.value === 'day') return `${WEEKDAYS[(d.getDay() + 6) % 7]!.slice(0, 3)}, ${short(d)}, ${d.getFullYear()}`
  const a = weekStart(d)
  const b = addDays(a, 4)
  return `${short(a)} – ${short(b)}, ${b.getFullYear()}`
})
function goToday() {
  date.value = todayKey.value
  view.value = 'day'
}
function goWeek() {
  date.value = todayKey.value
  view.value = 'week'
}

// The range popover's month
const rangeOpen = ref(false)
const month = ref({ y: 0, m: 0 })
watch(rangeOpen, (o) => {
  if (!o) return
  const d = parseDay(date.value)
  month.value = { y: d.getFullYear(), m: d.getMonth() }
})
function monthStep(n: number) {
  const d = new Date(month.value.y, month.value.m + n, 1)
  month.value = { y: d.getFullYear(), m: d.getMonth() }
}
const perDay = computed(() => {
  const map = new Map<string, number>()
  for (const e of shown.value) map.set(e.start.slice(0, 10), (map.get(e.start.slice(0, 10)) ?? 0) + 1)
  return map
})
function pickDay(k: string) {
  date.value = k
  rangeOpen.value = false
}

// Up next: what hasn't ended yet, from now on
function startsIn(e: ScheduleEvent) {
  const day = e.start.slice(0, 10)
  const from = minutes(e.start)
  const to = minutes(e.end)
  const dd = Math.round((parseDay(day).getTime() - parseDay(todayKey.value).getTime()) / 864e5)
  if (dd === 0) {
    if (to <= props.now) return 'Ended'
    if (from <= props.now) return 'Now'
    const left = from - props.now
    const h = Math.floor(left / 60)
    return h ? `In ${h} h ${left % 60} min` : `In ${left} min`
  }
  if (dd === 1) return 'Tomorrow'
  if (dd === -1) return 'Yesterday'
  return WEEKDAYS[(parseDay(day).getDay() + 6) % 7]!
}
const upNext = computed(() => shown.value
  .filter((e) => {
    const day = e.start.slice(0, 10)
    return day > todayKey.value || (day === todayKey.value && minutes(e.end) > props.now)
  })
  .sort((a, b) => a.start.localeCompare(b.start))
  .slice(0, 8))
const todayLabel = computed(() => {
  const d = parseDay(todayKey.value)
  return `${WEEKDAYS[(d.getDay() + 6) % 7]}, ${short(d)}`
})
const timeOf = (e: ScheduleEvent) => `${clock(minutes(e.start))} – ${clock(minutes(e.end))}`

const rail = useTemplateRef<HTMLElement>('rail')
const atStart = ref(true)
const atEnd = ref(false)
function measure() {
  const el = rail.value
  if (!el) return
  atStart.value = el.scrollLeft <= 1
  atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
}
function slide(n: 1 | -1) {
  const el = rail.value
  if (!el) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollBy({ left: n * (el.clientWidth + 12), behavior: reduce ? 'auto' : 'smooth' })
}
let ro: ResizeObserver | undefined
onMounted(() => {
  measure()
  ro = new ResizeObserver(measure)
  if (rail.value) ro.observe(rail.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(upNext, () => nextTick(measure))

// The meeting window
const openId = ref<string | null>(null)
const meeting = computed(() => all.value.find(e => e.id === openId.value))
let returnFocus: HTMLElement | null = null
function openMeeting(id: string) {
  returnFocus = document.activeElement as HTMLElement | null
  openId.value = id
}
function onCalendarClick(e: CalendarEvent) {
  openMeeting(e.id)
}
watch(openId, (id) => {
  if (id === null) nextTick(() => returnFocus?.focus?.())
})
function length(e: ScheduleEvent) {
  const n = minutes(e.end) - minutes(e.start)
  const h = Math.floor(n / 60)
  return h ? `${h} h${n % 60 ? ` ${n % 60} min` : ''}` : `${n} min`
}
function going(e: ScheduleEvent) {
  const p = e.people ?? []
  if (!p.length) return '—'
  return `${p.filter(x => x.reply === 'yes').length} of ${p.length}`
}
const REPLY_LABEL: Record<Reply, string> = { yes: 'Going', no: 'Not going', maybe: 'Maybe', waiting: 'No reply' }
const longDate = (k: string) => {
  const d = parseDay(k)
  return `${WEEKDAYS[(d.getDay() + 6) % 7]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`
}
</script>

<template>
  <div class="sdl-root as-vars relative h-full w-full">
    <AppShell
      :active="active"
      :workspace="workspace"
      :user="user"
      :nav="SCHEDULE_NAV"
      :groups="SCHEDULE_GROUPS"
      :side-cards="false"
      @navigate="active = $event; emit('navigate', $event)"
    >
      <div class="sdl">
        <header class="sdl-head">
          <h1>Schedule</h1>
          <Button icon="i-hugeicons-calendar-add-01" aria-label="New meeting" :disabled="loading" @click="emit('newMeeting')"><span class="sdl-new-label">New meeting</span></Button>
        </header>

        <div class="sdl-in">
          <section class="sdl-sec" aria-labelledby="sdl-next">
            <div class="sdl-sec-head">
              <h2 id="sdl-next" class="sdl-label">Up next <span v-if="!loading">{{ todayLabel }}</span></h2>
              <span v-if="!loading && upNext.length > 4" class="sdl-slide">
                <button type="button" class="sdl-slide-btn" aria-label="Earlier meetings" :disabled="atStart" @click="slide(-1)"><UIcon name="i-hugeicons-arrow-left-01" class="size-3.5" /></button>
                <button type="button" class="sdl-slide-btn" aria-label="Later meetings" :disabled="atEnd" @click="slide(1)"><UIcon name="i-hugeicons-arrow-right-01" class="size-3.5" /></button>
              </span>
            </div>
            <ul v-if="loading" class="sdl-next" aria-hidden="true">
              <li v-for="i in 4" :key="i" class="sdl-up sdl-up--sk">
                <Skeleton :width="140" :height="8" radius="4px" />
                <Skeleton :width="90" :height="7" radius="4px" />
                <Skeleton :width="120" :height="7" radius="4px" />
              </li>
            </ul>
            <p v-else-if="!upNext.length" class="sdl-none">
              <UIcon name="i-hugeicons-calendar-03" class="size-4" />{{ all.length ? 'Nothing else coming up' : 'Nothing on your calendar yet' }}
            </p>
            <ul v-else ref="rail" class="sdl-next" @scroll.passive="measure">
              <li v-for="e in upNext" :key="e.id" class="sdl-up" :class="`cal-t-${e.tone ?? 'blue'}`">
                <button
                  type="button"
                  class="sdl-up-open"
                  aria-haspopup="dialog"
                  :aria-label="`${e.title}, ${timeOf(e)}, ${startsIn(e)}`"
                  @click="openMeeting(e.id)"
                />
                <span class="sdl-up-top">
                  <span class="sdl-up-title" dir="auto">{{ e.title }}</span>
                  <span class="sdl-badge" :data-live="startsIn(e) === 'Now' || undefined">{{ startsIn(e) }}</span>
                </span>
                <span class="sdl-up-time"><bdi dir="ltr">{{ timeOf(e) }}</bdi></span>
                <span class="sdl-up-foot">
                  <a v-if="e.link" :href="e.link.href" target="_blank" rel="noopener" class="sdl-up-link">
                    <UIcon v-if="typeof e.link.icon === 'string'" :name="e.link.icon" class="size-3.5 shrink-0" />
                    <component :is="e.link.icon" v-else-if="e.link.icon" class="size-3.5 shrink-0" />
                    <span>{{ e.link.label ?? 'Join' }}</span>
                  </a>
                  <span v-if="e.people?.length" class="sdl-faces" :aria-label="e.people.map(p => p.name).join(', ')" role="img">
                    <template v-for="p in e.people.slice(0, e.people.length > 4 ? 3 : 4)" :key="p.name">
                      <img v-if="p.avatar" :src="p.avatar" alt="" :title="p.name" class="sdl-face">
                      <span v-else class="sdl-face" :title="p.name">{{ initials(p.name) }}</span>
                    </template>
                    <span v-if="e.people.length > 4" class="sdl-face">+{{ e.people.length - 3 }}</span>
                  </span>
                </span>
              </li>
            </ul>
          </section>

          <section class="sdl-sec" aria-label="Calendar">
            <div class="sdl-tools">
              <TextField v-model="query" size="sm" type="search" placeholder="Search" aria-label="Search" class="sdl-search">
                <template #prefix><UIcon name="i-hugeicons-search-01" class="size-4" /></template>
              </TextField>
              <div class="sdl-range" role="group" aria-label="Range">
                <button type="button" class="sdl-chip" :aria-pressed="isToday" @click="goToday">Today</button>
                <button type="button" class="sdl-chip" :aria-pressed="isThisWeek" @click="goWeek">This week</button>
                <UPopover v-model:open="rangeOpen" :content="{ align: 'start', sideOffset: 6 }" :ui="{ content: 'as-vars sdl-pop sdl-pop-in' }">
                  <button type="button" class="sdl-chip sdl-chip--date" :aria-label="`${rangeLabel} – pick a ${view === 'day' ? 'day' : 'week'}`">
                    <UIcon name="i-hugeicons-calendar-03" class="size-3.5 text-(--as-muted)" />
                    <span>{{ rangeLabel }}</span>
                    <UIcon name="i-hugeicons-arrow-down-01" class="size-3 text-(--as-muted)" />
                  </button>
                  <template #content>
                    <div class="sdl-month">
                      <div class="sdl-month-head">
                        <button type="button" class="sdl-slide-btn" aria-label="Previous month" @click="monthStep(-1)"><UIcon name="i-hugeicons-arrow-left-01" class="size-3.5" /></button>
                        <span>{{ MONTHS[month.m] }} {{ month.y }}</span>
                        <button type="button" class="sdl-slide-btn" aria-label="Next month" @click="monthStep(1)"><UIcon name="i-hugeicons-arrow-right-01" class="size-3.5" /></button>
                      </div>
                      <div class="cal">
                        <CalendarMini :year="month.y" :month="month.m" :today="todayKey" :selected="date" :count="k => perDay.get(k) ?? 0" @pick="pickDay" />
                      </div>
                      <button type="button" class="sdl-month-today" @click="pickDay(todayKey)">Today</button>
                    </div>
                  </template>
                </UPopover>
              </div>
              <UPopover :content="{ align: 'end', sideOffset: 6 }" :ui="{ content: 'as-vars sdl-root sdl-pop-in bg-transparent shadow-none ring-0' }">
                <button type="button" class="sdl-filter">
                  <UIcon name="i-hugeicons-filter" class="size-[15px] text-(--as-muted)" />
                  {{ picked.length ? `Filter · ${picked.length}` : 'Filter' }}
                  <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
                </button>
                <template #content>
                  <FilterMenu v-model="filter" :groups="filterGroups" title="Filter" :hints="false" />
                </template>
              </UPopover>
            </div>

            <div v-if="loading" class="sdl-cal-sk" aria-hidden="true">
              <Skeleton v-for="w in [220, 160, 190, 140, 200]" :key="w" :width="w" :height="8" radius="4px" />
            </div>
            <Calendar
              v-else
              v-model:date="date"
              v-model:view="view"
              class="sdl-cal"
              :events="shown"
              :days="5"
              :start-hour="8"
              :end-hour="18"
              :today="nowStamp"
              :bar="false"
              :height="640"
              detailed
              :on-event-click="onCalendarClick"
            />
          </section>
        </div>
      </div>
    </AppShell>

    <Dialog
      :open="!!meeting"
      contained
      :width="640"
      :title="meeting?.title"
      class="sdl-dialog"
      @update:open="(o: boolean) => { if (!o) openId = null }"
    >
      <template v-if="meeting" #description>
        {{ longDate(meeting.start.slice(0, 10)) }} · <bdi dir="ltr">{{ timeOf(meeting) }}</bdi>
      </template>
      <div v-if="meeting" class="sdl-meet" :class="`cal-t-${meeting.tone ?? 'blue'}`">
        <dl class="sdl-facts">
          <div><dt>Starts</dt><dd :data-live="startsIn(meeting) === 'Now' || undefined">{{ startsIn(meeting) }}</dd></div>
          <div><dt>Length</dt><dd>{{ length(meeting) }}</dd></div>
          <div><dt>Going</dt><dd>{{ going(meeting) }}</dd></div>
          <div><dt>Calendar</dt><dd><i aria-hidden="true" />{{ toneName[meeting.tone ?? 'blue'] ?? 'Calendar' }}</dd></div>
        </dl>
        <div v-if="meeting.people?.length || meeting.agenda?.length || meeting.notes" class="sdl-cols">
          <section v-if="meeting.people?.length" class="sdl-msec" aria-label="People">
            <h3 class="sdl-label">People <span>{{ meeting.people.length }}</span></h3>
            <ul class="sdl-people">
              <li v-for="p in meeting.people" :key="p.name">
                <img v-if="p.avatar" :src="p.avatar" alt="" class="sdl-face sdl-face--sm">
                <span v-else class="sdl-face sdl-face--sm">{{ initials(p.name) }}</span>
                <span class="sdl-pname" dir="auto" :title="p.role ? `${p.name} · ${p.role}` : p.name">{{ p.name }}<span v-if="p.role"> · {{ p.role }}</span></span>
                <span v-if="p.reply" class="sdl-reply" :data-reply="p.reply">{{ REPLY_LABEL[p.reply] }}</span>
              </li>
            </ul>
          </section>
          <div class="sdl-side">
            <section v-if="meeting.agenda?.length" class="sdl-msec" aria-label="Agenda">
              <h3 class="sdl-label">Agenda</h3>
              <ol class="sdl-agenda">
                <li v-for="(a, i) in meeting.agenda" :key="i" dir="auto"><span aria-hidden="true">{{ i + 1 }}</span>{{ a }}</li>
              </ol>
            </section>
            <section v-if="meeting.notes" class="sdl-msec" aria-label="Notes">
              <h3 class="sdl-label">Notes</h3>
              <p class="sdl-notes" dir="auto">{{ meeting.notes }}</p>
            </section>
          </div>
        </div>
      </div>
      <template v-if="meeting?.link" #footer>
        <a :href="meeting.link.href" target="_blank" rel="noopener" class="sdl-join">
          <UIcon v-if="typeof meeting.link.icon === 'string'" :name="meeting.link.icon" class="size-4" />
          <component :is="meeting.link.icon" v-else-if="meeting.link.icon" class="size-4" />
          {{ meeting.link.label ?? 'Join' }}
        </a>
      </template>
    </Dialog>
  </div>
</template>

<style>
.sdl-root {
  --sdl-blue: #0190fe;
  --sdl-violet: #7c5cf0;
  --sdl-orange: #f07324;
  --sdl-teal: #13b3a0;
  --sdl-red: #e53e58;
  --sdl-gray: rgb(0 0 0 / 0.35);
  --sdl-up-a: 3%;
  --sdl-up-hover-a: 5%;
}
:where(.dark, [data-theme="dark"]) .sdl-root {
  --sdl-blue: #3ba6ff;
  --sdl-violet: #a58bff;
  --sdl-orange: #ff7a30;
  --sdl-teal: #2ccbb7;
  --sdl-red: #ff5a74;
  --sdl-gray: rgb(255 255 255 / 0.4);
  --sdl-up-a: 6%;
  --sdl-up-hover-a: 8%;
}
.sdl {
  display: flex;
  min-height: 100%;
  flex-direction: column;
  container: sdl / inline-size;
}
.sdl-head {
  position: sticky;
  top: 0;
  z-index: 25;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 12px 0 20px;
  background: var(--as-main);
}
/* Shadow under the sticky head that fades in over the first 24px of scroll */
.sdl-head::after {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  height: 20px;
  background: linear-gradient(var(--as-main), transparent);
  content: "";
  opacity: 0;
  pointer-events: none;
}
@supports (animation-timeline: scroll()) {
  .sdl-head::after {
    animation: sdl-head-fade linear both;
    animation-timeline: scroll();
    animation-range: 0 24px;
  }
}
.sdl-head h1 {
  color: var(--as-ink);
  font-weight: 500;
  line-height: 20px;
}
.sdl-in {
  display: grid;
  gap: 28px;
  padding: 8px 24px 48px;
}
.sdl-sec {
  display: grid;
  min-width: 0;
  gap: 10px;
}
.sdl-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
}
.sdl-label {
  display: flex;
  gap: 6px;
  color: var(--as-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}
.sdl-label span {
  color: color-mix(in srgb, var(--as-strong) 34%, transparent);
  font-weight: 400;
}
.sdl-slide {
  display: flex;
  gap: 2px;
}
.sdl-slide-btn {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 6px;
  color: var(--as-muted);
}
.sdl-slide-btn:hover:not(:disabled) {
  background: var(--as-chip);
  color: var(--as-ink);
}
.sdl-slide-btn:disabled {
  opacity: 0.35;
}
.sdl-next {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}
.sdl-up {
  position: relative;
  display: grid;
  flex: 0 0 calc((100% - 36px) / 4);
  min-width: 0;
  gap: 4px;
  padding: 14px 16px;
  --sdl-up-bg: color-mix(in srgb, var(--as-strong) var(--sdl-up-a), var(--as-main));
  border-radius: 14px;
  background: var(--sdl-up-bg);
  scroll-snap-align: start;
  transition: background-color 160ms;
}
.sdl-up:hover {
  --sdl-up-bg: color-mix(in srgb, var(--as-strong) var(--sdl-up-hover-a), var(--as-main));
}
.sdl-up .sdl-face {
  box-shadow: 0 0 0 2px var(--sdl-up-bg);
  transition: box-shadow 160ms;
}
.sdl-up--sk {
  height: 102px;
  align-content: center;
  gap: 10px;
}
.sdl-up-open {
  position: absolute;
  inset: 0;
  border-radius: 14px;
  cursor: pointer;
}
.sdl-up-top {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  pointer-events: none;
}
.sdl-up-title {
  overflow: hidden;
  color: var(--as-ink);
  font-weight: 500;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sdl-badge {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--c-bar) 14%, var(--as-main));
  color: var(--c-fg);
  font-size: 11.5px;
  font-weight: 500;
}
.sdl-badge[data-live] {
  background: color-mix(in srgb, var(--sdl-blue) 14%, var(--as-main));
  color: var(--as-accent);
}
.sdl-badge[data-live]::before {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  content: "";
  animation: sdl-pulse 1.6s ease-in-out infinite;
}
.sdl-up-time {
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
  pointer-events: none;
}
.sdl-up-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 22px;
  margin-top: 6px;
}
.sdl-up-link {
  position: relative;
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  border-radius: 5px;
  color: var(--as-ink);
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
}
.sdl-up-link span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sdl-up-link:hover span {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.sdl-faces {
  display: flex;
  flex-shrink: 0;
  padding-left: 4px;
  pointer-events: none;
}
.sdl-face {
  display: grid;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  place-items: center;
  margin-left: -5px;
  border-radius: 50%;
  background: linear-gradient(var(--as-chip-hover), var(--as-chip-hover)), var(--as-main);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--as-strong) 6%, var(--as-main));
  color: var(--as-muted);
  font-size: 9.5px;
  font-weight: 600;
  object-fit: cover;
}
.sdl-face--sm {
  width: 20px;
  height: 20px;
  margin: 0;
  box-shadow: none;
  font-size: 8.5px;
}
.sdl-none {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 47px;
  padding: 0 16px;
  border-radius: 12px;
  background: linear-gradient(var(--as-chip), var(--as-chip)), var(--as-main);
  color: var(--as-muted);
}

.sdl-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.sdl-search {
  width: 220px;
}
.sdl-range {
  display: flex;
  gap: 6px;
}
.sdl-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 2px rgb(0 0 0 / 0.04);
  color: var(--as-muted);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 120ms, color 120ms;
}
.sdl-chip:hover {
  color: var(--as-ink);
}
.sdl-chip[aria-pressed="true"] {
  background: var(--as-chip);
  box-shadow: none;
  color: var(--as-ink);
}
.sdl-chip--date {
  color: var(--as-ink);
  font-variant-numeric: tabular-nums;
}
.sdl-filter {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  margin-left: auto;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-ink);
}
.sdl-pop {
  width: 254px;
  color: var(--as-text);
  font-size: 13px;
  line-height: 20px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card), 0 12px 28px -10px rgb(0 0 0 / 0.35);
}
.sdl-month {
  padding: 8px;
}
.sdl-month-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  color: var(--as-ink);
  font-weight: 500;
}
.sdl-month .cal {
  box-shadow: none;
  background: transparent;
}
.sdl-month-today {
  width: 100%;
  height: 28px;
  margin-top: 6px;
  border-radius: 7px;
  background: var(--as-chip);
  color: var(--as-ink);
  font-weight: 500;
}
.sdl-month-today:hover {
  background: var(--as-chip-hover);
}
.sdl-cal-sk {
  display: grid;
  gap: 15px;
  justify-items: start;
  padding: 22px 20px;
  border-radius: 14px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}

.sdl-meet {
  display: grid;
  gap: 20px;
}
.sdl-facts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--as-chip);
}
.sdl-facts dt {
  color: var(--as-muted);
  font-size: 11.5px;
  line-height: 16px;
}
.sdl-facts dd {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 0 0;
  color: var(--as-ink);
  font-weight: 500;
}
.sdl-facts dd[data-live] {
  color: var(--as-accent);
}
.sdl-facts i {
  width: 7px;
  height: 7px;
  border-radius: 2.5px;
  background: var(--c-bar);
}
.sdl-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px 28px;
}
.sdl-side,
.sdl-msec {
  display: grid;
  align-content: start;
  gap: 6px;
}
.sdl-side {
  gap: 20px;
}
.sdl-people {
  display: grid;
  margin: 0 -6px;
}
.sdl-people li {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 32px;
  padding: 0 6px;
}
.sdl-pname {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  color: var(--as-ink);
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sdl-pname span {
  color: var(--as-muted);
}
.sdl-reply {
  flex-shrink: 0;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
}
.sdl-reply[data-reply="yes"] {
  background: color-mix(in srgb, #2fa866 14%, var(--as-card));
  color: #1e8a4f;
}
.sdl-reply[data-reply="no"] {
  background: color-mix(in srgb, #e5484d 12%, var(--as-card));
  color: #c9343a;
}
.sdl-reply[data-reply="maybe"] {
  background: color-mix(in srgb, #e8b000 14%, var(--as-card));
  color: #9a6700;
}
:where(.dark, [data-theme="dark"]) .sdl-reply[data-reply="yes"] { color: #7dcf9f; }
:where(.dark, [data-theme="dark"]) .sdl-reply[data-reply="no"] { color: #ff8a8a; }
:where(.dark, [data-theme="dark"]) .sdl-reply[data-reply="maybe"] { color: #e6c24d; }
.sdl-agenda {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.sdl-agenda li {
  display: flex;
  gap: 9px;
  padding: 6px 0;
  color: var(--as-ink);
  line-height: 18px;
}
.sdl-agenda li span {
  display: grid;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  place-items: center;
  border-radius: 5px;
  background: color-mix(in srgb, var(--c-bar) 16%, var(--as-card));
  color: var(--c-fg);
  font-size: 10.5px;
  font-weight: 600;
}
.sdl-notes {
  margin: 0;
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.sdl-join {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  margin-left: auto;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--as-ink);
  color: var(--as-card);
  font-weight: 500;
}
.sdl-join:hover {
  background: var(--as-strong);
}

@keyframes sdl-pulse {
  50% { opacity: 0.35; }
}
/* Popovers open like the original and close at once */
.sdl-pop-in[data-state="open"] {
  animation: sdl-pop-open 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.sdl-pop-in[data-state="closed"] {
  animation: none;
}
@keyframes sdl-pop-open {
  from { opacity: 0; transform: scale(0.96) translateY(-4px); }
}
@keyframes sdl-head-fade {
  to { opacity: 1; }
}
@container sdl (max-width: 980px) {
  .sdl-up {
    flex-basis: calc((100% - 12px) / 2);
  }
}
/* Phones: the rail runs edge to edge and the next card peeks in */
@container sdl (max-width: 559px) {
  .sdl-in {
    gap: 24px;
    padding: 8px 16px 40px;
  }
  .sdl-next {
    gap: 10px;
    margin-inline: -16px;
    padding-inline: 16px;
    scroll-padding-inline: 16px;
  }
  .sdl-up {
    flex-basis: 78%;
  }
  .sdl-search {
    width: 100%;
  }
  .sdl-range {
    display: contents;
  }
  .sdl-slide {
    display: none;
  }
  .sdl-new-label {
    font-size: 0;
  }
}
.as-root[data-narrow] .sdl-head {
  padding-left: 52px;
}
/* Narrow cards wrap the title, which pushes the join link out of an hour-long card; the grid still shows the time */
@container (max-width: 159px) {
  .sdl-cal .cal-card .line-clamp-2 + p {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sdl-up { transition: none; }
  .sdl-badge[data-live] {
  background: color-mix(in srgb, var(--sdl-blue) 14%, var(--as-main));
  color: var(--as-accent);
}
.sdl-badge[data-live]::before { animation: none; }
}
</style>
