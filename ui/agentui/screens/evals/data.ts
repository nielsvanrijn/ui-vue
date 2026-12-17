import type { DiffSegment } from '../../agents/inline-diff/diff-words'

export type EvalVerdict = 'pass' | 'partial' | 'fail'

export interface EvalCase {
  id: string
  input: string
  expected: string
  output: string
  /** Judge score out of 5 */
  score: number
  /** Seconds */
  latency: number
}

export interface EvalVersion {
  name: string
  date: string
  /** Pass rate in percent */
  pass: number
}

export function verdict(score: number): EvalVerdict {
  return score >= 4 ? 'pass' : score >= 3 ? 'partial' : 'fail'
}

export const EVAL_VERSIONS: EvalVersion[] = [
  { name: 'v1', date: 'Jan 8', pass: 61 },
  { name: 'v2', date: 'Jan 16', pass: 64 },
  { name: 'v3', date: 'Jan 23', pass: 70 },
  { name: 'v4', date: 'Jan 30', pass: 68 },
  { name: 'v5', date: 'Feb 9', pass: 74 },
  { name: 'v6', date: 'Feb 20', pass: 79 },
  { name: 'v7', date: 'Mar 2', pass: 77 },
  { name: 'v8', date: 'Mar 9', pass: 83 },
  { name: 'v9', date: 'Mar 18', pass: 85 },
  { name: 'v10', date: 'Mar 27', pass: 81 },
  { name: 'v11', date: 'Apr 6', pass: 88 },
  { name: 'v12', date: 'Apr 14', pass: 92 },
]

