<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ kind: 'plain' | 'split' | 'night' | 'before' | 'after' }>()

const night = computed(() => props.kind === 'night')
const ink = computed(() => (night.value ? '#f4f1ea' : '#1c2b26'))
const soft = computed(() => (night.value ? '#98a59f' : '#6d7b75'))
const back = computed(() => ({ plain: '#ffffff', split: '#f1f5ef', night: '#101815', before: '#f3f4f2', after: '#f3f4f2' })[props.kind])
const page = computed(() => props.kind !== 'before' && props.kind !== 'after')
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
// Column, start and length in half hours
const WEEK = [
  { d: 0, y: 1, h: 2, c: '#2f7d5b' }, { d: 0, y: 5, h: 3, c: '#e4a63a' }, { d: 1, y: 0, h: 3, c: '#7aa7d9' }, { d: 1, y: 4, h: 2, c: '#2f7d5b' },
  { d: 2, y: 2, h: 3, c: '#df7b5b' }, { d: 3, y: 1, h: 2, c: '#e4a63a' }, { d: 3, y: 4, h: 4, c: '#2f7d5b' }, { d: 4, y: 0, h: 2, c: '#7aa7d9' }, { d: 4, y: 3, h: 3, c: '#df7b5b' },
]
const on = (d: number, i: number) => WEEK.find(w => w.d === Math.floor(d / 4) && i >= w.y && i < w.y + w.h)?.c
</script>

