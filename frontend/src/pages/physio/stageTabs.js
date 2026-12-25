// What is open before a payment (backend physioStatus.js accessStage); after it, everything
export const STAGE_TABS = {
  demo: ['start', 'verification', 'help', 'feedback'],
  verify: ['verification', 'help', 'feedback'],
  explore: ['custom', 'templates', 'start', 'verification', 'billing', 'aid', 'help', 'feedback'],
  pay: ['billing', 'aid', 'help', 'feedback'],
}
