<script setup lang="ts">
import { computed, ref } from 'vue'
import TextField from './TextField.vue'

const name = ref('Maya Labs')
const slug = ref('maya-labs')
const email = ref('maya@acme')
const password = ref('orbit-lantern-42')

const slugError = computed(() => (/^[a-z0-9-]*$/.test(slug.value) ? undefined : 'Only lowercase letters, numbers and dashes.'))
const emailError = computed(() => (!email.value || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value) ? undefined : 'Enter a full email, like maya@acme.com'))
</script>

<template>
  <div class="grid w-full place-content-center px-6 py-2.5" style="grid-template-columns: minmax(0, 360px)">
    <form class="tfcd" novalidate @submit.prevent>
      <TextField v-model="name" label="Workspace name" name="name" :maxlength="32" counter clearable required />
      <TextField
        v-model="slug"
        label="Workspace URL"
        prefix="acme.app/"
        name="slug"
        hint="Lowercase letters, numbers and dashes."
        :error="slugError"
      />
      <TextField v-model="email" label="Billing email" type="email" name="email" optional :error="emailError" />
      <TextField v-model="password" label="Password" type="password" name="password" autocomplete="new-password" />
      <TextField label="API key" default-value="aui_demo_4f9a2c71e8b3" readonly copyable input-class="tfcd__mono" />
    </form>
  </div>
</template>

<style>
.tfcd {
  display: grid;
  gap: 16px;
  min-width: 0;
  margin: 0;
  padding: 20px;
  box-sizing: border-box;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .tfcd {
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.tfcd .tfcd__mono { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 12.5px; letter-spacing: -0.01em; }
</style>