<!-- Drawn stand-ins for the sample's screenshots: three landing pages and a booking dialog -->
<template>
  <svg viewBox="0 0 640 400" class="block size-full" direction="ltr" preserveAspectRatio="xMidYMid slice" font-family="Inter, sans-serif" aria-hidden="true">
    <rect width="640" height="400" :fill="back" />

    <template v-if="page">
      <circle cx="38" cy="27" r="7" :fill="night ? '#e4a63a' : '#2f7d5b'" />
      <text x="51" y="31" font-size="11.5" font-weight="600" :fill="ink">Larkspur</text>
      <g font-size="10" :fill="soft"><text x="258" y="30.5">Rooms</text><text x="310" y="30.5">Studios</text><text x="364" y="30.5">Prices</text></g>
      <rect x="548" y="16" width="62" height="22" rx="6" :fill="ink" />
      <text x="579" y="30.5" font-size="10" font-weight="500" text-anchor="middle" :fill="back">Sign up</text>
    </template>

    <template v-if="kind === 'plain'">
      <g text-anchor="middle">
        <text x="320" y="112" font-size="38" font-weight="600" letter-spacing="-1" :fill="ink">Your rooms, booked</text>
        <text x="320" y="154" font-size="38" font-weight="600" letter-spacing="-1" :fill="ink">while you teach</text>
        <text x="320" y="184" font-size="12.5" :fill="soft">Guests pick a time. You never answer another message about it.</text>
        <rect x="266" y="204" width="108" height="30" rx="7" fill="#2f7d5b" />
        <text x="320" y="223" font-size="11.5" font-weight="500" fill="#fff">Add your studio</text>
      </g>
      <rect x="110" y="266" width="420" height="160" rx="12" fill="#fff" stroke="#dfe4e0" />
      <g v-for="(d, i) in DAYS" :key="d">
        <text :x="152 + i * 84" y="290" font-size="10" text-anchor="middle" :fill="soft">{{ d }}</text>
        <path v-if="i" :d="`M${110 + i * 84} 266V400`" stroke="#eef1ee" />
      </g>
      <rect v-for="(w, i) in WEEK" :key="i" :x="116 + w.d * 84" :y="302 + w.y * 18" width="72" :height="w.h * 18 - 4" rx="5" :fill="w.c" opacity="0.85" />
    </template>

    <template v-else-if="kind === 'split'">
      <text x="32" y="150" font-size="36" font-weight="600" letter-spacing="-1" :fill="ink">Every room</text>
      <text x="32" y="190" font-size="36" font-weight="600" letter-spacing="-1" :fill="ink">finds its hour</text>
      <text x="32" y="220" font-size="12.5" :fill="soft">Bookings, reminders and invoices</text>
      <text x="32" y="238" font-size="12.5" :fill="soft">for studios that share their space.</text>
      <rect x="32" y="260" width="112" height="32" rx="7" fill="#2f7d5b" />
      <text x="88" y="280" font-size="11.5" font-weight="500" text-anchor="middle" fill="#fff">Add your studio</text>
      <rect x="300" y="64" width="308" height="300" rx="16" fill="#cfe0d2" />
      <rect x="322" y="88" width="264" height="252" rx="11" fill="#fff" />
      <text x="338" y="112" font-size="12" font-weight="600" :fill="ink">Garden Room</text>
      <text x="570" y="112" font-size="10" text-anchor="end" :fill="soft">This week</text>
      <text v-for="(d, i) in DAYS" :key="d" :x="360 + i * 47" y="134" font-size="9.5" text-anchor="middle" :fill="soft">{{ d }}</text>
      <path v-for="i in 8" :key="i" :d="`M338 ${121 + i * 23}H570`" stroke="#edf0ed" />
      <rect v-for="(w, i) in WEEK" :key="i" :x="340 + w.d * 47" :y="146 + w.y * 23" width="41" :height="w.h * 23 - 4" rx="5" :fill="w.c" opacity="0.88" />
    </template>

    <template v-else-if="kind === 'night'">
      <g text-anchor="middle">
        <text x="320" y="124" font-size="42" font-weight="600" letter-spacing="-1" :fill="ink">The lights are on</text>
        <text x="320" y="154" font-size="12.5" :fill="soft">See which rooms are in use tonight, and which one could be yours.</text>
        <rect x="266" y="176" width="108" height="30" rx="7" fill="#e4a63a" />
        <text x="320" y="195" font-size="11.5" font-weight="600" fill="#101815">Find a room</text>
      </g>
      <g v-for="c in 20" :key="c">
        <rect v-for="r in 8" :key="r" :x="102 + (c - 1) * 22" :y="236 + (r - 1) * 18" width="17" height="13" rx="3" :fill="on(c - 1, r - 1) ?? '#fff'" :opacity="on(c - 1, r - 1) ? 0.55 + ((c * r) % 5) * 0.1 : 0.05" />
      </g>
    </template>

    <template v-else>
      <rect x="170" y="34" width="300" height="332" rx="14" fill="#fff" stroke="#e3e6e3" />
      <text x="194" y="70" font-size="15" font-weight="600" :fill="ink">Garden Room</text>
      <text x="194" y="90" font-size="11" :fill="soft">Up to 12 people, with a sink</text>
      <path d="M194 108H446" stroke="#edf0ed" />
      <g font-size="11">
        <text x="194" y="132" :fill="soft">Day</text><text x="446" y="132" text-anchor="end" font-weight="500" :fill="ink">Saturday, Jan 16</text>
        <text x="194" y="156" :fill="soft">Price</text><text x="446" y="156" text-anchor="end" font-weight="500" :fill="ink">€64.00</text>
      </g>
      <g font-size="11" font-weight="500" text-anchor="middle">
        <g v-for="(t, i) in ['9:00', '10:00', '11:00']" :key="t">
          <rect :x="194 + i * 87" y="176" width="78" height="32" rx="7" :fill="i === 1 && kind === 'before' ? '#2f7d5b' : '#f3f4f2'" />
          <text :x="233 + i * 87" y="196" :fill="i === 1 ? (kind === 'before' ? '#fff' : '#a9b2ad') : ink" :text-decoration="i === 1 && kind === 'after' ? 'line-through' : undefined">{{ t }}</text>
        </g>
      </g>
      <rect x="194" y="228" width="252" height="38" rx="8" :fill="kind === 'before' ? '#1c2b26' : '#c9cfcb'" />
      <text x="320" y="251.5" font-size="12" font-weight="500" text-anchor="middle" fill="#fff">{{ kind === 'before' ? 'Book this room' : 'Just taken' }}</text>
      <rect x="194" y="282" width="252" height="56" rx="8" :fill="kind === 'before' ? '#fdecea' : '#e8f3ec'" />
      <text x="208" y="306" font-size="11" font-weight="500" :fill="kind === 'before' ? '#b3382c' : '#246a4b'">{{ kind === 'before' ? '2 groups are booked at 10:00' : 'Someone took 10:00 just now' }}</text>
      <text x="208" y="323" font-size="10.5" :fill="kind === 'before' ? '#b3382c' : '#246a4b'">{{ kind === 'before' ? 'Both have a confirmation.' : '9:00 and 11:00 are still free.' }}</text>
    </template>
  </svg>
</template>
