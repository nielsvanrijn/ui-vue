import { computed, reactive, ref } from 'vue'
import { SUGGESTIONS, WATER_GOAL, drinksAt, habitsAt, type HabitItem, type HabitMoment } from './data'

/** One day of one person; both phones read and write the same one */
export function createHabitDay(moment: HabitMoment) {
  const habits = ref<HabitItem[]>(habitsAt(moment))
  const drinks = ref<number[]>(drinksAt(moment))

  const water = computed(() => drinks.value.reduce((sum, ml) => sum + ml, 0))
  const total = computed(() => habits.value.length + 1)
  const done = computed(() => habits.value.filter(h => h.done).length + (water.value >= WATER_GOAL ? 1 : 0))

  return reactive({
    habits,
    water,
    drinks,
    total,
    done,
    complete: computed(() => done.value === total.value),
    toggle(id: string) {
      const habit = habits.value.find(h => h.id === id)
      if (habit) habit.done = !habit.done
    },
    drink(ml: number) {
      drinks.value.push(ml)
    },
    undoDrink: () => drinks.value.pop(),
    /** Adds a suggested habit, or takes it off again */
    toggleSuggestion(id: string) {
      const found = SUGGESTIONS.find(s => s.id === id)
      if (habits.value.some(h => h.id === id)) habits.value = habits.value.filter(h => h.id !== id)
      else if (found) habits.value.push({ ...found, streak: 0, best: 0, missed: Array.from({ length: 31 }, (_, i) => i + 1), done: false })
    },
  })
}

export type HabitDay = ReturnType<typeof createHabitDay>

/** Days in a row, today included once done */
export const daysOf = (habit: HabitItem) => habit.streak + (habit.done ? 1 : 0)
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
