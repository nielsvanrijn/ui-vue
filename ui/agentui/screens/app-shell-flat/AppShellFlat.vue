<script setup lang="ts">
import { useSlots, useTemplateRef } from 'vue'
import AppShell, { type ShellHeader } from '../app-shell/AppShell.vue'

withDefaults(defineProps<{
  /** The header bar: the open page's name, share and more by default; false for none */
  header?: ShellHeader | boolean
}>(), { header: true })

defineOptions({ inheritAttrs: false })
const slots = useSlots()
const shell = useTemplateRef<InstanceType<typeof AppShell>>('shell')
defineExpose({ openSearch: () => shell.value?.openSearch() })
</script>

<!-- App Shell with layout="flat" and a header by default; every other prop, event and slot passes through -->
<template>
  <AppShell ref="shell" v-bind="$attrs" layout="flat" :header="header">
    <template v-for="(_, name) in slots" #[name]="scope">
      <slot :name="name" v-bind="scope ?? {}" />
    </template>
  </AppShell>
</template>
