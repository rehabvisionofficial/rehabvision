// plural('ar')(3, { one, two, few, many, other }) -> the right form, with # replaced
// by the number. The browser knows each language's rules (Intl.PluralRules).
export function plural(locale) {
  const rules = new Intl.PluralRules(locale)
  return (n, forms) => (forms[rules.select(n)] ?? forms.other).replace('#', n)
}
