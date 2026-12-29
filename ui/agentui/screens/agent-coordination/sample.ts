import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { CoordinationTask } from './coordination'

/** What a sample task does while an agent has it */
interface Script {
  /** Notes while it is built, one after the other */
  build?: string[]
  /** Notes while it is reviewed */
  review?: string[]
  /** Seconds left to build at the start of the demo */
  seconds?: number
  /** The reviewer's question for you */
  ask?: string
  /** Who the lead hands it to; without it the task waits for you */
  to?: string
}

export const SAMPLE_GOAL = 'Open the new booking flow'

const SCRIPTS: Record<string, Script> = {
  'seat-api': { build: ['Holding seats for ten minutes', 'Running 38 tests'], review: ['Booking one seat twice'], seconds: 8 },
  'search-limits': { build: ['Counting searches per visitor', 'Trying 5,000 searches at once'] },
  'webhooks': { build: ['Signing every message', 'Retrying the failed ones'] },
  'ticket-pdf': { build: ['Placing the boarding code', 'Printing it on A4'] },
  'trip-export': { build: ['Writing the calendar file'] },
  'trip-page': { build: ['Laying out the day by day', 'Checking it on a phone'], seconds: 20 },
  'empty-search': { build: ['Drawing the first state'] },
  'ticket-layout': { build: ['Trying two sizes', 'Measuring the margins'] },
  'fare-picker': { build: ['Comparing three fares'] },
  'cancel-copy': { build: ['Cutting it to three lines', 'Reading it out loud'], review: ['Checking it with the fare rules'], seconds: 14 },
  'faq': { build: ['Reading 200 questions', 'Answering the top ten'] },
  'release-note': { build: ['Listing what changed'] },
  'help-article': { build: ['Taking the screenshots'] },
  'old-bookings': { review: ['Comparing 84,000 rows'], ask: 'OK to write to production?' },
  'rounding': { review: ['Adding up 500 fares'] },
  'baggage': { review: ['Trying a bag of 0 kg'] },
  'delay-alerts': { build: ['Sending a test alert'], to: 'builder' },
  'launch-mail': { build: ['Writing the subject line'], to: 'writer', ask: 'OK to send to 12,000 people?' },
}

