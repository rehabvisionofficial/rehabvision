// =============================================================================
// Invoice.js — one invoice per confirmed subscription payment, emailed to the
// physio (config/billingMail.js). Numbers run in order per year:
// RV-2026-0001, RV-2026-0002, ... (a counter document per year; a number is
// used up even if saving that invoice then fails, so a rare gap is possible).
// The invoice keeps a copy of who was billed and the price at that moment, so
// later profile or price changes never alter an invoice already sent.
// =============================================================================

import mongoose from 'mongoose'

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false })
const Counter = mongoose.models.Counter ?? mongoose.model('Counter', counterSchema)

const invoiceSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true },
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    issuedAt: { type: Date, required: true },
    billedTo: { name: String, email: String, publicId: String, clinic: String },
    plan: { type: String, required: true },
    months: { type: Number, required: true },
    periodFrom: { type: Date, required: true },
    periodTo: { type: Date, required: true },
    list: Number,          // plan price per month before discounts
    discountPct: Number,   // aid (capped); older invoices: regional discount + aid
    monthly: Number,       // price per month actually charged
    total: { type: Number, required: true }, // amount paid, USD
    method: { type: String, default: 'whish' },
    reference: String,
  },
  { timestamps: true },
)

const Invoice = mongoose.model('Invoice', invoiceSchema)
export default Invoice

export const formatInvoiceNumber = (year, seq) => `RV-${year}-${String(seq).padStart(4, '0')}`

export async function nextInvoiceNumber(date = new Date()) {
  const year = date.getUTCFullYear()
  const c = await Counter.findOneAndUpdate({ _id: `invoice-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' })
  return formatInvoiceNumber(year, c.seq)
}
