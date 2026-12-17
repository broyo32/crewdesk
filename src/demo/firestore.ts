// In-memory stand-in for firebase/firestore, used only by `npm run demo` to
// click through the app without a Firebase project. Not shipped to production.
/* eslint-disable @typescript-eslint/no-explicit-any */

export class Timestamp {
  constructor(public seconds: number, public nanoseconds = 0) {}
  static fromDate(d: Date) { return new Timestamp(Math.floor(d.getTime() / 1000), (d.getTime() % 1000) * 1e6); }
  static fromMillis(ms: number) { return Timestamp.fromDate(new Date(ms)); }
  static now() { return Timestamp.fromDate(new Date()); }
  toDate() { return new Date(this.toMillis()); }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
}

type Sentinel = { __s: 'ts' } | { __s: 'inc'; n: number } | { __s: 'union'; v: any[] } | { __s: 'remove'; v: any[] } | { __s: 'del' };
export const serverTimestamp = (): any => ({ __s: 'ts' });
export const increment = (n: number): any => ({ __s: 'inc', n });
export const arrayUnion = (...v: any[]): any => ({ __s: 'union', v });
export const arrayRemove = (...v: any[]): any => ({ __s: 'remove', v });
export const deleteField = (): any => ({ __s: 'del' });

const store = new Map<string, Record<string, any>>();
const listeners = new Set<() => void>();
let seq = 0;
const newId = () => `d${Date.now().toString(36)}${(seq++).toString(36)}`;
const notify = () => setTimeout(() => listeners.forEach((l) => l()), 0);

export const initializeFirestore = () => ({});
export const getFirestore = () => ({});
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
export const connectFirestoreEmulator = () => {};

interface Ref { type: 'doc' | 'collection'; path: string; id: string; parent?: Ref }
const join = (parts: any[]) => parts.flatMap((p) => (typeof p === 'string' ? p.split('/') : p?.path ? p.path.split('/') : [])).filter(Boolean).join('/');

export function collection(base: any, ...segs: string[]): any {
  const path = join([base, ...segs]);
  return { type: 'collection', path, id: path.split('/').pop() };
}
export function doc(base: any, ...segs: string[]): any {
  let path = join([base, ...segs]);
  if (path.split('/').length % 2 === 1) path = `${path}/${newId()}`;
  return { type: 'doc', path, id: path.split('/').pop() };
}

interface Q { ref: Ref; where: [string, string, any][]; order: [string, string][]; limit?: number }
export const where = (f: string, op: string, v: any) => ({ k: 'where', f, op, v });
export const orderBy = (f: string, dir = 'asc') => ({ k: 'order', f, dir });
export const limit = (n: number) => ({ k: 'limit', n });
export function query(ref: any, ...cs: any[]): Q {
  return {
    ref,
    where: cs.filter((c) => c.k === 'where').map((c) => [c.f, c.op, c.v]),
    order: cs.filter((c) => c.k === 'order').map((c) => [c.f, c.dir]),
    limit: cs.find((c) => c.k === 'limit')?.n,
  };
}

const cmpVal = (a: any) => (a instanceof Timestamp ? a.toMillis() : a);
const get = (o: any, f: string) => f.split('.').reduce((x, k) => x?.[k], o);

function run(q: Q) {
  const prefix = q.ref.path + '/';
  let rows = [...store.entries()].filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'));
  for (const [f, op, v] of q.where) {
    rows = rows.filter(([, d]) => {
      const x = cmpVal(get(d, f));
      const y = cmpVal(v);
      if (op === '==') return x === y;
      if (op === 'array-contains') return Array.isArray(get(d, f)) && get(d, f).includes(v);
      if (op === '>=') return x >= y;
      if (op === '<=') return x <= y;
      return true;
    });
  }
  for (const [f, dir] of [...q.order].reverse()) {
    rows.sort(([, a], [, b]) => {
      const x = cmpVal(get(a, f)), y = cmpVal(get(b, f));
      const r = x < y ? -1 : x > y ? 1 : 0;
      return dir === 'desc' ? -r : r;
    });
  }
  if (q.limit) rows = rows.slice(0, q.limit);
  return rows.map(([p, d]) => snap(p, d));
}

