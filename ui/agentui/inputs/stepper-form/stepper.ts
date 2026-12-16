import type { InjectionKey, Ref } from 'vue'

export type StepErrors = Record<string, string | undefined>

export interface Step<V> {
  id: string
  /** Short name in the step list */
  title: string
  heading?: string
  description?: string
  /** Messages by field name; an empty or undefined message means the field is fine */
  validate?: (values: V) => StepErrors
}

export interface StepContext<V> {
  values: V
  setValues: (patch: Partial<V>) => void
  errors: StepErrors
  goTo: (step: number | string) => void
  next: () => void
}

export interface StepperFormContext {
  /** Messages shown right now – only after Continue was tried on this step */
  errors: Ref<StepErrors>
  /** Bumps on every failed Continue, so invalid fields shake again */
  shake: Ref<number>
  next: () => void
  touch: boolean
}

export interface StepperFieldContext {
  name: string
  inputId: string
  messageId: string
  hintId?: string
  invalid: Ref<boolean>
  /** A control's own message, e.g. a chip that isn't an email */
  setLocalError: (message: string | undefined) => void
}

export const STEPPER_FORM: InjectionKey<StepperFormContext> = Symbol('stepper-form')
export const STEPPER_FIELD: InjectionKey<StepperFieldContext> = Symbol('stepper-field')

export interface StepperChoice {
  value: string
  title: string
  /** Line under the title, e.g. the price */
  aside?: string
  description?: string
  badge?: string
}

export interface StepperReviewRow {
  label: string
  value: string
  /** Quiet text after the value, e.g. "· $12 / seat" */
  aside?: string
  /** Quiet second line */
  detail?: string
  /** Step id or index – gives the row an Edit link */
  step?: string | number
}

export const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/

export function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}
