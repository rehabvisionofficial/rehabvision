// =============================================================================
// columns.js — text tables written one phrase per line, all languages side by
// side: key: [en, fr, ar, hyw, es, de, it, tr]. columns(table) turns one into
// { en: {...}, fr: {...}, … } as uiStrings expects. A phrase with {0} or {name}
// becomes a function: {0} is its first argument, {name} a field of the first.
// =============================================================================

export const LANG_ORDER = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr']
export const slots = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join()

const phrase = (text) => {
  if (typeof text !== 'string' || !slots(text)) return text
  return (...args) => text.replace(/\{(\w+)\}/g, (_, k) => (/^\d+$/.test(k) ? args[k] : args[0][k]))
}
const pick = (node, i) => (Array.isArray(node)
  ? (Array.isArray(node[i]) ? node[i].map(phrase) : phrase(node[i]))
  : Object.fromEntries(Object.entries(node).map(([k, v]) => [k, pick(v, i)])))

export const columns = (table) => Object.fromEntries(LANG_ORDER.map((l, i) => [l, pick(table, i)]))