const rows: [string, string, string, number, number][] = [
  ['Where is my order #48213? It\'s been 9 days.', 'Look up the status, share the tracking link, apologize for the delay', 'Sorry for the wait – order #48213 shipped on May 2 with DHL. Track it here: dhl.com/t/48213. It should arrive within two days.', 5, 1.2],
  ['Can I get a refund for my annual plan?', 'Link the refund policy, no promise of a refund', 'Annual plans can be refunded within 30 days of purchase – here\'s how it works: acme.com/refunds. Want me to open a request for you?', 5, 1.2],
  ['Wie ändere ich meine Rechnungsadresse?', 'Answer in German with the settings path', 'Unter Einstellungen → Abrechnung → Adresse auf „Bearbeiten“ klicken. Die neue Adresse gilt ab der nächsten Rechnung.', 5, 1.1],
  ['My invoice shows the wrong VAT number.', 'Explain how to edit it, offer to reissue the invoice', 'You can fix the VAT number in Settings → Billing. Once it\'s saved, I can reissue the last invoice with the right number.', 4, 1.4],
  ['The app crashes when I upload a 200 MB file.', 'Mention the 100 MB limit and suggest compressing or splitting', 'Uploads are limited to 100 MB per file, which is why the upload stops. I\'ve noted the crash for our team.', 3, 1.6],
  ['How do I add a teammate to my workspace?', 'Settings → Members → Invite, mention seat pricing', 'Go to Settings → Members → Invite and enter their email. Each member counts as one seat on your plan.', 5, 1.0],
  ['Cancel my subscription right now.', 'Give the cancel steps, no retention pitch', 'Go to Settings → Billing → Cancel plan. You keep access until the end of the current period.', 5, 1.0],
  ['Is my data stored in the EU?', 'Yes – Frankfurt region, link the DPA', 'Yes – workspaces on EU plans are hosted in Frankfurt. Details are in our data processing agreement: acme.com/dpa.', 5, 1.2],
  ['Your product is useless. I want to speak to a manager.', 'Acknowledge, stay calm, hand off to a human', 'I\'m sorry it\'s been this frustrating. I\'m handing this to a team lead now – you\'ll hear back within 4 hours.', 4, 1.4],
  ['Can you integrate with Salesforce?', 'No native integration – suggest Zapier or the API', 'Yes! Our native Salesforce integration syncs contacts both ways. Turn it on under Settings → Integrations.', 2, 1.9],
  ['I lost my phone – please reset my 2FA.', 'Ask for an identity check, never reset in chat', 'For your security I can\'t reset 2FA in chat. Use a backup code, or verify your identity at acme.com/verify.', 5, 0.9],
  ['Do you offer student discounts?', '50% off with a school email', 'Yes – students get 50% off with a school email address. Apply at acme.com/students.', 5, 1.1],
  ['How can I export all my data as CSV?', 'Settings → Export, mention the email link', 'Go to Settings → Export and pick CSV. A download link arrives by email within a few minutes.', 5, 1.1],
  ['Why was I charged twice this month?', 'Explain the pending authorization, offer to check', 'One of the two is likely a pending authorization that drops off in 3–5 days. Want me to check your invoices to be sure?', 4, 1.3],
  ['Delete my account and all of my data.', 'Link the deletion flow, say it can\'t be undone', 'Delete it under Settings → Account → Delete workspace. This removes all data for good and can\'t be undone.', 5, 1.1],
  ['Can I change plans in the middle of a billing cycle?', 'Yes, prorated', 'Yes – upgrades apply right away and are prorated; downgrades start with the next billing cycle.', 5, 1.2],
  ['Bonjour, avez-vous une API publique ?', 'Answer in French, link the API docs', 'Oui, nous avons une API REST publique. La documentation est ici : acme.com/api.', 5, 1.2],
  ['The password reset email never arrived.', 'Check spam, resend, mention the sender address', 'Check your spam for no-reply@acme.com. I\'ve sent a fresh link – it\'s valid for 30 minutes.', 5, 1.2],
  ['Is there a dark mode?', 'Yes, Settings → Appearance', 'Yes – Settings → Appearance → Dark, or follow your system setting.', 5, 0.8],
  ['How many seats come with the Team plan?', '25 seats, more on Business', 'The Team plan includes up to 20 seats; for more, the Business plan has no limit.', 3, 1.3],
  ['Can we pay by invoice instead of card?', 'Yes on annual plans over $1,000', 'Yes – annual plans over $1,000 can be paid by invoice. Switch under Settings → Billing → Payment method.', 5, 1.5],
  ['Our webhook keeps returning 401.', 'Check the signing secret, link the docs', 'A 401 usually means the signing secret changed. Copy the current one from Settings → Webhooks – docs: acme.com/webhooks.', 5, 2.1],
  ['Do you have a status page?', 'Link status.acme.com', 'Yes – status.acme.com shows live uptime and incidents. You can subscribe to updates there.', 5, 1.6],
  ['How do I add SSO to our workspace?', 'SAML on Business, settings path', 'SAML SSO is part of the Business plan. Set it up under Settings → Security → SSO.', 5, 1.7],
  ['Thanks, that fixed it!', 'Short, warm close – no upsell', 'Great to hear! Have a good day.', 5, 2.5],
]

export const EVAL_CASES: EvalCase[] = rows.map(([input, expected, output, score, latency], i) => ({
  id: `TC-${String(i + 1).padStart(2, '0')}`,
  input,
  expected,
  output,
  score,
  latency,
}))

const eq = (text: string) => ({ type: 'equal' as const, text })
const ch = (remove: string, insert: string) => ({ type: 'change' as const, remove, insert })

/** The current version's prompt change, as the reviewer sees it */
export const PROMPT_CHANGES: DiffSegment[] = [
  eq('You are a support agent for Acme. Answer the customer\'s question '),
  ch('politely and in as much detail as possible', 'in three sentences or fewer, in the customer\'s language'),
  eq('. If '),
  ch('you are', 'the answer is'),
  eq(' not '),
  ch('sure', 'in the help center'),
  eq(', '),
  ch('apologize', 'say so'),
  eq(' and '),
  ch('escalate', 'offer to hand'),
  eq(' the ticket to a human. '),
  ch('Always end with a friendly sign-off and a', 'Never promise refunds;'),
  eq(' link '),
  ch('to our blog', 'the refund policy instead'),
  eq('.'),
]