function snap(path: string, data: any) {
  return { id: path.split('/').pop()!, ref: { type: 'doc', path, id: path.split('/').pop() }, exists: () => data !== undefined, data: () => (data === undefined ? undefined : structuredCopy(data)), get: (f: string) => get(data, f) };
}

function structuredCopy(d: any): any {
  if (d instanceof Timestamp) return d;
  if (Array.isArray(d)) return d.map(structuredCopy);
  if (d && typeof d === 'object') return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, structuredCopy(v)]));
  return d;
}

function resolve(cur: any, v: any): any {
  const s = v as Sentinel;
  if (s && typeof s === 'object' && '__s' in s) {
    if (s.__s === 'ts') return Timestamp.now();
    if (s.__s === 'inc') return (typeof cur === 'number' ? cur : 0) + s.n;
    if (s.__s === 'union') return [...new Set([...(cur ?? []), ...s.v])];
    if (s.__s === 'remove') return (cur ?? []).filter((x: any) => !s.v.includes(x));
    if (s.__s === 'del') return undefined;
  }
  if (v && typeof v === 'object' && !(v instanceof Timestamp) && !Array.isArray(v)) {
    const base = cur && typeof cur === 'object' && !Array.isArray(cur) ? { ...cur } : {};
    for (const [k, x] of Object.entries(v)) {
      const r = resolve(base[k], x);
      if (r === undefined) delete base[k];
      else base[k] = r;
    }
    return base;
  }
  return v;
}

function write(path: string, data: any, merge: boolean) {
  store.set(path, merge ? resolve(store.get(path) ?? {}, data) : resolve({}, data));
}

function update(path: string, data: any) {
  const cur = store.get(path);
  if (!cur) throw new Error(`No document to update: ${path}`);
  const next = structuredCopy(cur);
  for (const [k, v] of Object.entries(data)) {
    const keys = k.split('.');
    let o = next;
    keys.slice(0, -1).forEach((kk) => (o = o[kk] ??= {}));
    const last = keys[keys.length - 1];
    // Like Firestore, updateDoc replaces a map field whole (only setDoc merge deep-merges).
    const plain = v && typeof v === 'object' && !(v instanceof Timestamp) && !Array.isArray(v) && !('__s' in (v as object));
    const r = resolve(plain ? undefined : o[last], v);
    if (r === undefined) delete o[last];
    else o[last] = r;
  }
  store.set(path, next);
}

export async function setDoc(ref: any, data: any, opts?: { merge?: boolean }) { write(ref.path, data, !!opts?.merge); notify(); }
export async function updateDoc(ref: any, data: any) { update(ref.path, data); notify(); }
export async function deleteDoc(ref: any) { store.delete(ref.path); notify(); }
export async function addDoc(col: any, data: any) { const ref = doc(col); write(ref.path, data, false); notify(); return ref; }
export async function getDoc(ref: any) { return snap(ref.path, store.get(ref.path)); }
export async function getDocs(target: any) {
  const q: Q = target.ref ? target : { ref: target, where: [], order: [] };
  const docs = run(q);
  return { docs, empty: docs.length === 0, size: docs.length };
}

export function writeBatch() {
  const ops: (() => void)[] = [];
  return {
    set: (ref: any, d: any, o?: any) => { ops.push(() => write(ref.path, d, !!o?.merge)); },
    update: (ref: any, d: any) => { ops.push(() => update(ref.path, d)); },
    delete: (ref: any) => { ops.push(() => store.delete(ref.path)); },
    commit: async () => { ops.forEach((o) => o()); notify(); },
  };
}

export function onSnapshot(target: any, next: (s: any) => void, _err?: (e: any) => void) {
  const emit = () => {
    if (target.type === 'doc') next(snap(target.path, store.get(target.path)));
    else {
      const q: Q = target.ref ? target : { ref: target, where: [], order: [] };
      const docs = run(q);
      next({ docs, empty: docs.length === 0, size: docs.length });
    }
  };
  listeners.add(emit);
  setTimeout(emit, 0);
  return () => listeners.delete(emit);
}

export type DocumentData = Record<string, any>;
export type Query<_T = any> = any;
export type DocumentReference = any;
