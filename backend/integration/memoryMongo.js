// =============================================================================
// memoryMongo.js — a small stand-in for MongoDB, for the integration tests and
// the local test server only. Mongoose and all of our own code run unchanged; the
// data lives in this process and is gone when it ends.
// It knows only the operators this backend uses and THROWS on any other, so a
// test can't pass because something was silently ignored. Unique indexes (also
// partial and sparse ones) are enforced. It is not MongoDB: locking, query plans
// and index builds still need a check against a real staging database.
// =============================================================================

import mongoose from 'mongoose'

const { BSON, MongoServerError } = mongoose.mongo
const copy = (d) => BSON.deserialize(BSON.serialize(d, { ignoreUndefined: false }), { promoteBuffers: true })
const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
const unsupported = (what) => { throw new Error(`memoryMongo: ${what} is not supported`) }

// Comparable value: ids as text, dates as numbers
const raw = (v) => (v?._bsontype === 'ObjectId' ? `oid:${v.toHexString()}` : v instanceof Date ? v.getTime() : v)
const kind = (v) => (v == null ? 'null' : v?._bsontype === 'ObjectId' ? 'oid' : v instanceof Date ? 'date' : Array.isArray(v) ? 'array' : typeof v)
const same = (a, b) => {
  if (a == null || b == null) return a == null && b == null
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (isPlain(a) && isPlain(b)) return JSON.stringify(a) === JSON.stringify(b)
  return kind(a) === kind(b) && raw(a) === raw(b)
}
const RANK = { null: 0, number: 1, string: 2, object: 3, array: 4, oid: 5, boolean: 6, date: 7 }
const compare = (a, b) => {
  const [ka, kb] = [kind(a), kind(b)]
  if (ka !== kb) return RANK[ka] - RANK[kb]
  const [x, y] = [raw(a), raw(b)]
  return x < y ? -1 : x > y ? 1 : 0
}

// Every value at a dotted path, going through arrays like MongoDB does
function valuesAt(doc, path) {
  let now = [doc]
  for (const part of path.split('.')) {
    const next = []
    for (const v of now) {
      if (Array.isArray(v)) {
        if (/^\d+$/.test(part) && part in v) next.push(v[part])
        for (const x of v) if (isPlain(x) && part in x) next.push(x[part])
      } else if (isPlain(v) && part in v) next.push(v[part])
    }
    now = next
  }
  return now
}

const isOps = (c) => isPlain(c) && Object.keys(c).some((k) => k.startsWith('$'))
function testValue(values, cond) {
  const flat = values.flatMap((v) => (Array.isArray(v) ? [v, ...v] : [v]))
  const eq = (x) => (x instanceof RegExp ? flat.some((v) => typeof v === 'string' && new RegExp(x.source, x.flags).test(v)) : x == null ? !values.length || flat.some((v) => v == null) : flat.some((v) => same(v, x)))
  if (!isOps(cond)) return eq(cond)
  const cmp = (ok) => (x) => flat.some((v) => kind(v) === kind(x) && x != null && ok(compare(v, x)))
  const ops = {
    $eq: eq, $ne: (x) => !eq(x), $in: (x) => x.some(eq), $nin: (x) => !x.some(eq),
    $gt: cmp((c) => c > 0), $gte: cmp((c) => c >= 0), $lt: cmp((c) => c < 0), $lte: cmp((c) => c <= 0),
    $exists: (x) => Boolean(x) === values.length > 0,
    $type: (x) => flat.some((v) => kind(v) === (x === 'objectId' ? 'oid' : x)),
    $size: (x) => values.some((v) => Array.isArray(v) && v.length === x),
    $not: (x) => !testValue(values, x),
    $elemMatch: (x) => values.some((v) => Array.isArray(v) && v.some((e) => (isOps(x) ? testValue([e], x) : matches(e, x)))),
    $regex: (x) => eq(new RegExp(x, cond.$options ?? '')), $options: () => true,
  }
  return Object.entries(cond).every(([op, x]) => (ops[op] ?? unsupported(op))(x))
}
export function matches(doc, filter = {}) {
  return Object.entries(filter).every(([k, c]) => {
    if (k === '$and') return c.every((f) => matches(doc, f))
    if (k === '$or') return c.some((f) => matches(doc, f))
    if (k === '$nor') return !c.some((f) => matches(doc, f))
    if (k.startsWith('$')) unsupported(k)
    return testValue(valuesAt(doc, k), c)
  })
}

