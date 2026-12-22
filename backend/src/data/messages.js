// =============================================================================
// messages.js — sending a message between a patient and their physio. The
// routes check who may write to whom; this checks the text, makes a repeated
// send give one message, and puts a patient's question on the review list.
// =============================================================================

import mongoose from 'mongoose'
import Message, { MAX_MESSAGE } from '../models/Message.js'
import Session from '../models/Session.js'
import { reviewMessage } from './reviews.js'

export const CLIENT_ID = /^[\w-]{8,64}$/

// "Seen" only covers what was on the screen ({ upTo } = the newest message shown), not
// one that arrived a second later. Without it: everything.
export function shownUpTo(body) {
  const at = body?.upTo ? new Date(body.upTo) : null
  return at && !Number.isNaN(at.getTime()) ? { sentAt: { $lte: at } } : {}
}

export async function sendMessage({ from, author, patient, physio, body }) {
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text || text.length > MAX_MESSAGE) return { status: 400, error: `Write a message (max ${MAX_MESSAGE} characters)` }
  if (typeof body.clientId !== 'string' || !CLIENT_ID.test(body.clientId)) return { status: 400, error: 'Invalid message' }
  let session = null
  if (body.session) {
    session = mongoose.isObjectIdOrHexString(body.session) && await Session.findOne({ _id: body.session, patient }).select('_id')
    if (!session) return { status: 400, error: 'Invalid message' }
  }
  const same = { patient, physio, from, clientId: body.clientId }
  try {
    const message = await Message.create({ ...same, authorName: author.name, text, session: session?._id ?? null })
    if (from === 'patient') await reviewMessage(message)
    return { message }
  } catch (e) {
    if (e.code !== 11000) throw e
    return { message: await Message.findOne(same) } // already sent: the first reply got lost
  }
}
