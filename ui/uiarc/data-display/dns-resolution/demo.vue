<script setup lang="ts">
import DnsResolution from './DnsResolution.vue'
</script>

<template>
  <DnsResolution
    domain="app.example.com"
    address="192.0.2.24"
    :ttl="300"
    :nodes="{ resolver: { label: 'Resolver', meta: '192.0.2.53', icon: 'i-lucide-shield-check', color: 'var(--arc-amber)' } }"
  />
</template>