export function sampleTasks(now: number): CoordinationTask[] {
  const at = (seconds: number) => now - seconds * 1000
  return [
    { id: 'model', title: 'Booking data model', description: 'One record per trip, with every seat, bag and change on it.', stage: 'done', agent: 'builder', elapsed: 400, steps: [{ label: 'Wrote the model and its migration', agent: 'builder', at: at(900) }, { label: 'Checked and approved', agent: 'reviewer', at: at(780) }] },
    { id: 'fares', title: 'Fare rules', description: 'What can be changed or cancelled, per fare.', stage: 'done', agent: 'builder', elapsed: 252, steps: [{ label: 'Moved 14 rules into one table', agent: 'builder', at: at(700) }, { label: 'Checked and approved', agent: 'reviewer', at: at(560) }] },
    { id: 'seat-api', title: 'Seat map API', description: 'An endpoint that returns the free seats of a trip and holds the one you pick.', stage: 'building', agent: 'builder', note: 'Reading the seat plans', startedAt: at(135), steps: [{ label: 'Read the plans of 9 trains', agent: 'builder', at: at(130) }, { label: 'Added GET /seats with 12 tests', agent: 'builder', at: at(65) }] },
    { id: 'search-limits', title: 'Search limits', description: 'Keep one visitor from slowing the search down for everyone.', stage: 'planned', agent: 'builder' },
    { id: 'webhooks', title: 'Partner webhooks', description: 'Tell travel partners when a booking changes.', stage: 'planned', agent: 'builder' },
    { id: 'ticket-pdf', title: 'Ticket PDF', description: 'A ticket to print or keep on the phone.', stage: 'planned', agent: 'builder', waitsFor: ['seat-api'] },
    { id: 'trip-export', title: 'Trip export', description: 'Put a trip in your own calendar.', stage: 'planned', agent: 'builder', waitsFor: ['seat-api'] },
    { id: 'trip-page', title: 'Trip page', description: 'Travellers see their trip day by day, with everything they booked.', stage: 'building', agent: 'designer', note: 'Sorting the first sketches', startedAt: at(93), steps: [{ label: 'Sketched three layouts, kept the second', agent: 'designer', at: at(70) }] },
    { id: 'empty-search', title: 'Empty search', description: 'What you see when there is nothing left on that day.', stage: 'planned', agent: 'designer' },
    { id: 'ticket-layout', title: 'Ticket layout', description: 'Everything the inspector needs on the first third of the page.', stage: 'planned', agent: 'designer' },
    { id: 'fare-picker', title: 'Fare picker', description: 'Compare the fares side by side before you pay.', stage: 'planned', agent: 'designer', waitsFor: ['cancel-copy'] },
    { id: 'cancel-copy', title: 'Cancellation text', description: 'Say in plain words what you get back, and when.', stage: 'building', agent: 'writer', note: 'Reading the fare rules', startedAt: at(39), steps: [{ label: 'Collected the 14 fare rules', agent: 'writer', at: at(30) }] },
    { id: 'faq', title: 'Booking FAQ', description: 'The ten questions support gets most.', stage: 'planned', agent: 'writer' },
    { id: 'release-note', title: 'Release note', description: 'What is new, in five lines.', stage: 'planned', agent: 'writer' },
    { id: 'help-article', title: 'Help article', description: 'Explain how to change a trip, with a screenshot of the trip page.', stage: 'planned', agent: 'writer', waitsFor: ['trip-page'] },
    { id: 'old-bookings', title: 'Import old bookings', description: 'Bring in the last 90 days, so nobody loses a trip.', stage: 'review', agent: 'reviewer', by: ['builder'], note: 'Sampling the oldest rows', startedAt: at(49), steps: [{ label: 'Imported 90 days to staging', agent: 'builder', at: at(190) }, { label: 'Took over for review', agent: 'reviewer', at: at(49) }] },
    { id: 'rounding', title: 'Currency rounding', description: 'The same total on the page, the ticket and the invoice.', stage: 'review', agent: 'reviewer', by: ['builder'], startedAt: at(22), steps: [{ label: 'Rounded once, at the end', agent: 'builder', at: at(22) }] },
    { id: 'baggage', title: 'Baggage settings', description: 'Add or drop a bag up to an hour before you leave.', stage: 'review', agent: 'reviewer', by: ['designer'], startedAt: at(10), steps: [{ label: 'Drew the settings and their limits', agent: 'designer', at: at(10) }] },
    { id: 'refunds', title: 'Refund steps', description: 'What support does when a refund gets stuck.', stage: 'planned' },
    { id: 'delay-alerts', title: 'Delay alerts', description: 'A message as soon as a trip runs late.', stage: 'planned', waitsFor: ['seat-api'] },
    { id: 'launch-mail', title: 'Launch email', description: 'Tell everyone who booked before that it got easier.', stage: 'planned', waitsFor: ['ticket-pdf', 'help-article'] },
  ]
}

/** A plan for any goal you type */
function planFor(goal: string): [CoordinationTask, Script][] {
  const id = `${Date.now()}`
  const of = (key: string, title: string, description: string, script: Script, waitsFor?: string[]): [CoordinationTask, Script] =>
    [{ id: `${id}-${key}`, title, description, stage: 'planned', waitsFor: waitsFor?.map(w => `${id}-${w}`), steps: [{ label: `Planned for “${goal}”`, agent: 'planner', at: Date.now() }] }, script]
  return [
    of('brief', 'Write the brief', 'One page on what it is for and when it is done.', { to: 'writer', build: ['Cutting it to one page'] }),
    of('facts', 'Collect the facts', 'What we know already, and what is missing.', { to: 'builder', build: ['Going through the numbers'] }),
    of('flow', 'Design the steps', 'The way through it, screen by screen.', { to: 'designer', build: ['Sketching the steps'] }, ['brief']),
    of('service', 'Build the service', 'The part that does the work.', { to: 'builder', build: ['Writing the first tests', 'Making them pass'] }, ['facts']),
    of('screens', 'Build the screens', 'The part people see.', { to: 'builder', build: ['Putting the screens together'], ask: 'OK to publish it?' }, ['flow', 'service']),
    of('news', 'Announce it', 'A short note to everyone who asked for it.', { to: 'writer', build: ['Writing the first lines'] }, ['screens']),
  ]
}

const TURN = 7
const HAND_OUT = 3
const PLANNING = 2400

