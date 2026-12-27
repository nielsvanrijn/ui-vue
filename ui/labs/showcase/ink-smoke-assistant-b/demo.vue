<script setup lang="ts">
import { ref } from 'vue'
import SmokeRewriteB from './SmokeRewriteB.vue'

const text = ref('Hi Jonas, sorry for the late reply. I looked at the new designs and I think they are mostly fine, but the checkout still feels a bit crowded to me. Could we maybe talk about it tomorrow?')

const versions: Record<string, string> = {
  'Shorter': 'Hi Jonas, the designs look good, only the checkout feels crowded. Can we talk tomorrow?',
  'Friendlier': 'Hi Jonas! Thanks for your patience. The new designs are lovely. The checkout could use a little more air, shall we look at it together tomorrow?',
  'More formal': 'Dear Jonas, thank you for the new designs. I approve them, with one remark: the checkout page is rather dense. Are you available to discuss this tomorrow?',
}

// Stands in for a model
function rewrite(_: string, tone: string) {
  return new Promise<string>(done => setTimeout(() => done(versions[tone]!), 1900))
}
</script>

<template>
  <div class="flex w-full justify-center">
    <SmokeRewriteB v-model="text" label="Reply to Jonas" :rewrite="rewrite" />
  </div>
</template>