// ---- Updates ----------------------------------------------------------------
function parentOf(doc, path, make) {
  const parts = path.split('.')
  let o = doc
  for (const p of parts.slice(0, -1)) {
    if (p.startsWith('$')) unsupported(`positional path ${path}`)
    if (o[p] == null) { if (!make) return [null]; o[p] = {} }
    o = o[p]
  }
  if (parts.at(-1).startsWith('$')) unsupported(`positional path ${path}`)
  return [o, parts.at(-1)]
}
const set = (doc, path, v) => { const [o, k] = parentOf(doc, path, true); o[k] = v }
const get = (doc, path) => { const [o, k] = parentOf(doc, path); return o?.[k] }
function applyUpdate(doc, update, inserting) {
  if (Array.isArray(update)) unsupported('update pipelines')
  if (!isOps(update)) unsupported('replacement updates')
  for (const [op, fields] of Object.entries(update)) {
    for (const [path, v] of Object.entries(fields)) {
      if (op === '$set' || (op === '$setOnInsert' && inserting)) set(doc, path, v)
      else if (op === '$setOnInsert') continue
      else if (op === '$unset') { const [o, k] = parentOf(doc, path); if (o) delete o[k] }
      else if (op === '$inc') set(doc, path, (get(doc, path) ?? 0) + v)
      else if (op === '$max' || op === '$min') { const old = get(doc, path); if (old === undefined || (op === '$max' ? compare(v, old) > 0 : compare(v, old) < 0)) set(doc, path, v) }
      else if (op === '$push' || op === '$addToSet') {
        const add = isPlain(v) && '$each' in v ? v.$each : [v]
        if (isPlain(v)) for (const k of Object.keys(v)) if (k.startsWith('$') && !['$each', '$slice'].includes(k)) unsupported(`$push ${k}`)
        let list = [...(get(doc, path) ?? [])]
        for (const x of add) if (op === '$push' || !list.some((y) => same(x, y))) list.push(x)
        if (isPlain(v) && v.$slice != null) list = v.$slice < 0 ? list.slice(v.$slice) : list.slice(0, v.$slice)
        set(doc, path, list)
      } else if (op === '$pull') set(doc, path, (get(doc, path) ?? []).filter((x) => !(isPlain(v) ? (isOps(v) ? testValue([x], v) : matches(x, v)) : same(x, v))))
      else unsupported(op)
    }
  }
}

function project(doc, spec) {
  if (!spec || !Object.keys(spec).length) return doc
  const keys = Object.keys(spec)
  const take = keys.some((k) => k !== '_id' && spec[k])
  if (!take && keys.some((k) => k !== '_id' || !spec[k])) {
    const out = doc
    for (const k of keys) if (!spec[k]) drop(out, k.split('.'))
    return out
  }
  const out = {}
  if (spec._id !== 0 && spec._id !== false && '_id' in doc) out._id = doc._id
  for (const k of keys) if (spec[k] && k !== '_id') { if (typeof spec[k] !== 'number' && spec[k] !== true) unsupported('computed projections'); pickPath(doc, out, k.split('.')) }
  return out
}
function drop(o, [k, ...rest]) {
  if (Array.isArray(o)) return o.forEach((x) => drop(x, [k, ...rest]))
  if (!isPlain(o)) return
  if (rest.length) drop(o[k], rest)
  else delete o[k]
}
function pickPath(from, to, [k, ...rest]) {
  if (!isPlain(from) || !(k in from)) return
  if (!rest.length) { to[k] = from[k]; return }
  if (Array.isArray(from[k])) { to[k] ??= from[k].map(() => ({})); from[k].forEach((x, i) => pickPath(x, to[k][i], rest)) }
  else if (isPlain(from[k])) { to[k] ??= {}; pickPath(from[k], to[k], rest) }
}
const sorter = (spec) => {
  const list = spec instanceof Map ? [...spec] : Object.entries(spec)
  return (a, b) => { for (const [k, dir] of list) { const c = compare(valuesAt(a, k)[0], valuesAt(b, k)[0]); if (c) return c * (Number(dir) || 1) } return 0 }
}

