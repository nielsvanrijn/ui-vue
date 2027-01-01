<script setup lang="ts">
import { man75, woman26, woman68 } from '../../../agentui/portraits'
import WalletStack from './WalletStack.vue'
import type { WalletCardData } from './WalletStack.vue'

const holder = 'Noor de Wit'
const CARDS: WalletCardData[] = [
  {
    id: 'quillon', issuer: 'Quillon', product: 'Daily account', lastFour: '2764', holder, expires: '05/30', variant: 'metal',
    balance: 1874.35, balanceLabel: 'Available',
    transactions: [
      { id: 'a', merchant: 'Ines Duarte', detail: 'Half of the tent', amount: 62.5, avatar: woman26 },
      { id: 'b', merchant: 'Kettle & Rye', detail: 'Groceries, today', amount: -38.2, icon: 'i-lucide-shopping-basket' },
      { id: 'c', merchant: 'Salary', detail: 'Studio Oker, Friday', amount: 2640, icon: 'i-lucide-arrow-down-left' },
    ],
  },
  {
    id: 'larkspur', issuer: 'Larkspur', product: 'Travel credit', lastFour: '5108', holder, expires: '11/28', variant: 'black',
    balance: 742.9, balanceLabel: 'Spent this month',
    transactions: [
      { id: 'a', merchant: 'Pension Alma', detail: 'Two nights, Sunday', amount: -214, icon: 'i-lucide-bed-double' },
      { id: 'b', merchant: 'Night train', detail: 'Berth 42, Saturday', amount: -96.4, icon: 'i-lucide-train-front' },
      { id: 'c', merchant: 'Joost Maas', detail: 'Share of the cabin', amount: 120, avatar: man75 },
    ],
  },
  {
    id: 'skerry', issuer: 'Skerry', product: 'Ferry pass', lastFour: '9035', holder, expires: '02/29', variant: 'glass',
    balance: 27.6, balanceLabel: 'Pass balance',
    transactions: [
      { id: 'a', merchant: 'North pier', detail: 'Crossing, 08:12', amount: -3.4, icon: 'i-lucide-ship' },
      { id: 'b', merchant: 'Bike deck', detail: 'Crossing, 08:12', amount: -1.2, icon: 'i-lucide-bike' },
      { id: 'c', merchant: 'Top up', detail: 'From Quillon, Monday', amount: 20, icon: 'i-lucide-arrow-down-left' },
    ],
  },
  {
    id: 'half-past', issuer: 'Half Past', product: 'Coffee card', lastFour: '6412', holder, expires: '08/27', variant: 'color',
    balance: 13.75, balanceLabel: 'Prepaid',
    transactions: [
      { id: 'a', merchant: 'Flat white', detail: 'Corner bar, 10:31', amount: -4.1, icon: 'i-lucide-coffee' },
      { id: 'b', merchant: 'Almond croissant', detail: 'Corner bar, 10:31', amount: -3.6, icon: 'i-lucide-croissant' },
      { id: 'c', merchant: 'Mira Halim', detail: 'Gift for your birthday', amount: 15, avatar: woman68 },
    ],
  },
]
</script>

<template>
  <WalletStack class="mx-auto" label="Noor's cards" :cards="CARDS" />
</template>
