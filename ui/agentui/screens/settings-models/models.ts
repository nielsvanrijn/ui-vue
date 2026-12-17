import type { SelectOption } from '../../inputs/select/Select.vue'
import type { WheelModel } from '../../illustrations/model-wheel/ModelWheel.vue'

export type ModelKind = 'chat' | 'image'
export type ProviderRegion = 'eu' | 'global' | 'custom'

export interface ProviderModel {
  id: string
  name: string
  kind: ModelKind
  on: boolean
  /** Who may use it: one of ACCESS_OPTIONS' values */
  access: string
  /** Second line, e.g. "Hosted by Anthropic in the EU"; built from the provider when left out */
  note?: string
}

export interface Provider {
  id: string
  name: string
  region: ProviderRegion
  /** Iconify name of the brand mark */
  logo?: string
  /** Mark colour; leave out for the text colour */
  color?: string
  models: ProviderModel[]
}

export interface ApiKey {
  provider: string
  /** Already masked, e.g. sk-…4f2a */
  masked: string
  added: string
}

export interface ModelSettings {
  providers: Provider[]
  defaultChat: string
  defaultImage: string
  keys: ApiKey[]
}

export const AUTO = 'auto'

export const REGIONS: { id: ProviderRegion, title: string, note: string }[] = [
  { id: 'eu', title: 'Hosted in the EU', note: 'Zero data retention, data stays in Frankfurt' },
  { id: 'global', title: 'Global', note: 'Runs where the provider runs it, mostly in the US' },
  { id: 'custom', title: 'Custom', note: 'Your own endpoints, called with your keys' },
]

export const ACCESS_OPTIONS: SelectOption[] = [
  { value: 'everyone', label: 'Everyone', icon: 'i-hugeicons-user-group' },
  { value: 'admins', label: 'Admins', icon: 'i-hugeicons-user-shield-01' },
  { value: 'engineering', label: 'Engineering', icon: 'i-hugeicons-code' },
  { value: 'design', label: 'Design', icon: 'i-hugeicons-paint-brush-01' },
]

export const SAMPLE_PROVIDERS: Provider[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    region: 'eu',
    logo: 'i-simple-icons-claude',
    color: '#D97757',
    models: [
      { id: 'claude-opus', name: 'Claude Opus 5.5', kind: 'chat', on: true, access: 'everyone' },
      { id: 'claude-sonnet', name: 'Claude Sonnet 5.5', kind: 'chat', on: true, access: 'everyone' },
      { id: 'claude-haiku', name: 'Claude Haiku 5.5', kind: 'chat', on: true, access: 'everyone' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    region: 'eu',
    logo: 'i-simple-icons-openai',
    models: [
      { id: 'gpt-6', name: 'GPT-6', kind: 'chat', on: true, access: 'everyone' },
      { id: 'gpt-6-mini', name: 'GPT-6 mini', kind: 'chat', on: true, access: 'everyone' },
      { id: 'gpt-5.6', name: 'GPT-5.6', kind: 'chat', on: false, access: 'everyone' },
      { id: 'gpt-image', name: 'GPT Image 2', kind: 'image', on: true, access: 'everyone' },
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral',
    region: 'eu',
    logo: 'i-simple-icons-mistralai',
    color: '#FA520F',
    models: [
      { id: 'mistral-large', name: 'Mistral Large 3', kind: 'chat', on: false, access: 'everyone' },
      { id: 'mistral-medium', name: 'Mistral Medium 3', kind: 'chat', on: false, access: 'everyone' },
    ],
  },
  {
    id: 'google',
    name: 'Google',
    region: 'global',
    logo: 'i-simple-icons-googlegemini',
    color: '#3186FF',
    models: [
      { id: 'gemini-pro', name: 'Gemini 3 Pro', kind: 'chat', on: true, access: 'engineering' },
      { id: 'gemini-flash', name: 'Gemini 3 Flash', kind: 'chat', on: false, access: 'everyone' },
      { id: 'imagen', name: 'Imagen 5', kind: 'image', on: false, access: 'everyone' },
    ],
  },
]

export const cloneProviders = (list: Provider[]): Provider[] => list.map(p => ({ ...p, models: p.models.map(m => ({ ...m })) }))

export function modelNote(p: Provider, m: ProviderModel) {
  if (m.note) return m.note
  if (p.region === 'eu') return `Hosted by ${p.name} in the EU`
  if (p.region === 'custom') return 'Your own endpoint'
  return `Hosted by ${p.name}`
}

/** Every model that is on, with its provider */
export function onModels(providers: Provider[], kind: ModelKind) {
  return providers.flatMap(p => p.models.filter(m => m.on && m.kind === kind).map(m => ({ provider: p, model: m })))
}

export interface ModelOption extends SelectOption {
  color?: string
}

/** Select options for a default model; chat lists start with Auto */
export function modelOptions(providers: Provider[], kind: ModelKind): ModelOption[] {
  const list: ModelOption[] = onModels(providers, kind).map(({ provider, model }) => ({
    value: model.id,
    label: model.name,
    icon: provider.logo ?? 'i-hugeicons-server-stack-01',
    color: provider.color,
  }))
  return kind === 'chat' ? [{ value: AUTO, label: 'Auto', icon: 'i-hugeicons-magic-wand-01' }, ...list] : list
}

/** The chat models that are on, for the Model Wheel next to Auto */
export function wheelModels(providers: Provider[]): WheelModel[] {
  return onModels(providers, 'chat').map(({ provider, model }) => ({
    name: model.name,
    icon: provider.logo ?? 'i-hugeicons-server-stack-01',
    color: provider.color,
  }))
}
