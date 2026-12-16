<script lang="ts">
import { cloneVNode, Comment, defineComponent, Fragment, h, isVNode, Text, useId, type PropType, type SlotsType, type VNode, type VNodeChild } from 'vue'

/** What the field hands its control – v-bind it onto the element that takes focus */
export interface FormFieldControlProps {
  'id': string
  'aria-describedby'?: string
  'aria-invalid'?: true
  'aria-required'?: true
  'disabled'?: true
}

/** Elements a <label for> names and that take required */
const NATIVE = ['input', 'select', 'textarea']
/** Text or a value to show – not true, false, null or an empty string */
const shows = (v: unknown) => v != null && typeof v !== 'boolean' && v !== ''

/** The rendered nodes without comments (v-if) and blank text, with fragments (v-for, <template>) opened up */
function flatten(nodes: VNodeChild[]): VNode[] {
  return nodes.flatMap((n) => {
    if (Array.isArray(n)) return flatten(n)
    if (!isVNode(n) || n.type === Comment) return []
    if (n.type === Fragment) return flatten(Array.isArray(n.children) ? (n.children as VNodeChild[]) : [])
    if (n.type === Text && typeof n.children === 'string' && !n.children.trim()) return []
    return [n]
  })
}

export default defineComponent({
  name: 'FormField',
  inheritAttrs: true,
  props: {
    /** Shown above the control and tied to it */
    label: String,
    /** A quiet line under the control – the error takes its place while there is one */
    hint: String,
    /** Marks the control invalid and shows this under it, in place of the hint; true marks it without a message */
    error: { type: [String, Boolean] as PropType<string | boolean>, default: undefined },
    /** A small mark after the label, and aria-required on the control */
    required: Boolean,
    /** "Optional" next to the label – for forms where most fields are required */
    optional: Boolean,
    /** Under the control at the end, e.g. "12/40" – read out with the hint */
    counter: [String, Number] as PropType<string | number>,
    /** Dims the field and disables the control */
    disabled: Boolean,
    /** The control's id – it keeps its own id if it has one, otherwise one is made up */
    htmlFor: String,
  },
  slots: Object as SlotsType<{
    /** One control element – it gets the ids and aria attributes – or bind `field` where it belongs; `labelId` names controls a <label> can't */
    default: { field: FormFieldControlProps, labelId: string }
    label?: object
    hint?: object
    error?: object
    counter?: object
  }>,
  setup(props, { slots }) {
    const autoId = useId()
    const labelId = `${autoId}-label`
    const messageId = `${autoId}-message`
    const counterId = `${autoId}-count`

    return () => {
      const hasLabel = props.label != null || !!slots.label
      const errorShows = shows(props.error) || !!slots.error
      const invalid = Boolean(props.error) || !!slots.error
      const hintShows = shows(props.hint) || !!slots.hint
      const hasMessage = errorShows || hintShows
      const hasCounter = shows(props.counter) || !!slots.counter

      // The control is rendered first, so its own id and aria-describedby can be kept
      const field = (id: string, own?: string): FormFieldControlProps => ({
        'id': id,
        'aria-describedby': [own, hasMessage ? messageId : null, hasCounter ? counterId : null].filter(Boolean).join(' ') || undefined,
        'aria-invalid': invalid || undefined,
        'aria-required': props.required || undefined,
        'disabled': props.disabled || undefined,
      })
      const fallbackId = props.htmlFor || `${autoId}-control`
      const nodes = flatten(slots.default?.({ field: field(fallbackId), labelId }) ?? [])
      let controlId = fallbackId
      let body: VNode[] = nodes

      const only = nodes.length === 1 ? nodes[0]! : null
      if (only && only.type !== Text) {
        const own = (only.props ?? {}) as Record<string, unknown>
        if (typeof own.id === 'string' && own.id) controlId = own.id
        const tag = typeof only.type === 'string' ? only.type : null
        const native = tag !== null && NATIVE.includes(tag)
        const named = own['aria-label'] != null || own['aria-labelledby'] != null
        // Ids the control points at itself stay; ours (already there when it bound `field`) aren't doubled
        const ownDescribed = typeof own['aria-describedby'] === 'string'
          ? own['aria-describedby'].split(/\s+/).filter(t => t && t !== messageId && t !== counterId).join(' ')
          : undefined
        const extra: Record<string, unknown> = { ...field(controlId, ownDescribed || undefined) }
        // Not set here: the control keeps its own value
        for (const k of ['aria-invalid', 'aria-required', 'disabled'] as const) if (extra[k] === undefined) delete extra[k]
        // A native control also gets required, so the browser checks it on submit
        if (native && props.required) extra.required = true
        // A <div role="radiogroup"> and the like can't be named by a <label> – point at it instead
        if (!native && !named && hasLabel) extra['aria-labelledby'] = labelId
        // cloneVNode merges class and style but overwrites the rest, which is what replaces the id and aria here
        body = [cloneVNode(only, extra)]
      }

      return h('div', { 'class': 'fldc', 'data-invalid': invalid || undefined, 'data-disabled': props.disabled || undefined }, [
        hasLabel
          ? h('div', { class: 'fldc__head' }, [
              h('label', { class: 'fldc__label', id: labelId, for: controlId }, [
                slots.label ? slots.label() : props.label,
                props.required ? h('span', { 'class': 'fldc__required', 'aria-hidden': 'true' }, '*') : null,
              ]),
              props.optional && !props.required ? h('span', { class: 'fldc__optional' }, 'Optional') : null,
            ])
          : null,
        ...body,
        hasMessage || hasCounter
          ? h('div', { class: 'fldc__foot' }, [
              // The error swaps in where the hint was, so the form below doesn't move
              h(
                'p',
                { 'class': 'fldc__message', 'id': messageId, 'key': errorShows ? 'error' : 'hint', 'dir': 'auto', 'aria-live': errorShows ? 'polite' : undefined },
                errorShows ? (slots.error ? slots.error() : (props.error as string)) : hintShows ? (slots.hint ? slots.hint() : props.hint) : undefined,
              ),
              hasCounter ? h('span', { class: 'fldc__count', id: counterId }, slots.counter ? slots.counter() : String(props.counter)) : null,
            ])
          : null,
      ])
    }
  },
})
</script>

