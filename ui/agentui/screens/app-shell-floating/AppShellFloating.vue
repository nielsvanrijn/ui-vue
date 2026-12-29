<script setup lang="ts">
import { useSlots, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'

defineOptions({ inheritAttrs: false })
const slots = useSlots()
const shell = useTemplateRef<InstanceType<typeof AppShell>>('shell')
defineExpose({ openSearch: () => shell.value?.openSearch() })
</script>

<!-- App Shell with layout="floating"; every prop, event and slot passes through -->
<template>
  <AppShell ref="shell" v-bind="$attrs" layout="floating">
    <template v-for="(_, name) in slots" #[name]="scope">
      <slot :name="name" v-bind="scope ?? {}" />
    </template>
  </AppShell>
</template>