// ---- Aggregation (the few stages and expressions used here) --------------------
function expr(e, doc) {
  if (typeof e === 'string' && e.startsWith('$')) return valuesAt(doc, e.slice(1))[0]
  if (!isOps(e)) return isPlain(e) ? Object.fromEntries(Object.entries(e).map(([k, v]) => [k, expr(v, doc)])) : e
  const [op, a] = Object.entries(e)[0]
  if (op === '$ifNull') return expr(a[0], doc) ?? expr(a[1], doc)
  if (op === '$cond') return expr(a[0], doc) ? expr(a[1], doc) : expr(a[2], doc)
  if (['$gte', '$gt', '$lte', '$lt', '$eq'].includes(op)) { const c = compare(expr(a[0], doc), expr(a[1], doc)); return { $gte: c >= 0, $gt: c > 0, $lte: c <= 0, $lt: c < 0, $eq: c === 0 }[op] }
  return unsupported(op)
}
function group(docs, { _id, ...fields }) {
  const groups = new Map()
  for (const d of docs) {
    const id = expr(_id, d) ?? null
    const key = `${kind(id)}:${isPlain(id) ? JSON.stringify(id) : raw(id)}`
    if (!groups.has(key)) groups.set(key, { id, docs: [] })
    groups.get(key).docs.push(d)
  }
  return [...groups.values()].map((g) => {
    const out = { _id: g.id }
    for (const [name, acc] of Object.entries(fields)) {
      const [op, e] = Object.entries(acc)[0]
      const vals = g.docs.map((d) => expr(e, d))
      if (op === '$sum') out[name] = vals.reduce((n, v) => n + (typeof v === 'number' ? v : 0), 0)
      else if (op === '$max') out[name] = vals.filter((v) => v != null).sort(compare).at(-1) ?? null
      else if (op === '$push') out[name] = vals.filter((v) => v !== undefined)
      else unsupported(op)
    }
    return out
  })
}

class Cursor {
  constructor(run) { this.run = run; this.o = {} }
  sort(s) { this.o.sort = s; return this }
  limit(n) { this.o.limit = n; return this }
  skip(n) { this.o.skip = n; return this }
  async toArray() { return this.run(this.o) }
  async next() { this.list ??= await this.toArray(); return this.list.shift() ?? null }
  async close() {}
  async * [Symbol.asyncIterator]() { yield* await this.toArray() }
}

