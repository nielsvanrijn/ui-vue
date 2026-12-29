export type GroupState = 'queued' | 'working' | 'done'

export interface GroupAgent {
  id: string
  name: string
  /** Iconify name of a logo; without it the agent gets its pixel mark */
  logo?: string
  /** Colour of the logo or the pixel mark, any CSS colour */
  color?: string
  /** What the lead handed it, in a few words */
  task?: string
  state?: GroupState
}

export interface GroupMessage {
  /** Ids of the agents; an id outside the group shows as written */
  from: string
  to: string
  text: string
}
