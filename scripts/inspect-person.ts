// What the family's log says about one person's access, from «الرقم» (their number,
// shown under their name since version 1.43, p00 for the root admin; or their id as
// the log holds it), or the person whose phone joined last:
//   node scripts/inspect-person.ts --id p161
//   node scripts/inspect-person.ts --newest
//   node scripts/inspect-person.ts --numbers        only how the numbers stand (counts)
//   node scripts/inspect-person.ts --id p161 --api http://localhost:8787 --link data/secrets/invite-local.txt
// It only reads, as sync-family.ts does: it downloads the encrypted log and opens
// it with the root admin's link (read inside this script, never printed); any
// attempt to write is refused. It runs the app's own replay. It prints counts,
// dates, the kind of each device and how it joined, never a name or a key: their
// place (sex, alive, a key seat, view all), each phone or browser (how it was
// added, when; how many women's keys it should hold and how many it was handed),
// their invites, and the last entries about their devices.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { needSite, siteUrl } from './site.ts';
import { createServer } from 'vite';

const { values } = parseArgs({
  options: {
    id: { type: 'string' },
    newest: { type: 'boolean', default: false },
    numbers: { type: 'boolean', default: false },
    api: { type: 'string', ...(siteUrl() ? { default: siteUrl() } : {}) },
    link: { type: 'string' },
  },
});
if (!values.id && !values.newest && !values.numbers) throw new Error('which person? --id <their «الرقم»>, or --newest (or --numbers)');
const api = needSite(values.api);
const local = /^http:\/\/(localhost|127\.)/.test(api);
const linkFile = path.resolve(values.link ?? `data/secrets/invite-${local ? 'local' : 'live'}.txt`);
const link = (await fs.readFile(linkFile, 'utf8')).split('\n').map(l => l.trim()).find(l => l.includes('/#join='));
if (!link) throw new Error(`no admin link in ${path.relative('.', linkFile)}`);

// just enough of a browser for the app's store (as in sync-family.ts); only reads go out
const mem = new Map<string, string>();
const g = globalThis as Record<string, unknown>;
g.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  key: (i: number) => [...mem.keys()][i] ?? null,
  clear: () => mem.clear(),
  get length() {
    return mem.size;
  },
};
g.location = { hash: link.slice(link.indexOf('#')), pathname: '/', origin: api, href: api + '/' };
g.history = { replaceState() {} };
g.document = { hidden: true, addEventListener() {}, removeEventListener() {} };
g.window = globalThis;
g.addEventListener = () => {};
const realFetch = globalThis.fetch;
g.fetch = (url: string, init?: RequestInit) => ((init?.method ?? 'GET') !== 'GET' ? Promise.reject(new Error('inspect-person only reads')) : realFetch(url.startsWith('/') ? api + url : url, init));

// the replay as the store holds it (never written back to the app's code)
const vite = await createServer({
  configFile: false, root: path.resolve('.'), logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null },
  plugins: [{ name: 'inspect', transform: (code: string, id: string) => (id.endsWith('/src/data/store.ts') ? code + '\nexport const __inspect = () => ({ backend, r: backend ? replayOf(backend) : null, readershipOf });' : undefined) }],
});
const store = await vite.ssrLoadModule('/src/data/store.ts');
const { readersOf } = await vite.ssrLoadModule('/src/data/snapshot.ts');
const fail = async (msg: string) => {
  await vite.close();
  console.error(msg);
  process.exit(1);
};
const until = Date.now() + 60_000;
while (!store.getState().base.family.name && Date.now() < until) await new Promise(r => setTimeout(r, 200));
if (!store.getState().rootAdmin) await fail('the family did not open with the root admin link');
const { backend, r, readershipOf } = store.__inspect();
if (!r) await fail('the log did not replay');

