// What is open before a payment (backend physioStatus.js accessStage); after it, everything
export const STAGE_TABS = {
  demo: ['start', 'verification', 'feedback'],
  verify: ['verification', 'feedback'],
  explore: ['custom', 'templates', 'start', 'verification', 'billing', 'aid', 'feedback'],
  pay: ['billing', 'aid', 'feedback'],
}
