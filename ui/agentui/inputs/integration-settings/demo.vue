<script setup lang="ts">
import IntegrationSettings from './IntegrationSettings.vue'
</script>

<template>
  <div class="flex w-full justify-center">
    <IntegrationSettings
      name="Shopify store"
      :count="128"
      meta="Connected on March 4, 2026 at 09:12"
      :default-values="{ siteUrl: 'lumen-studio.com', timeZone: '(GMT +01:00) Berlin' }"
      site-hint="Your store's primary domain from Settings › Domains"
      class="[zoom:1.12]"
    >
      <template #logo>
        <UIcon name="i-simple-icons-shopify" class="size-[22px] text-[#7ab55c]" />
      </template>
    </IntegrationSettings>
  </div>
</template>
