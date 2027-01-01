<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import Sunburst from './Sunburst.vue'
import type { SunburstNode } from './burst'

/** Hours per month: section, room, activity, hours in May and in June */
const HOURS: [section: string, room: string, activity: string, may: number, june: number][] = [
  ['Studio', 'Filming', 'Interviews', 148, 176],
  ['Studio', 'Filming', 'Product shots', 61, 78],
  ['Studio', 'Filming', 'Cutaways', 39, 42],
  ['Studio', 'Sound', 'Voice-over', 58, 64],
  ['Studio', 'Sound', 'Foley', 17, 21],
  ['Studio', 'Light', 'Set building', 31, 36],
  ['Studio', 'Light', 'Testing', 44, 68],
  ['Editing', 'Rough cut', 'Long films', 236, 224],
  ['Editing', 'Rough cut', 'Shorts', 67, 73],
  ['Editing', 'Colour', 'Grading', 52, 65],
  ['Editing', 'Colour', 'Matching', 24, 29],
  ['Editing', 'Mixing', 'Music', 49, 53],
  ['Editing', 'Mixing', 'Dialogue', 33, 36],
  ['Animation', 'Motion', 'Explainers', 287, 372],
  ['Animation', 'Motion', 'Titles', 58, 70],
  ['Animation', 'Drawing', 'Storyboards', 93, 124],
  ['Animation', 'Drawing', 'Icons', 34, 38],
  ['Planning', 'Travel', 'Scouting', 38, 62],
  ['Planning', 'Travel', 'Permits', 7, 9],
  ['Planning', 'Script', 'Reviews', 12, 11],
  ['Planning', 'Script', 'Writing', 30, 39],
  ['Planning', 'Cast', 'Auditions', 41, 48],
  ['Archive', 'Backups', 'Tapes', 52, 56],
  ['Archive', 'Backups', 'Labels', 8, 10],
  ['Archive', 'Rights', 'Clearance', 13, 17],
]
function tree(month: 'may' | 'june'): SunburstNode {
  const root: SunburstNode & { children: SunburstNode[] } = { id: 'all', label: 'All work', children: [] }
  for (const [section, room, activity, may, june] of HOURS) {
    let at = root
    for (const label of [section, room]) {
      const id = `${at.id}/${label}`
      let next = at.children.find(c => c.id === id)
      if (!next) at.children.push(next = { id, label, children: [] })
      at = next as typeof root
    }
    at.children.push({ id: `${at.id}/${activity}`, label: activity, value: month === 'may' ? may : june })
  }
  return root
}
const MONTHS = { may: tree('may'), june: tree('june') }

const month = ref('june')
const name = computed(() => month.value === 'june' ? 'June 2026' : 'May 2026')
const hours = (v: number) => `${v.toLocaleString('en-US')} h`
</script>

<template>
  <section class="mx-auto grid w-full max-w-163.5 gap-4 rounded-3xl bg-default px-4 py-4.5 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex items-center justify-between gap-3">
      <div class="grid gap-0.5">
        <h3 class="text-sm/[15.4px] font-medium tracking-[-0.42px] text-highlighted">
          Studio hours
        </h3>
        <p class="text-[13px]/[18.85px] text-muted">
          {{ name }}
        </p>
      </div>
      <DemoSegments v-model="month" label="Month" :options="[{ value: 'may', label: 'May' }, { value: 'june', label: 'Jun' }]" />
    </div>
    <Sunburst :data="month === 'june' ? MONTHS.june : MONTHS.may" :label="`Studio hours, ${name}`" :format-value="hours" />
  </section>
</template>
