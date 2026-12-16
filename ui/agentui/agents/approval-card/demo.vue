<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ApprovalCard, { type ApprovalStatus } from './ApprovalCard.vue'

const status = ref<ApprovalStatus>('pending')
const card = ref<InstanceType<typeof ApprovalCard>>()
const touched = ref(false)
const people = [
  { initial: 'M', class: 'bg-[#ede4f7] dark:bg-[#442b5a]' },
  { initial: 'J', class: 'bg-[#e2eef7] dark:bg-[#283f53]' },
  { initial: 'S', class: 'bg-[#f6eadc] dark:bg-[#503c26]' },
  { initial: 'A', class: 'bg-[#e2f1e8] dark:bg-[#254d37]' },
]

const send = () => new Promise(resolve => setTimeout(resolve, 700))

// Approves, rests, asks again – until someone takes over
let timer: ReturnType<typeof setTimeout> | undefined
function loop() {
  timer = setTimeout(async () => {
    if (touched.value) return
    // A visible press, so the scripted approval reads like a click
    const btn = (card.value?.$el as HTMLElement | undefined)?.querySelector('.apc-primary')
    btn?.classList.add('apc-press')
    await new Promise(r => setTimeout(r, 140))
    btn?.classList.remove('apc-press')
    await card.value?.approve()
    timer = setTimeout(() => {
      if (touched.value) return
      status.value = 'pending'
      loop()
    }, 3100)
  }, 2700)
}
onMounted(loop)
onBeforeUnmount(() => clearTimeout(timer))
function takeOver() {
  touched.value = true
  clearTimeout(timer)
}
</script>

<template>
  <div class="mx-auto grid w-full max-w-[420px] gap-3.5 py-8" @pointerdown="takeOver" @keydown="takeOver">
    <div class="flex items-start gap-2.5">
      <span class="mt-[3px] grid size-6.5 shrink-0 place-items-center rounded-full bg-[#171717] text-white dark:bg-[#ededed] dark:text-[#161618]">
        <svg viewBox="0 0 16 16" class="size-[13px]" fill="currentColor" aria-hidden="true"><path d="M8 1c.5 3.6 1.9 5.4 5.5 6-3.6.6-5 2.4-5.5 6-.5-3.6-1.9-5.4-5.5-6 3.6-.6 5-2.4 5.5-6Z" /></svg>
      </span>
      <p class="m-0 rounded-[6px_18px_18px_18px] bg-[#f0f0f0] px-[13px] py-2 text-sm/[1.45] text-[#171717] dark:bg-[#262628] dark:text-[#ededed]">
        I drafted the October newsletter. Ready to send?
      </p>
    </div>

    <ApprovalCard
      ref="card"
      v-model:status="status"
      title="Send campaign email"
      description="October product update · Newsletter"
      risk="medium"
      icon="i-lucide-mail"
      actions="card"
      :details="[
        { label: 'Subject', value: 'What\'s new in October' },
        { label: 'Send', value: 'Today, 9:00 AM' },
      ]"
      :on-approve="send"
    >
      <div class="flex items-center gap-2.5">
        <div class="flex -space-x-1.5">
          <span v-for="p in people" :key="p.initial" class="grid size-6 place-items-center rounded-full text-[10.5px] font-semibold tracking-normal text-[#3d3d3d] ring-2 ring-[#fafafa] dark:text-[#ededed] dark:ring-[#1f1f22]" :class="p.class">{{ p.initial }}</span>
        </div>
        <span class="flex min-w-0 gap-1.5">
          <span class="truncate text-(--apc-fg)">Mia, Jonas, Sara, Alex</span>
          <span class="shrink-0 text-[#8a8a8a] dark:text-[#7c7c7c]">+38 more</span>
        </span>
      </div>
    </ApprovalCard>

    <div v-if="touched && status !== 'pending'" class="flex justify-center">
      <UButton label="Ask again" icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" size="sm" @click="status = 'pending'" />
    </div>
  </div>
</template>
