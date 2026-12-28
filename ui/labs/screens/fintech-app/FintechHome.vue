<script setup lang="ts">
import { ref } from 'vue'
import NumberTicker from '../../../agentui/motion/number-ticker/NumberTicker.vue'
import { woman26 } from '../../../agentui/portraits'
import FintechEntry from './FintechEntry.vue'
import FintechGoalScene from './FintechGoalScene.vue'
import { euro, euroShort, type Entry, type Goal, type PaymentRequest } from './data'

defineProps<{
  balance: number
  request?: PaymentRequest
  entries: Entry[]
  goal: Goal
  saved: number
  reached: boolean
}>()

const emit = defineEmits<{ send: [], request: [], pay: [], decline: [], savings: [], activity: [] }>()

const hidden = ref(false)
const FORMAT = { style: 'currency', currency: 'EUR' } as const
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="fta-top shrink-0 px-5 pt-11 pb-5 text-white">
      <div class="flex h-11 items-center gap-3">
        <img :src="woman26" alt="Mila" class="size-9 rounded-full object-cover">
        <span class="flex-1 text-[15px] font-medium">Everyday account</span>
        <button type="button" class="fta-icon -mr-2" :aria-label="hidden ? 'Show balance' : 'Hide balance'" @click="hidden = !hidden">
          <UIcon :name="hidden ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="size-5.5" />
        </button>
      </div>
      <div class="mt-3 h-14 text-[48px]/[56px] font-semibold tracking-[-0.03em] tabular-nums">
        <span v-if="hidden" aria-label="Balance hidden">€ ••••••</span>
        <NumberTicker v-else :value="balance" :format="FORMAT" locale="en" />
      </div>
      <div class="mt-5 grid grid-cols-2 gap-2.5">
        <button type="button" class="fta-act bg-white text-[#5a143b]" @click="emit('send')">
          <UIcon name="i-lucide-arrow-up-right" class="size-5" />Send
        </button>
        <button type="button" class="fta-act bg-white/16 text-white" @click="emit('request')">
          <UIcon name="i-lucide-arrow-down-left" class="size-5" />Request
        </button>
      </div>
    </header>

    <div class="fta-scroll min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-5">
      <Transition name="fta-fold">
        <div v-if="request" class="grid grid-rows-[1fr]">
          <div class="min-h-0 overflow-hidden">
            <section class="mb-3 rounded-3xl bg-elevated p-4" :aria-label="`Request from ${request.person.name}`">
              <div class="flex items-center gap-3">
                <img :src="request.person.photo" alt="" class="size-11 rounded-full object-cover">
                <div class="min-w-0 flex-1">
                  <p class="text-base/5 font-semibold text-highlighted">{{ request.person.name }} asked for {{ euro(request.amount) }}</p>
                  <p class="mt-0.5 truncate text-[14px]/5 text-muted">{{ request.note }}</p>
                </div>
              </div>
              <div class="mt-3.5 grid grid-cols-2 gap-2">
                <button type="button" class="fta-sub" @click="emit('decline')">Decline</button>
                <button type="button" class="fta-sub fta-sub-main" @click="emit('pay')">Pay {{ request.person.name }}</button>
              </div>
            </section>
          </div>
        </div>
      </Transition>

      <button type="button" class="fta-goal relative block h-[132px] w-full cursor-pointer overflow-hidden rounded-3xl text-left text-white" @click="emit('savings')">
        <FintechGoalScene :lit="reached" class="absolute inset-0" />
        <span class="absolute inset-x-4 top-3.5 block">
          <span class="block text-base/5 font-semibold">{{ goal.name }}</span>
          <span class="mt-0.5 block text-[14px]/5 text-white/90">{{ reached ? 'All paid for' : `${euroShort(goal.target - saved)} to go` }}</span>
        </span>
      </button>

      <section class="mt-5">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-base font-semibold text-highlighted">Latest</h2>
          <button type="button" class="fta-link" @click="emit('activity')">See all</button>
        </div>
        <ul class="mt-1">
          <FintechEntry v-for="entry in entries.slice(0, 4)" :key="entry.id" :entry="entry" />
        </ul>
      </section>
    </div>
  </div>
</template>

<style>
.fta-top { background: #5a143b; }

.fta-act {
  display: flex;
  height: 48px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 16px;
  font-size: 16px;
  font-weight: 600;
  outline-offset: 3px;
  cursor: pointer;
}
.fta-act:focus-visible { outline: 2px solid #fff; }

.fta-sub {
  height: 44px;
  border-radius: 14px;
  background: var(--ui-bg-accented);
  color: var(--ui-text-highlighted);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}
.fta-sub-main { background: var(--ui-primary); color: #fff; }

.fta-goal { outline-offset: 3px; }

.fta-fold-leave-active { transition: grid-template-rows 0.35s cubic-bezier(0.4, 0, 0.1, 1), opacity 0.2s; }
.fta-fold-enter-active { transition: grid-template-rows 0.35s cubic-bezier(0.4, 0, 0.1, 1), opacity 0.3s 0.1s; }
.fta-fold-enter-from, .fta-fold-leave-to { grid-template-rows: 0fr; opacity: 0; }
</style>
