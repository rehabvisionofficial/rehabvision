// =============================================================================
// waitlistMail.js — tells a patient on the waitlist that a physiotherapist in
// their region is taking new patients, in their app language (unknown -> English).
// Have every translation checked by a native speaker.
// =============================================================================

import { sendMail } from './mailer.js'
import { clientUrl } from './deploy.js'
import { directoryEmailText } from './directoryEmailText.js'
import { leaveToken } from '../data/waitlist.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const TEXT = {
  en: {
    subject: (r) => `Physiotherapists taking new patients: ${r}`,
    body: (r) => `You joined the RehabVision waitlist. At least one physiotherapist in your region (${r}) can take new patients right now.`,
    how: 'Open the list, choose a physiotherapist and contact them. If they accept you as a patient, they send you an invite link. Places can fill up.',
    button: 'See physiotherapists', leave: 'Don’t want these emails? Leave the waitlist:',
  },
  fr: {
    subject: (r) => `Des kinésithérapeutes acceptent de nouveaux patients : ${r}`,
    body: (r) => `Vous êtes inscrit(e) sur la liste d’attente de RehabVision. Au moins un kinésithérapeute de votre région (${r}) peut accepter de nouveaux patients en ce moment.`,
    how: 'Ouvrez la liste, choisissez un kinésithérapeute et contactez-le. S’il vous accepte comme patient, il vous envoie un lien d’invitation. Les places peuvent se remplir.',
    button: 'Voir les kinésithérapeutes', leave: 'Vous ne voulez plus ces e-mails ? Quittez la liste d’attente :',
  },
  ar: {
    subject: (r) => `معالجون فيزيائيون يستقبلون مرضى جدداً: ${r}`,
    body: (r) => `لقد انضممت إلى قائمة الانتظار في RehabVision. يوجد في منطقتك (${r}) معالج فيزيائي واحد على الأقل يمكنه استقبال مرضى جدد الآن.`,
    how: 'افتح القائمة واختر معالجاً فيزيائياً وتواصل معه. إذا قبلك كمريض، يرسل إليك رابط دعوة. قد تمتلئ الأماكن.',
    button: 'عرض المعالجين الفيزيائيين', leave: 'لا تريد هذه الرسائل؟ غادر قائمة الانتظار:',
  },
  hyw: {
    subject: (r) => `Նոր հիւանդներ ընդունող ֆիզիոթերափիսթներ՝ ${r}`,
    body: (r) => `Դուք արձանագրուած էք RehabVision-ի սպասման ցանկին վրայ։ Ձեր շրջանին մէջ (${r}) առնուազն մէկ ֆիզիոթերափիսթ այս պահուն կրնայ նոր հիւանդներ ընդունիլ։`,
    how: 'Բացէք ցանկը, ընտրեցէք ֆիզիոթերափիսթ մը եւ կապուեցէք անոր հետ։ Եթէ ձեզ ընդունի որպէս հիւանդ, ձեզի հրաւէրի կապ մը կը ղրկէ։ Տեղերը կրնան լեցուիլ։',
    button: 'Տեսնել ֆիզիոթերափիսթները', leave: 'Չէ՞ք ուզեր այս նամակները։ Ձգեցէք սպասման ցանկը՝',
  },
  es: {
    subject: (r) => `Fisioterapeutas que aceptan nuevos pacientes: ${r}`,
    body: (r) => `Te apuntaste a la lista de espera de RehabVision. Al menos un fisioterapeuta de tu región (${r}) puede aceptar nuevos pacientes ahora mismo.`,
    how: 'Abre la lista, elige un fisioterapeuta y ponte en contacto. Si te acepta como paciente, te envía un enlace de invitación. Las plazas pueden llenarse.',
    button: 'Ver fisioterapeutas', leave: '¿No quieres estos correos? Sal de la lista de espera:',
  },
  de: {
    subject: (r) => `Physiotherapeuten mit freien Plätzen: ${r}`,
    body: (r) => `Du stehst auf der Warteliste von RehabVision. Mindestens eine Physiotherapeutin oder ein Physiotherapeut in deiner Region (${r}) kann gerade neue Patienten aufnehmen.`,
    how: 'Öffne die Liste, wähle jemanden aus und nimm Kontakt auf. Wenn du als Patient angenommen wirst, bekommst du einen Einladungslink. Die Plätze können schnell belegt sein.',
    button: 'Physiotherapeuten ansehen', leave: 'Du möchtest diese E-Mails nicht? Verlasse die Warteliste:',
  },
  it: {
    subject: (r) => `Fisioterapisti che accettano nuovi pazienti: ${r}`,
    body: (r) => `Ti sei iscritto alla lista d’attesa di RehabVision. Almeno un fisioterapista nella tua regione (${r}) può accettare nuovi pazienti in questo momento.`,
    how: 'Apri l’elenco, scegli un fisioterapista e contattalo. Se ti accetta come paziente, ti invia un link di invito. I posti possono esaurirsi.',
    button: 'Vedi i fisioterapisti', leave: 'Non vuoi queste email? Esci dalla lista d’attesa:',
  },
  tr: {
    subject: (r) => `Yeni hasta kabul eden fizyoterapistler: ${r}`,
    body: (r) => `RehabVision bekleme listesine katıldınız. Bölgenizde (${r}) en az bir fizyoterapist şu anda yeni hasta kabul edebiliyor.`,
    how: 'Listeyi açın, bir fizyoterapist seçin ve onunla iletişime geçin. Sizi hasta olarak kabul ederse size bir davet bağlantısı gönderir. Yerler dolabilir.',
    button: 'Fizyoterapistleri gör', leave: 'Bu e-postaları istemiyor musunuz? Bekleme listesinden çıkın:',
  },
}
export const WAITLIST_EMAIL_LANGS = Object.keys(TEXT)

export function composeWaitlistEmail(patient) {
  const T = TEXT[patient.lang] ?? TEXT.en
  const D = directoryEmailText(patient.lang) // greeting, region names
  const region = D.regions[patient.region]
  const link = `${clientUrl()}/physios?region=${patient.region}`
  const leave = `${clientUrl()}/waitlist?leave=${leaveToken(patient._id)}`
  const subject = T.subject(region)
  const text = [D.hi(patient.name), '', T.body(region), T.how, '', link, '', `${T.leave} ${leave}`].join('\n')
  const html = `
    <div dir="${D.dir}" style="font-family:system-ui,sans-serif;max-width:520px;color:#14323A">
      <h2 style="margin:0 0 16px">${esc(subject)}</h2>
      <p>${esc(D.hi(patient.name))}</p>
      <p>${esc(T.body(region))}</p>
      <p>${esc(T.how)}</p>
      <p style="margin:24px 0"><a href="${esc(link)}" style="background:#0F7B6C;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(T.button)}</a></p>
      <p style="font-size:13px;color:#4D6870">${esc(D.paste)}<br><span dir="ltr">${esc(link)}</span></p>
      <p style="font-size:13px;color:#4D6870">${esc(T.leave)}<br><a href="${esc(leave)}" style="color:#0F7B6C;word-break:break-all" dir="ltr">${esc(leave)}</a></p>
    </div>`
  return { to: patient.email, subject, text, html }
}

export const sendWaitlistEmail = (patient) => sendMail(composeWaitlistEmail(patient))