/** Plays the team: agents work through their column, the reviewer checks, the lead hands out what is left */
export function useSampleTeam() {
  const goal = ref(SAMPLE_GOAL)
  const tasks = shallowRef<CoordinationTask[]>(sampleTasks(Date.now()))
  let scripts: Record<string, Script> = { ...SCRIPTS }
  // Seconds an agent has been at a task, and the tasks you already answered or that ask only once
  let spent: Record<string, number> = {}
  let answered = new Set<string>()
  let seconds = 0
  let paused = false
  let timer: ReturnType<typeof setInterval> | undefined
  let plan: ReturnType<typeof setTimeout> | undefined

  function set(id: string, change: Partial<CoordinationTask>, step?: string, agent?: string) {
    tasks.value = tasks.value.map(t => (t.id === id ? { ...t, ...change, steps: step ? [...(t.steps ?? []), { label: step, agent, at: Date.now() }] : t.steps } : t))
  }
  const ready = (t: CoordinationTask) => t.stage === 'planned' && !t.waitsFor?.some(id => tasks.value.some(o => o.id === id && o.stage !== 'done'))
  const note = (notes: string[], at: number, of: number) => notes[Math.min(notes.length - 1, Math.floor((at / of) * notes.length))]

  function finish(t: CoordinationTask) {
    set(t.id, { stage: 'done', agent: t.by?.at(-1) ?? t.agent, note: undefined, needsYou: false, elapsed: t.startedAt ? (Date.now() - t.startedAt) / 1000 : undefined }, 'Checked and approved', 'reviewer')
  }

  function work(agent: string) {
    const mine = tasks.value.filter(t => t.agent === agent)
    const review = agent === 'reviewer' ? mine.find(t => t.stage === 'review' && !t.needsYou) : undefined
    if (review) {
      const script = scripts[review.id] ?? {}
      const at = spent[`r:${review.id}`] = (spent[`r:${review.id}`] ?? 0) + 1
      if (at >= TURN) {
        if (script.ask && !answered.has(review.id)) set(review.id, { needsYou: true, note: script.ask }, 'Checked – needs your OK', 'reviewer')
        else finish(review)
      }
      else if (at > 1) {
        const text = note(script.review ?? ['Going over every change'], at, TURN)
        if (review.note !== text) set(review.id, { note: text })
      }
      return
    }
    const building = mine.find(t => t.stage === 'building')
    if (!building) {
      const next = mine.find(ready)
      if (next) set(next.id, { stage: 'building', startedAt: Date.now(), note: scripts[next.id]?.build?.[0] ?? 'Getting started' }, 'Started on it', agent)
      return
    }
    const script = scripts[building.id] ?? {}
    const length = script.seconds ?? 2 * TURN
    const at = spent[building.id] = (spent[building.id] ?? 0) + 1
    if (at >= length) {
      delete spent[building.id]
      if (agent === 'reviewer') finish(building)
      else set(building.id, { stage: 'review', agent: 'reviewer', by: [...(building.by ?? []), agent], note: undefined, startedAt: Date.now() }, 'Finished, handed over for review', agent)
      return
    }
    const text = at > 2 && script.build ? note(script.build, at, length) : building.note
    if (text !== building.note) set(building.id, { note: text })
  }

  function tick() {
    if (paused) return
    seconds++
    for (const id of ['builder', 'designer', 'writer', 'reviewer']) work(id)
    if (seconds % HAND_OUT) return
    const next = tasks.value.find(t => !t.agent && t.stage === 'planned' && scripts[t.id]?.to)
    if (next) set(next.id, { agent: scripts[next.id]!.to }, 'Handed out', 'planner')
  }

  function assign(task: CoordinationTask, agent: string | undefined) {
    delete spent[task.id]
    // Yours to hand out from now on
    scripts = { ...scripts, [task.id]: { ...scripts[task.id], to: undefined } }
    set(task.id, { agent, stage: 'planned', note: undefined, needsYou: false, startedAt: undefined }, agent ? 'You handed it over' : 'You took it back')
  }
  function approve(task: CoordinationTask) {
    answered.add(task.id)
    set(task.id, { stage: 'done', agent: task.by?.at(-1) ?? task.agent, note: undefined, needsYou: false, elapsed: task.startedAt ? (Date.now() - task.startedAt) / 1000 : undefined }, 'You approved it')
  }
  function sendBack(task: CoordinationTask) {
    delete spent[`r:${task.id}`]
    set(task.id, { stage: 'planned', agent: task.by?.at(-1) ?? task.agent, note: undefined, needsYou: false, startedAt: undefined }, 'You sent it back')
  }
  function start(next: string) {
    paused = true
    goal.value = next
    clearTimeout(plan)
    plan = setTimeout(() => {
      const made = planFor(next)
      scripts = Object.fromEntries(made.map(([t, s]) => [t.id, s]))
      spent = {}
      answered = new Set()
      seconds = 0
      tasks.value = made.map(([t]) => t)
      paused = false
    }, PLANNING)
  }

  onMounted(() => (timer = setInterval(tick, 1000)))
  onBeforeUnmount(() => {
    clearInterval(timer)
    clearTimeout(plan)
  })
  return { goal, tasks, assign, approve, sendBack, start }
}
