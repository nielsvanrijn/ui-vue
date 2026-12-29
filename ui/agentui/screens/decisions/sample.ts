import { h } from 'vue'
import { woman44 } from '../../portraits'
import SampleArt from './SampleArt.vue'
import SampleBudget from './SampleBudget.vue'
import type { DecisionItem } from './decisions'

const art = (kind: 'plain' | 'split' | 'night' | 'before' | 'after') => () => h(SampleArt, { kind })

const BOOK_DIFF = `@@ -21,8 +21,12 @@
 export async function book(slot: Slot, guest: Guest) {
   const room = await rooms.find(slot.roomId);
-  const booking = await db.bookings.insert({ slot, guest });
-  await calendar.push(booking);
+  // Hold the slot first: the second request waits, then finds it taken
+  const booking = await db.transaction(async (tx) => {
+    const free = await tx.slots.lock(slot.id);
+    if (!free) throw new SlotTaken(\`\${room.name} is taken\`);
+    return tx.bookings.insert({ slot, guest });
+  });
+  await calendar.push(booking);
   return booking;
 }
`
const FORM_DIFF = `@@ -9,7 +9,12 @@
 export function BookButton({ slot, guest }: Props) {
+  const [taken, setTaken] = useState(false);
+  const submit = () => book(slot, guest).catch((e) => {
+    if (e instanceof SlotTaken) setTaken(true);
+    else throw e;
+  });
   return (
-    <Button onClick={() => book(slot, guest)}>
-      Book this room
+    <Button onClick={submit} disabled={taken}>
+      {taken ? "Just taken" : "Book this room"}
     </Button>
   );
 }
`

const MIN = 60_000

/** The demo's five questions, asked relative to `now` */
export function sampleItems(now: number): DecisionItem[] {
  return [
    {
      id: 'double-booking',
      question: 'Send this apology to Iris about Saturday?',
      context: 'Two groups got the same room. A free session is what you gave the last time this happened, so I offered one.',
      agent: { id: 'support', name: 'Support agent', color: '#0190fe' },
      at: now - 6 * MIN,
      content: [{
        type: 'email',
        to: { name: 'Iris Vermeer', email: 'iris@oakandloom.example', avatar: woman44 },
        subject: 'Re: Someone else was in our room',
        body: `Hi Iris,

That should not have happened, and I'm sorry. You booked the Garden Room for 10:00 on Saturday, and our calendar gave it to a second group a minute later.

Your next session is on us. The credit is already in your account and it doesn't run out.

We found the cause: two bookings in the same second could both go through. The fix goes live today.

If you'd like the same room next Saturday, reply with a time and I'll hold it for you.

Kind regards,
Alex`,
        replyTo: {
          from: { name: 'Iris Vermeer', avatar: woman44 },
          at: 'Today, 8:15',
          text: 'We arrived with nine people and there was another class in our room. We did our workshop in the hallway. How can this happen when I have a confirmation?',
        },
      }],
      primary: { label: 'Send email', done: 'Email sent' },
      secondary: { label: 'Don\'t send', done: 'Not sent' },
    },
    {
      id: 'slot-lock',
      question: 'Merge the fix for the double bookings?',
      context: 'A slot is now held while it is being booked. The second guest sees that the room was just taken.',
      agent: { id: 'code', name: 'Code agent', color: '#a651f0' },
      at: now - 21 * MIN,
      content: [
        { type: 'code', files: [{ path: 'src/booking/book.ts', diff: BOOK_DIFF }, { path: 'src/booking/BookButton.tsx', diff: FORM_DIFF }] },
        {
          type: 'images',
          label: 'Screenshots',
          mode: 'compare',
          images: [{ id: 'before', label: 'Before', node: art('before') }, { id: 'after', label: 'After', node: art('after') }],
        },
      ],
      primary: { label: 'Merge', done: 'Merged' },
      secondary: { label: 'Close', done: 'Closed' },
    },
    {
      id: 'landing',
      question: 'Which page welcomes new studios?',
      context: 'They make the same promise. I\'d take the second one: people see the calendar before they scroll.',
      agent: { id: 'design', name: 'Design agent', color: '#ee3e9e' },
      at: now - 52 * MIN,
      content: [{
        type: 'images',
        mode: 'pick',
        recommended: 'split',
        images: [
          { id: 'plain', label: 'Plain', node: art('plain'), note: 'Words first, calendar below' },
          { id: 'split', label: 'Side by side', node: art('split') },
          { id: 'night', label: 'Evening', node: art('night'), note: 'Dark, with the week as lights' },
        ],
      }],
      primary: { label: 'Use this one', done: 'Page picked' },
      secondary: { label: 'None of them', done: 'None picked' },
    },
    {
      id: 'contract',
      question: 'Accept Oak & Loom\'s changes to the contract?',
      context: 'Three changes. The payment term and the photo clause are fine. The cancellation window is shorter than you usually allow.',
      agent: { id: 'legal', name: 'Legal agent', color: '#f28a2e' },
      at: now - 3 * 60 * MIN,
      content: [{
        type: 'document',
        title: 'Room rental agreement',
        meta: 'Oak & Loom · version 2',
        sections: [
          { heading: '3. Payment', text: ['Larkspur sends one invoice at the end of each month. Oak & Loom pays it within ', { id: 'term', remove: '14 days', insert: '30 days' }, ' of the invoice date.'] },
          { heading: '5. Use of the rooms', text: ['The rooms are left as they were found. ', { id: 'photos', insert: 'Oak & Loom may take photos of its own workshops and publish them with the name of the studio.' }, ' Open flames are not allowed.'] },
          { heading: '8. Cancelling', text: ['A session can be cancelled free of charge until ', { id: 'cancel', remove: 'seven days', insert: '24 hours' }, ' before it starts. After that the full price is due, unless the room is booked again.'] },
        ],
      }],
      primary: { label: 'Accept', done: 'Accepted' },
      secondary: { label: 'Turn down', done: 'Turned down' },
    },
    {
      id: 'budget',
      question: 'Raise the January ad budget to €4,500?',
      context: 'The money runs out on Thursday, and new studios still sign up for less than your limit.',
      agent: { id: 'ads', name: 'Ads agent', color: '#13b3a0' },
      at: now - 6 * 60 * MIN,
      content: [{ type: 'custom', icon: 'i-hugeicons-chart-histogram', node: SampleBudget }],
      primary: { label: 'Raise budget', done: 'Budget raised' },
      secondary: { label: 'Keep €3,000', done: 'Budget kept' },
    },
  ]
}
