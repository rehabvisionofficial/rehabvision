// Opens every closed part (More.jsx) around a field, then puts the cursor in it.
// A field in a closed part can't take the focus, so "fix this" would lead nowhere.
export function reveal(field, then) {
  if (!field) return
  for (let el = field.parentElement?.closest('details'); el; el = el.parentElement?.closest('details')) el.open = true // More.jsx notices
  // the part takes a few frames to open; before that the field refuses the focus
  const go = (tries) => { field.focus(); if (document.activeElement === field || !tries) then?.(); else requestAnimationFrame(() => go(tries - 1)) }
  requestAnimationFrame(() => go(30))
}
