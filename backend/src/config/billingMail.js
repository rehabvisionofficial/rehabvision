// =============================================================================
// billingMail.js — account emails to the physio, in their own app
// language (User.lang, unknown -> English):
//   verificationSent / Approved / Rejected   documents sent, review decision
//   paymentReceived  they sent Whish payment details (invoice follows on confirm)
//   confirmed  the review team confirmed a Whish payment (with the invoice)
//   rejected   the transfer could not be found
//   cancelled  the physio cancelled their subscription
//   paymentDue  reminder a few days before the paid time ends
//               (info: { amount, until, pausedFrom }; see data/paymentReminders.js)
//
// composeBillingEmail only builds { to, subject, text, html } (tested in
// billingMail.test.js); sendBillingEmail sends it in the background and never
// fails the request that triggered it.
// =============================================================================

import { sendMail } from './mailer.js'
import { clientUrl } from './deploy.js'
import { billingEmailText } from './billingEmailText.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const amount = (n) => (Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(2))

// The physio's dashboard tab where they pay and manage their subscription
export const billingLink = () => `${clientUrl()}/?tab=billing`

export const SELLER = { name: 'RehabVision', email: 'rehabvisionofficial@gmail.com', web: 'rehabvision.org' }

// The invoice itself, as plain text and as an HTML table (email-safe inline styles)
function invoiceParts(T, inv, date) {
  const I = T.invoice
  const plan = I.plans[inv.plan] ?? inv.plan
  const money = (n) => `$${amount(n)}`
  const period = `${date(inv.periodFrom)} – ${date(inv.periodTo)}`
  const priceLine = inv.list != null && inv.monthly != null ? I.priceLine(amount(inv.list), inv.discountPct || 0, amount(inv.monthly)) : null
  const who = [inv.billedTo?.name, inv.billedTo?.clinic, inv.billedTo?.email, inv.billedTo?.publicId && `${I.publicId}: ${inv.billedTo.publicId}`].filter(Boolean)

  const text = [
    `${I.title} ${inv.number} (${I.paid})`,
    `${I.issued}: ${date(inv.issuedAt)}`,
    `${I.seller}: ${SELLER.name}, ${SELLER.email}`,
    `${I.billedTo}: ${who.join(', ')}`,
    '',
    `${I.planLine(plan, inv.months)}`,
    `${I.period}: ${period}`,
    ...(priceLine ? [priceLine] : []),
    `${I.total}: ${money(inv.total)}`,
    `${I.method}: ${I.whish}${inv.reference ? `, ${I.reference}: ${inv.reference}` : ''}`,
    '',
    I.keep,
  ].join('\n')

  const cell = 'padding:8px 0;border-bottom:1px solid #DCE7E5;vertical-align:top'
  const muted = 'color:#4D6870;font-size:13px'
  const html = `
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:24px 0;padding:20px;border:1px solid #DCE7E5;border-radius:16px;border-collapse:separate">
        <tr>
          <td style="font-size:20px;font-weight:700">${esc(I.title)}</td>
          <td style="text-align:end"><span style="background:#E3F4EF;color:#0F7B6C;font-weight:700;font-size:12px;padding:4px 10px;border-radius:999px">${esc(I.paid)}</span></td>
        </tr>
        <tr><td colspan="2" style="padding-top:12px">
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px">
            <tr><td style="${muted}">${esc(I.number)}</td><td style="text-align:end;font-weight:600"><span dir="ltr">${esc(inv.number)}</span></td></tr>
            <tr><td style="${muted}">${esc(I.issued)}</td><td style="text-align:end">${esc(date(inv.issuedAt))}</td></tr>
          </table>
        </td></tr>
        <tr><td colspan="2" style="padding-top:16px">
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px">
            <tr>
              <td style="width:50%;vertical-align:top;padding-inline-end:8px"><div style="${muted}">${esc(I.seller)}</div>${esc(SELLER.name)}<br><span dir="ltr">${esc(SELLER.email)}</span><br><span dir="ltr">${esc(SELLER.web)}</span></td>
              <td style="width:50%;vertical-align:top"><div style="${muted}">${esc(I.billedTo)}</div>${who.map((w) => `<span dir="auto">${esc(w)}</span>`).join('<br>')}</td>
            </tr>
          </table>
        </td></tr>
        <tr><td colspan="2" style="padding-top:16px">
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px">
            <tr><td style="${cell};${muted}">${esc(I.description)}</td><td style="${cell};${muted};text-align:end">${esc(I.amount)}</td></tr>
            <tr>
              <td style="${cell}">${esc(I.planLine(plan, inv.months))}<div style="${muted}">${esc(I.period)}: ${esc(period)}</div>${priceLine ? `<div style="${muted}">${esc(priceLine)}</div>` : ''}</td>
              <td style="${cell};text-align:end;white-space:nowrap">${esc(money(inv.total))}</td>
            </tr>
            <tr><td style="padding-top:12px;font-weight:700">${esc(I.total)}</td><td style="padding-top:12px;text-align:end;font-weight:700;font-size:18px">${esc(money(inv.total))}</td></tr>
          </table>
        </td></tr>
        <tr><td colspan="2" style="padding-top:12px;${muted}">${esc(I.method)}: ${esc(I.whish)}${inv.reference ? ` · ${esc(I.reference)}: <span dir="ltr">${esc(inv.reference)}</span>` : ''}</td></tr>
      </table>
      <p style="${muted}">${esc(I.keep)}</p>`
  return { text, html }
}

