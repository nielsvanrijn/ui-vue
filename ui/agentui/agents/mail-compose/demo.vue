<script lang="ts">
import type { MailModel, MailPerson, MailSegment } from './MailCompose.vue'
import { man32, man46, man75, woman26, woman44, woman65 } from '../../portraits'

const lena: MailPerson = { id: 'lena', name: 'Lena Hoffmann', email: 'lena@relaylabs.io', avatar: woman44 }
const to: MailPerson[] = [
  { id: 'noah', name: 'Noah Bennett', email: 'noah@northwind.io', avatar: man32 },
  { id: 'mara', name: 'Mara Lindqvist', email: 'mara@fjord.ai', avatar: woman26 },
]
const contacts: MailPerson[] = [
  { id: 'sofia', name: 'Sofia Marino', email: 'sofia@northwind.io', avatar: woman65 },
  { id: 'theo', name: 'Theo Laurent', email: 'theo.laurent@fjord.ai', avatar: man46 },
  { id: 'jonas', name: 'Jonas Weber', email: 'jonas@kiteworks.dev', avatar: man75 },
  { id: 'priya', name: 'Priya Raman', email: 'priya.raman@lumen.so' },
  { id: 'elias', name: 'Elias Brandt', email: 'elias@harborlabs.com' },
]
const models: MailModel[] = [
  { name: 'Opus 5.5', logo: 'i-logos-claude-icon' },
  { name: 'Sonnet 5.5', logo: 'i-logos-claude-icon' },
  { name: 'Haiku 5.5', logo: 'i-logos-claude-icon' },
]
const lines: MailSegment[][] = [
  ['Dear ', { variable: 'prospect first name', tone: 'purple' }, ','],
  [],
  ['I noticed ', { variable: 'prospect company name', tone: 'pink' }, ' just launched its agent platform.'],
  ['Worth a quick chat? Pick a time here ', { chip: 'Lena – Call Intro', icon: 'i-selfhst-cal-com', href: 'https://cal.com' }],
  [],
  ['Best regards,'],
  ['Lena'],
]
// The draft rests this long before the agent writes it again
const REST = 4600
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import MailCompose from './MailCompose.vue'

const writing = ref(true)
const touched = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function again() {
  writing.value = false
  nextTick(() => { writing.value = true })
}
function onWritten() {
  writing.value = false
  clearTimeout(timer)
  if (!touched.value) timer = setTimeout(again, REST)
}
// Once someone clicks or types in the card, the loop stops
function takeOver() {
  touched.value = true
  clearTimeout(timer)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-[560px]" @pointerdown="takeOver" @keydown="takeOver">
    <MailCompose
      :from="lena"
      :to="to"
      :contacts="contacts"
      subject="Quick intro – 15 minutes next week?"
      :lines="lines"
      :writing="writing"
      :agent="{ id: 'outreach-writer', name: 'Outreach writer' }"
      activity="Writing the intro…"
      :model="models[0]"
      :models="models"
      @written="onWritten"
      @draft="again"
    />
  </div>
</template>
