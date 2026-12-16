<script setup lang="ts">
import CaseModel from './CaseModel.vue'
import type { CaseFile } from './caseModel'

const cases: CaseFile[] = [
  {
    id: '4821',
    name: 'Claim #4821',
    detail: 'Water damage, kitchen',
    stages: [{ id: 'intake', label: 'Intake' }, { id: 'assess', label: 'Assessment' }, { id: 'settle', label: 'Settlement' }],
    items: [{ id: 'form', label: 'Claim form' }, { id: 'policy', label: 'Policy' }, { id: 'photos', label: 'Photos', at: 3200 }],
    tasks: [
      { id: 'read', stage: 'intake', label: 'Read the claim', kind: 'agent', by: 'Intake agent', agentId: 'intake', color: '#4d8dff', entry: ['form'] },
      { id: 'cover', stage: 'intake', label: 'Check the cover', kind: 'agent', by: 'Policy agent', agentId: 'policy', color: '#a651f0', entry: ['read', 'policy'] },
      { id: 'damage', stage: 'assess', label: 'Assess the damage', kind: 'agent', by: 'Vision agent', agentId: 'vision', color: '#13b3a0', entry: ['covered', 'photos'] },
      { id: 'price', stage: 'assess', label: 'Price the repair', kind: 'agent', by: 'Estimate agent', agentId: 'estimate', color: '#ee3e9e', entry: ['damage'] },
      { id: 'visit', stage: 'assess', label: 'Site visit', kind: 'person', by: 'Theo Laurent, adjuster', photo: 'https://randomuser.me/api/portraits/men/32.jpg', entry: ['price'], optional: true },
      { id: 'approve', stage: 'settle', label: 'Approve the payout', kind: 'person', by: 'Mara Lindqvist', photo: 'https://randomuser.me/api/portraits/women/44.jpg', entry: ['price'] },
      { id: 'pay', stage: 'settle', label: 'Pay out $2,480', kind: 'tool', by: 'Stripe', logo: 'i-simple-icons-stripe', color: '#635bff', entry: ['approve'], takes: 1300 },
    ],
    milestones: [
      { id: 'covered', stage: 'intake', label: 'Claim covered', entry: ['cover'] },
      { id: 'settled', stage: 'settle', label: 'Claim settled', entry: ['pay'] },
    ],
  },
  {
    id: '4822',
    name: 'Claim #4822',
    detail: 'Stolen bike',
    stages: [{ id: 'intake', label: 'Intake' }, { id: 'check', label: 'Checks' }, { id: 'settle', label: 'Settlement' }],
    items: [{ id: 'form', label: 'Claim form' }, { id: 'report', label: 'Police report', at: 2500 }],
    tasks: [
      { id: 'read', stage: 'intake', label: 'Read the claim', kind: 'agent', by: 'Intake agent', agentId: 'intake', color: '#4d8dff', entry: ['form'] },
      { id: 'cover', stage: 'intake', label: 'Check the cover', kind: 'agent', by: 'Policy agent', agentId: 'policy', color: '#a651f0', entry: ['read'] },
      { id: 'fraud', stage: 'check', label: 'Fraud screening', kind: 'agent', by: 'Risk agent', agentId: 'risk', color: '#f97316', entry: ['covered', 'report'] },
      { id: 'value', stage: 'check', label: 'Value the bike', kind: 'agent', by: 'Estimate agent', agentId: 'estimate', color: '#ee3e9e', entry: ['fraud'] },
      { id: 'approve', stage: 'settle', label: 'Approve the payout', kind: 'person', by: 'Jonas Weber', entry: ['value'] },
      { id: 'pay', stage: 'settle', label: 'Pay out $890', kind: 'tool', by: 'Stripe', logo: 'i-simple-icons-stripe', color: '#635bff', entry: ['approve'], takes: 1300 },
    ],
    milestones: [
      { id: 'covered', stage: 'intake', label: 'Claim covered', entry: ['cover'] },
      { id: 'settled', stage: 'settle', label: 'Claim settled', entry: ['pay'] },
    ],
  },
  {
    id: '4819',
    name: 'Claim #4819',
    detail: 'Hail damage, car',
    stages: [{ id: 'intake', label: 'Intake' }, { id: 'assess', label: 'Assessment' }, { id: 'settle', label: 'Settlement' }],
    items: [{ id: 'form', label: 'Claim form' }, { id: 'photos', label: 'Photos' }, { id: 'quote', label: 'Garage quote', at: 4000 }],
    tasks: [
      { id: 'read', stage: 'intake', label: 'Read the claim', kind: 'agent', by: 'Intake agent', agentId: 'intake', color: '#4d8dff', entry: ['form'] },
      { id: 'damage', stage: 'assess', label: 'Assess the damage', kind: 'agent', by: 'Vision agent', agentId: 'vision', color: '#13b3a0', entry: ['read', 'photos'] },
      { id: 'second', stage: 'assess', label: 'Second opinion', kind: 'person', by: 'Sofia Moreno, assessor', photo: 'https://randomuser.me/api/portraits/women/68.jpg', entry: ['damage'], optional: true },
      { id: 'approve', stage: 'settle', label: 'Approve the payout', kind: 'person', by: 'Mara Lindqvist', photo: 'https://randomuser.me/api/portraits/women/44.jpg', entry: ['damage', 'quote'] },
      { id: 'pay', stage: 'settle', label: 'Pay out $3,150', kind: 'tool', by: 'Stripe', logo: 'i-simple-icons-stripe', color: '#635bff', entry: ['approve'], takes: 1300 },
    ],
    milestones: [{ id: 'settled', stage: 'settle', label: 'Claim settled', entry: ['pay'] }],
  },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[754px] py-10">
    <CaseModel :cases="cases" />
  </div>
</template>