export const verificationLink = () => `${clientUrl()}/?tab=verification`

// kind: verificationSent | verificationApproved | verificationRejected
//       | paymentReceived | confirmed | rejected | cancelled
// info: { amount, months, reference, until, invoice?, note? }
export function composeBillingEmail(physio, kind, info = {}) {
  const T = billingEmailText(physio.lang)
  const date = (d) => new Intl.DateTimeFormat(T.locale, { dateStyle: 'long' }).format(new Date(d))
  // Built only for the kind asked for: other kinds need info (dates) this one may not have
  const build = {
    verificationSent: () => [T.verifySentSubject, T.verifySentBody],
    verificationApproved: () => [T.verifyApprovedSubject,
      info.exploreUntil ? T.verifyApprovedWeek(date(info.until), date(info.exploreUntil)) : T.verifyApprovedBody(date(info.until))],
    verificationRejected: () => [T.verifyRejectedSubject, T.verifyRejectedBody],
    paymentReceived: () => [T.payReceivedSubject, T.payReceivedBody(amount(info.amount), info.months, info.reference ?? '')],
    confirmed: () => [T.confirmedSubject, T.confirmedBody(amount(info.amount), info.months, date(info.until))],
    rejected: () => [T.rejectedSubject, T.rejectedBody(info.reference ?? '')],
    cancelled: () => [T.cancelledSubject, T.cancelledBody(date(info.until))],
    paymentDue: () => [T.dueSubject(date(info.until)), T.dueBody(amount(info.amount), date(info.until), date(info.pausedFrom))],
  }
  if (!Object.hasOwn(build, kind)) throw new Error(`Unknown billing email: ${kind}`)
  const content = build[kind]()
  const inv = kind === 'confirmed' && info.invoice ? invoiceParts(T, info.invoice, date) : null
  const [subject, body] = inv ? [T.invoice.subject(info.invoice.number), content[1]] : content
  const verification = kind.startsWith('verification')
  const link = verification ? verificationLink() : billingLink()
  const button = verification ? T.verifyButton : T.button
  const note = kind === 'verificationRejected' && info.note ? info.note : null
  const text = [
    T.hi(physio.name), '', body,
    ...(note ? ['', `${T.noteLabel} ${note}`] : []),
    ...(inv ? ['', inv.text] : []),
    '', link, '', T.footer,
  ].join('\n')
  const html = `
    <div dir="${T.dir}" style="font-family:system-ui,sans-serif;max-width:560px;color:#14323A">
      <h2 style="margin:0 0 16px">${esc(subject)}</h2>
      <p>${esc(T.hi(physio.name))}</p>
      <p>${esc(body)}</p>${inv ? inv.html : ''}
      ${note ? `<p><b>${esc(T.noteLabel)}</b> <span dir="auto">${esc(note)}</span></p>` : ''}
      <p style="margin:24px 0">
        <a href="${esc(link)}" style="background:#0F7B6C;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(button)}</a>
      </p>
      <p style="font-size:13px;color:#4D6870">${esc(T.paste)}<br><span dir="ltr">${esc(link)}</span></p>
      <p style="font-size:13px;color:#4D6870">${esc(T.footer)}</p>
    </div>`
  return { to: physio.email, subject, text, html }
}

export const sendBillingEmail = (physio, kind, info) =>
  Promise.resolve()
    .then(() => sendMail(composeBillingEmail(physio, kind, info)))
    .catch((e) => console.error(`Could not send billing (${kind}) email:`, e.message))
