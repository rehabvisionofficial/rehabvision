// The home page's general questions, with the real prices filled in (texts: i18n/seo.js)
import { PLANS } from '../billing/pricing'

export const faqOf = (t) => [t.faq[0], [t.faqCostTitle, t.faqCost(PLANS)], ...t.faq.slice(1)]