class Collection {
  constructor(name) { this.collectionName = name; this.docs = []; this.unique = [] }
  #find(filter, { sort, skip = 0, limit = 0, projection } = {}) {
    let out = this.docs.filter((d) => matches(d, filter))
    if (sort && (sort instanceof Map ? sort.size : Object.keys(sort).length)) out = [...out].sort(sorter(sort))
    out = out.slice(skip, limit ? skip + Math.abs(limit) : undefined)
    return projection === false ? out : out.map((d) => project(copy(d), projection))
  }
  #check(doc, self) {
    for (const { key, name, partial, sparse } of this.unique) {
      const paths = Object.keys(key)
      if (partial && !matches(doc, partial)) continue
      if (sparse && paths.every((p) => !valuesAt(doc, p).length)) continue
      const clash = this.docs.find((d) => d !== self && (!partial || matches(d, partial)) && paths.every((p) => same(valuesAt(d, p)[0], valuesAt(doc, p)[0])))
      if (clash) throw Object.assign(new MongoServerError({ message: `E11000 duplicate key error collection: ${this.collectionName} index: ${name}`, code: 11000 }), { code: 11000, keyPattern: key, keyValue: Object.fromEntries(paths.map((p) => [p, valuesAt(doc, p)[0]])) })
    }
    if (this.docs.some((d) => d !== self && same(d._id, doc._id))) throw Object.assign(new MongoServerError({ message: 'E11000 duplicate key error index: _id_', code: 11000 }), { code: 11000, keyPattern: { _id: 1 } })
  }
  #insert(d) { const doc = copy(d); doc._id ??= new BSON.ObjectId(); this.#check(doc); this.docs.push(doc); return doc }
  // One document changes completely or not at all
  #change(old, update) {
    const next = copy(old)
    applyUpdate(next, copy(update))
    this.#check(next, old)
    const changed = !Buffer.from(BSON.serialize(next)).equals(Buffer.from(BSON.serialize(old)))
    this.docs[this.docs.indexOf(old)] = next
    return { next, changed }
  }
  #upsert(filter, update) {
    const doc = {}
    for (const [k, v] of Object.entries(filter)) if (!k.startsWith('$') && !isOps(v)) set(doc, k, v)
      else if (isOps(v) && '$eq' in v) set(doc, k, v.$eq)
    applyUpdate(doc, update, true)
    return this.#insert(doc)
  }
  find(filter = {}, options = {}) { return new Cursor((o) => this.#find(filter, { ...options, ...o })) }
  async findOne(filter = {}, options = {}) { return this.#find(filter, { ...options, limit: 1 })[0] ?? null }
  async insertOne(doc) { return { acknowledged: true, insertedId: this.#insert(doc)._id } }
  async insertMany(docs) { const ids = docs.map((d) => this.#insert(d)._id); return { acknowledged: true, insertedCount: ids.length, insertedIds: ids } }
  async #update(filter, update, options, many) {
    const hits = this.#find(filter, { projection: false, limit: many ? 0 : 1 })
    if (!hits.length && options?.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: this.#upsert(filter, update)._id }
    let modifiedCount = 0
    for (const h of hits) if (this.#change(h, update).changed) modifiedCount += 1
    return { acknowledged: true, matchedCount: hits.length, modifiedCount, upsertedCount: 0, upsertedId: null }
  }
  async updateOne(f, u, o) { return this.#update(f, u, o, false) }
  async updateMany(f, u, o) { return this.#update(f, u, o, true) }
  async findOneAndUpdate(filter, update, o = {}) {
    const [hit] = this.#find(filter, { projection: false, sort: o.sort, limit: 1 })
    let value = null
    if (hit) { const { next } = this.#change(hit, update); value = o.returnDocument === 'after' ? next : hit }
    else if (o.upsert) { const made = this.#upsert(filter, update); value = o.returnDocument === 'after' ? made : null }
    value &&= project(copy(value), o.projection)
    return o.includeResultMetadata ? { value, ok: 1, lastErrorObject: { updatedExisting: Boolean(hit), n: value ? 1 : 0 } } : value
  }
  async findOneAndDelete(filter, o = {}) {
    const [hit] = this.#find(filter, { projection: false, sort: o.sort, limit: 1 })
    if (hit) this.docs.splice(this.docs.indexOf(hit), 1)
    return o.includeResultMetadata ? { value: hit ?? null, ok: 1 } : hit ?? null
  }
  #delete(filter, limit) { const hits = this.#find(filter, { projection: false, limit }); this.docs = this.docs.filter((d) => !hits.includes(d)); return { acknowledged: true, deletedCount: hits.length } }
  async deleteOne(f) { return this.#delete(f, 1) }
  async deleteMany(f) { return this.#delete(f, 0) }
  async countDocuments(filter, o = {}) { return this.#find(filter, { projection: false, limit: o.limit, skip: o.skip }).length }
  async estimatedDocumentCount() { return this.docs.length }
  async distinct(path, filter) {
    const out = []
    for (const v of this.#find(filter, { projection: false }).flatMap((d) => valuesAt(d, path)).flat()) if (!out.some((x) => same(x, v))) out.push(v)
    return out
  }
  aggregate(pipeline) {
    return new Cursor(() => {
      let docs = this.docs.map(copy)
      for (const stage of pipeline) {
        const [op, a] = Object.entries(stage)[0]
        if (op === '$match') docs = docs.filter((d) => matches(d, a))
        else if (op === '$group') docs = group(docs, a)
        else if (op === '$sort') docs.sort(sorter(a))
        else if (op === '$limit') docs = docs.slice(0, a)
        else if (op === '$project') docs = docs.map((d) => project(d, a))
        else unsupported(op)
      }
      return docs
    })
  }
  async createIndex(key, o = {}) {
    const name = o.name ?? Object.entries(key).flat().join('_')
    if (o.unique && !this.unique.some((u) => u.name === name)) this.unique.push({ key, name, partial: o.partialFilterExpression, sparse: o.sparse })
    return name
  }
}

// Mongoose connects to this instead of a server
export function useMemoryMongo() {
  const collections = new Map()
  const db = {
    databaseName: 'memory',
    collection: (name) => { if (!collections.has(name)) collections.set(name, new Collection(name)); return collections.get(name) },
    createCollection: async (name) => db.collection(name),
    listCollections: () => new Cursor(() => [...collections.keys()].map((name) => ({ name }))),
  }
  class MemoryClient {
    db() { return db }
    setMaxListeners() { return this }
    on() { return this }
    removeListener() { return this }
    async connect() { return this }
    async close() {}
  }
  mongoose.connection.constructor.prototype.createClient = async function createClient() {
    const client = new MemoryClient()
    this.readyState = mongoose.STATES.connecting
    this.client = client
    this.db = db
    this.name = db.databaseName
    this.onOpen()
    return this
  }
  return db
}