type Info = { key: string; person: string; at: number; via: string; label: string | null; backup?: boolean };
type Inv = { key: string; person: string; at: number; status: string; device?: string; from?: string };
const info = r.deviceInfo as Map<string, Info>;
const st = store.getState();
if (values.numbers) {
  // how the numbers stand: every number once, the chart's own kept, the others above the highest
  const ids = [...st.graph.nodes.keys()] as string[];
  const shown = ids.map(x => store.numberOf(st, x) as string);
  const own = ids.filter(x => /^p\d+$/.test(x));
  const top = Math.max(...own.map(x => +x.slice(1)));
  const others = ids.filter(x => !/^p\d+$/.test(x) && x !== st.adminPerson);
  const nums = others.map(x => +store.numberOf(st, x).slice(1));
  console.log(`people ${ids.length} · numbers shown ${new Set(shown).size} (each once: ${new Set(shown).size === ids.length})`);
  console.log(`the chart's own kept: ${own.filter(x => x !== st.adminPerson).every(x => store.numberOf(st, x) === x)} (${own.length}, up to p${top})`);
  console.log(`the others: ${others.length}, p${Math.min(...nums)}–p${Math.max(...nums)}, all above p${top}: ${nums.every(k => k > top)}`);
  console.log(`the root admin's own place: ${st.adminPerson ? store.numberOf(st, st.adminPerson) : 'none linked'}`);
  await vite.close();
  process.exit(0);
}
let id = values.id ? (store.byNumber(st, values.id) ?? values.id.trim().replace(/^#/, '')) : '';
if (values.newest) {
  const last = [...info.values()].sort((a, b) => b.at - a.at)[0];
  if (!last) await fail('no device has joined');
  id = last.person;
}
const n = r.graph.nodes.get(id);
if (!n) await fail(`no one with the number or id ${values.id ?? id} in the tree (removed, merged into another, or mistyped)`);

const day = (t?: number) => (t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '-');
const seat = (r.seats as { holder: string; tier: string }[]).find(x => x.holder === id);
const women = [...r.graph.nodes.values()].filter((w: { sex: string; sealed?: unknown }) => w.sex === 'f' && w.sealed).map((w: { id: string }) => w.id);
const want = r.epoch ? (readersOf(r.graph, readershipOf(r), women) as Map<string, Set<string>>) : new Map<string, Set<string>>();
const keys = (k: string) => {
  if (!r.epoch) return '';
  const w = want.get(k)?.size ?? 0;
  const got = r.given.get(k) as Set<string> | undefined;
  const missing = [...(want.get(k) ?? [])].filter(x => !got?.has(x)).length;
  return ` · women's keys: should hold ${w}, handed ${got?.size ?? 0}${missing ? `, MISSING ${missing}` : ''}`;
};

console.log(`person ${store.numberOf(st, id)} (id ${id})${values.newest ? ' (whose phone joined last)' : ''}`);
console.log(`  ${n.sex === 'f' ? 'woman' : 'man'}${n.external ? ', from outside the family' : ''}${n.dead ? ', departed' : ''}${n.familyRoot ? ', the family root' : ''}`);
console.log(`  key seat: ${seat ? seat.tier : 'none'} · view all: ${r.viewAll.has(id) ? 'yes' : 'no'} · the root admin's own place: ${r.adminPerson === id ? 'yes' : 'no'}`);
if (r.epoch) console.log(`  per-person keys since ${day(r.epoch.at)} · women sealed: ${women.length}`);

const devs = [...info.values()].filter(d => (r.devices as Map<string, string>).get(d.key) === id).sort((a, b) => a.at - b.at);
console.log(`devices: ${devs.length}`);
// a device's name only as the app makes it (browser · system); one its owner renamed may hold a name
const kind = (d: Info) => (d.backup ? 'recovery kit key' : !d.label ? 'unnamed' : /^[A-Za-z][A-Za-z ]* · [A-Za-z][A-Za-z ]*$/.test(d.label) ? d.label : 'renamed by its owner');
for (const d of devs) console.log(`  ${kind(d)} · added ${day(d.at)} by ${d.via === 'add' ? 'one of their devices' : d.via === 'self' ? 'the root admin linking his own phone' : 'an invite'}${keys(d.key)}`);
const invs = (r.invites as Inv[]).filter(i => i.person === id).sort((a, b) => a.at - b.at);
console.log(`invites: ${invs.length}`);
for (const i of invs) {
  const joined = i.device ? devs.findIndex(d => d.key === i.device) : -1;
  console.log(`  made ${day(i.at)} by ${i.from ? 'one of their devices' : 'the root admin'} · ${i.status}${joined >= 0 ? ` (device ${joined + 1} above)` : ''}${i.status === 'pending' ? keys(i.key) : ''}`);
}

// the last entries about their devices and invites, as the root admin's keys open them
const mine = new Set([...devs.map(d => d.key), ...invs.map(i => i.key)]);
const items = backend.items as { p: { type: string; to?: Record<string, { ids: string[] }>; act?: { key?: string; device?: string } } | null; at: number; pub: string }[];
const about = items
  .map((it, k) => ({ it, k }))
  .filter(({ it }) => it.p && (mine.has(it.pub) || (it.p.type === 'pkeys' && Object.keys(it.p.to ?? {}).some(x => mine.has(x))) || [it.p.act?.key, it.p.act?.device].some(x => x && mine.has(x))))
  .slice(-12);
console.log(`last entries about their devices: ${about.length}`);
for (const { it, k } of about) {
  const who = it.pub === r.adminPub ? 'root admin' : devs.some(d => d.key === it.pub) ? `their device ${devs.findIndex(d => d.key === it.pub) + 1}` : invs.some(i => i.key === it.pub) ? 'their invite' : 'another phone';
  const extra = it.p!.type === 'pkeys' ? `: ${Object.entries(it.p!.to ?? {}).filter(([x]) => mine.has(x)).map(([, v]) => v.ids.length).join(' + ')} keys to them` : it.p!.type === 'device' || it.p!.type === 'admin' ? ` (${(it.p as { act?: { kind?: string } }).act?.kind ?? ''})` : '';
  console.log(`  #${k} ${day(it.at)} ${it.p!.type}${extra} · by ${who}`);
}
await vite.close();
process.exit(0);