<style>
/* Colors and motion as variables – override them on .fldc */
.fldc {
  --fldc-title: rgba(0, 0, 0, 0.88);
  --fldc-ink: rgba(0, 0, 0, 0.88);
  --fldc-subtle: rgba(0, 0, 0, 0.45);
  --fldc-faint: rgba(0, 0, 0, 0.3);
  --fldc-danger: #c4320a;
  --fldc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--fldc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .fldc {
  --fldc-title: rgba(255, 255, 255, 0.92);
  --fldc-ink: rgba(255, 255, 255, 0.9);
  --fldc-subtle: rgba(255, 255, 255, 0.46);
  --fldc-faint: rgba(255, 255, 255, 0.3);
  --fldc-danger: #ff8a7a;
}
.fldc[data-disabled] { opacity: 0.55; }

.fldc__head { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.fldc__label { min-width: 0; font-weight: 500; color: var(--fldc-title); overflow-wrap: anywhere; cursor: default; }
/* The required mark: quiet, right after the last word, never alone on a line */
.fldc__required { margin-inline-start: 2px; color: var(--fldc-subtle); font-weight: 400; white-space: nowrap; }
.fldc__optional { flex: none; font-size: 12px; line-height: 16px; color: var(--fldc-subtle); }

.fldc__foot { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.fldc__message { flex: 1; min-width: 0; margin: 0; font-size: 12px; line-height: 16px; color: var(--fldc-subtle); overflow-wrap: anywhere; animation: fldc-message 260ms var(--fldc-ease); }
.fldc[data-invalid] .fldc__message { color: var(--fldc-danger); }
.fldc__count { flex: none; margin-inline-start: auto; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; color: var(--fldc-faint); white-space: nowrap; }

@keyframes fldc-message {
  from { opacity: 0; transform: translateY(-3px); filter: blur(2px); }
}
@media (prefers-reduced-motion: reduce) {
  .fldc__message { animation-duration: 1ms; }
}
</style>
