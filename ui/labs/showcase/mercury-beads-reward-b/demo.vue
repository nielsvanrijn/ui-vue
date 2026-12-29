<script setup lang="ts">
import { ref } from 'vue'
import MercuryRewardB from './MercuryRewardB.vue'

const round = ref(0)
const code = ref<string>()

const claim = () => new Promise<string>(resolve => setTimeout(() => resolve('LINEN-7Q4X'), 350))

function again() {
  code.value = undefined
  round.value++
}
</script>

<template>
  <div class="mx-auto w-full max-w-104">
    <h3 class="text-2xl/8 font-semibold tracking-tight text-highlighted">
      Thank you, Mila
    </h3>
    <p class="mt-2 text-base/6 text-muted">
      Your two linen sheets leave the mill tomorrow and arrive on Thursday.
    </p>
    <MercuryRewardB
      :key="round"
      v-model:code="code"
      value="€10"
      title="off your next order"
      note="Valid until 31 March"
      :claim="claim"
      class="mt-9"
    />
    <div class="mt-9 flex items-center justify-between border-t border-default pt-5 text-sm/5">
      <span class="text-muted">Order 20418</span>
      <button type="button" class="cursor-pointer rounded-sm text-default underline decoration-(--ui-border-accented) underline-offset-4 outline-offset-4 outline-(--ui-bg-inverted) hover:decoration-current focus-visible:outline-2" @click="again">
        Order again
      </button>
    </div>
  </div>
</template>
