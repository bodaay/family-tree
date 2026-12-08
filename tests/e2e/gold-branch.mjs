// A gold is to his own main branch what the root admin is to the family
// (design document 1.39). In his branch he gets the root admin's tools
// («ربط أبناء»; and since 1.40 «أدوات حامل المفتاح» row for row as «أدوات
// المشرف»: «تعديل البيانات», «دمج مع…», «نقل إلى أب آخر», «حذف من الشجرة», the
// last shown with why when the root admin alone may remove them; outside his
// branch, a note saying his tools are for his own), and his key alone saves any of its
// changes: a line moved, someone with children removed, a death. A line moved
// into another branch needs the trunk. A request sent before 1.39 keeps the old
// rule (both golds), so the log replays as it did. A silver gets the tools too,
// and what his key does not cover waits for one gold. A gold sees every woman
// of his branch (her key reaches his phone, on a moved family); not those of
// other branches, and a member still sees only by the kinship degree.
//   node gold-branch.mjs BASE admin-link-file [shots-dir]
import { setup, click, wait } from './mar-lib.mjs';
const t = setup();
const { ok } = t;
const mod = (p, path, fn, arg) => p.evaluate((path, src, a) => import(performance.getEntriesByType('resource').map(e => e.name).find(n => new URL(n).pathname === path) ?? path).then(m => new Function('m', 'a', 'return (' + src + ')(m, a)')(m, a)), path, fn.toString(), arg);
const store = (p, fn, arg) => mod(p, '/src/data/store.ts', fn, arg);
const shots = process.argv[4];
const until = async (fn, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(500)) if (await fn()) return true;
  return false;
};
const sync = async (...ps) => { await wait(1200); for (const p of ps) await store(p, m => m.sync()); await wait(800); };
// one entry signed by this phone's own device key, as an app from before 1.39 wrote it
const forge = (p, payload) => p.evaluate(async payload => {
  const url = path => performance.getEntriesByType('resource').map(e => e.name).find(n => new URL(n).pathname === path) ?? path;
  const b = await import(url('/src/data/backend.ts'));
  const log = new b.RemoteLog(b.membership(), items => items.findLast(i => i.p)?.kid ?? null);
  try { await log.append(payload); return 'stored'; } catch (e) { return 'refused: ' + (e instanceof Error ? e.message : String(e)); }
}, payload);
const txBy = (p, title) => store(p, (m, s) => { const x = m.getState().txs.findLast(t => t.title.includes(s)); return x ? { id: x.id, level: x.level, branch: x.branch, status: x.status, approvals: x.approvals.length, rules: x.rules ?? null } : null; }, title);
const seat = async (A, tier, branch, holder) => {
  await store(A, (m, a) => { const s = m.getState(); if (s.seats.some(x => x.holder === a.holder)) m.vacate(a.holder); }, { holder }); await wait(1500);
  await store(A, (m, a) => m.appoint(a.tier, a.branch, a.holder), { tier, branch, holder }); await wait(1800);
};
// the root admin invites someone from the tree; the link is built in the page and never printed
const invite = async (A, id) => {
  await store(A, (m, id) => m.createInvite(id, 'دعوة', true), id); await wait(1500);
  const link = await A.evaluate(() => { const m = JSON.parse(localStorage.getItem('ft-family')); const inv = JSON.parse(localStorage.getItem('ft-invites:' + m.fid) ?? '{}'); const sk = Object.values(inv).pop(); return sk ? `${location.origin}/#join=${m.fid}.${m.key}.i${sk}` : null; });
  await store(A, m => m.set({ inviteOpen: null })); await wait(300);
  return link;
};
const profileTools = (p, id) => store(p, (m, id) => m.set({ profile: id }), id).then(() => wait(800)).then(() => p.evaluate(() => {
  const sec = [...document.querySelectorAll('.page.profile section')].find(x => x.querySelector('h3')?.textContent === 'أدوات حامل المفتاح');
  const del = sec?.querySelector('.prow.delrow');
  return {
    tools: !!sec?.querySelector('.card.keytools'), rows: sec ? [...sec.querySelectorAll('.prow b')].map(b => b.textContent) : [],
    out: sec?.querySelector('.keyout')?.textContent ?? null, del: del ? { off: del.disabled, why: del.querySelector('small')?.textContent ?? '' } : null,
    kidslink: [...document.querySelectorAll('.page.profile button.link')].some(b => b.textContent.includes('ربط أبناء')),
  };
}));
try {
  await t.launch();
  const A = await t.phone('A', t.adminLink);
  await click(A, 'تصفّح أولًا', 'button', 500);

  // the cast, from the made-up family: two living adult men of the biggest branch, ids only
  const C = await mod(A, '/src/data/kinship.ts', async (k) => {
    const st = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => new URL(n).pathname === '/src/data/store.ts'));
    const s = st.getState(), g = s.graph;
    const all = [...g.nodes.values()].filter(n => !n.familyRoot && !n.external);
    const size = b => all.filter(n => n.branch === b).length;
    const branch = [...g.branches].sort((x, y) => size(y) - size(x))[0];
    const other = [...g.branches].find(b => b !== branch);
    const adult = n => n.sex === 'm' && !n.dead && n.by && n.by < 1995 && n.by > 1950 && n.branch === branch && !g.branches.includes(n.id);
    const men = all.filter(adult);
    const gold = men[0].id;
    const silver = men.find(n => n.id !== gold && k.kin(g, gold, n.id)?.deg > 2).id;
    const deg = (a, b) => k.kin(g, a, b)?.deg ?? 99;
    const far = b => all.find(n => n.sex === 'f' && n.branch === b && !n.dead && deg(gold, n.id) > 6 && deg(silver, n.id) > 6)?.id ?? null;
    return { branch, other, gold, silver, farWoman: far(branch), otherWoman: far(other) };
  });
  ok(C.branch && C.gold && C.silver && C.farWoman && C.otherWoman, 'a branch, two men in it, and two women far from the first (one in another branch)');

  const G = await t.phone('G', await invite(A, C.gold));
  ok(await click(G, 'نعم، أنا', '.join button', 2000), 'the first man joins');
  const S = await t.phone('S', await invite(A, C.silver));
  ok(await click(S, 'نعم، أنا', '.join button', 2000), 'the second man joins');

  // people of his branch to work on, picked on the root admin's phone (ids only)
  const pick = () => store(A, (m, a) => {
    const s = m.getState(), g = s.graph;
    const taken = new Set([a.gold, a.silver, ...s.seats.map(x => x.holder), ...s.devices.values()]);
    const lineOf = id => { const out = new Set(); for (let p = id; p; p = g.nodes.get(p)?.parent) out.add(p); return out; };
    const mine = [...g.nodes.values()].filter(n => !n.familyRoot && !n.external && n.branch === a.branch && !g.branches.includes(n.id) && !taken.has(n.id) && ![...lineOf(a.gold)].includes(n.id) && ![...lineOf(a.silver)].includes(n.id));
    const free = mine.filter(n => !g.marriages.some(x => x.husband === n.id || x.wife === n.id));
    const fathers = free.filter(n => n.sex === 'm' && n.kids.length >= 3 && n.kids.every(k => g.nodes.get(k).parent === n.id) && !n.dead);
    const F = fathers[0];
    const leaves = free.filter(n => n.sex === 'm' && !n.kids.length && !n.dead && n.parent !== F?.id);
    const parent = free.find(n => n.sex === 'm' && n.kids.length >= 1 && n.desc <= 3 && n.kids.every(k => !g.nodes.get(k).kids.length) && n.parent && n.id !== F?.id && n.id !== F?.parent && !leaves.slice(0, 6).some(l => l.parent === n.id));
    const away = [...g.nodes.values()].find(n => n.sex === 'm' && !n.external && n.branch === a.other && !n.dead);
    return { leaves: leaves.slice(0, 6).map(n => n.id), fathers: fathers.slice(0, 2).map(n => n.id), parent: parent?.id ?? null, away: away.id };
  }, C);
  let P = await pick();
  ok(P.leaves.length >= 5 && P.fathers.length >= 1 && P.parent, 'leaves, a father of several, and a small family to work on');

  // 1. before his key: no tools
  let x = await profileTools(G, P.leaves[0]);
  ok(!x.tools, 'with no key, no «أدوات حامل المفتاح» on a profile in his branch');

  // 2. gold
  await seat(A, 'gold', C.branch, C.gold);
  ok(await until(() => store(G, m => m.getState().seats.some(x => x.tier === 'gold'))), 'he now holds a gold key in his branch');
  x = await profileTools(G, P.leaves[0]);
  ok(x.tools && x.rows.join('|') === 'تعديل البيانات|دمج مع…|نقل إلى أب آخر|حذف من الشجرة', 'a profile in his branch has «أدوات حامل المفتاح», the root admin\'s rows: edit, merge, move, remove · ' + x.rows.join('، '));
  ok(x.del && !x.del.off && !x.out, 'removing is open there');
  // someone with a phone: the row is there, closed, saying who removes them
  x = await profileTools(G, C.silver);
  ok(x.tools && x.del?.off && x.del.why.includes('مشرف العائلة'), 'on someone with a phone, «حذف من الشجرة» is shown closed, with why · ' + x.del?.why);
  if (shots) { await G.evaluate(() => [...document.querySelectorAll('.page.profile section')].find(x => x.querySelector('h3')?.textContent === 'أدوات حامل المفتاح')?.scrollIntoView({ block: 'center' })); await wait(2500); await G.screenshot({ path: shots + '/gold-tools.png' }); }
  x = await profileTools(G, P.away);
  ok(!x.tools && x.out?.includes('أدواتك لفرع') && x.out.includes('من فرع'), 'not on a profile in another branch, where a note says his tools are for his own · ' + x.out);
  if (shots) { await G.evaluate(() => document.querySelector('.keyout')?.scrollIntoView({ block: 'center' })); await wait(1500); await G.screenshot({ path: shots + '/gold-out.png' }); }

  // 3. «ربط أبناء»: the root admin adds a wife from outside to a father of several; the gold ticks two of his children
  const F = P.fathers[0];
  await mod(A, '/src/data/marriages.ts', (m, id) => m.addSpouse(id, { name: 'زوجة_للربط' }, { status: 'married' }), F); await wait(1500);
  await sync(G);
  x = await profileTools(G, F);
  ok(x.kidslink, 'her card on his profile has «ربط أبناء» for the gold');
  await G.evaluate(() => { const c = [...document.querySelectorAll('.page.profile .card.fam')].find(x => x.textContent.includes('زوجة_للربط')); [...c.querySelectorAll('button.link')].find(b => b.textContent.includes('ربط أبناء'))?.click(); }); await wait(700);
  for (const i of [0, 1]) { await G.evaluate(i => document.querySelectorAll('.addsheet .parentpick .brow')[i]?.click(), i); await wait(300); }
  const sheet = await G.evaluate(() => ({ hint: [...document.querySelectorAll('.addsheet p.hint')].pop()?.textContent ?? '', button: document.querySelector('.addsheet .foot .btn.primary')?.textContent.trim() }));
  ok(sheet.button === 'حفظ' && sheet.hint.includes('بمفتاحك'), 'the sheet: «حفظ», approved with his key · ' + sheet.hint);
  if (shots) await G.screenshot({ path: shots + '/gold-kids.png' });
  await click(G, 'حفظ', '.addsheet .foot button', 1500);
  const W = await store(A, (m, id) => m.getState().graph.marriages.find(x => x.husband === id)?.wife, F);
  ok(await until(async () => { await store(A, m => m.sync()); return store(A, (m, a) => m.getState().graph.nodes.get(a.f).kids.filter(k => m.getState().graph.nodes.get(k).mother === a.w).length === 2, { f: F, w: W }); }), 'two of his children are hers on the root admin\'s phone, with no one else approving');

  // 4. moving a line, in his branch: one gold is enough (it needed both before)
  const [L1, L2, L3, L4, L5] = P.leaves;
  const hint = await store(G, (m, a) => { const c = m.moveChange(a.l, a.to); return m.howSaved(m.getState(), a.l, c.ops).text; }, { l: L1, to: F });
  ok(hint.includes('بمفتاحك'), 'moving one of his branch under another father: saved with his key · ' + hint);
  await store(G, (m, a) => m.movePerson(a.l, a.to), { l: L1, to: F });
  let tx = null;
  ok(await until(async () => (tx = await txBy(A, 'نقل: ')) && tx.status === 'approved'), 'approved at once');
  ok(tx.level === 'critical' && tx.rules === 2 && tx.approvals === 1, 'a critical change, under the rules of 1.39, on one gold\'s approval · ' + JSON.stringify(tx));
  ok(await store(A, (m, a) => m.getState().graph.nodes.get(a.l).father === a.to, { l: L1, to: F }), 'he is under his new father on the root admin\'s phone');

  // 5. into another branch: the trunk
  await store(G, (m, a) => m.movePerson(a.l, a.to), { l: L2, to: P.away });
  ok(await until(async () => (tx = await txBy(A, 'نقل: ')) && tx.status === 'pending'), 'a move into another branch waits');
  ok(tx.level === 'trunk', 'it needs the trunk (both branches) · ' + tx.level);

  // 6. merging two records of one person
  await store(A, (m, a) => { m.addChildTx(a.f, { name: 'مكرر_ذهبي', sex: 'm' }, true); }, { f: F }); await wait(1500);
  await store(A, (m, a) => { m.addChildTx(a.f, { name: 'مكرر_ذهبي', sex: 'm' }, true); }, { f: F }); await wait(1500);
  await sync(G);
  const dup = await store(G, (m, f) => m.getState().graph.nodes.get(f).kids.filter(k => m.getState().graph.nodes.get(k).name === 'مكرر_ذهبي'), F);
  ok(dup.length === 2, 'the same son entered twice');
  await store(G, (m, a) => m.set({ mergeFor: a[0], mergeWith: a[1] }), dup); await wait(800);
  const ms = await G.evaluate(() => ({ hint: [...document.querySelectorAll('.merge p.hint')].pop()?.textContent ?? '', button: document.querySelector('.merge .btn.primary')?.textContent.trim() }));
  ok(ms.button === 'دمج' && ms.hint.includes('بمفتاحك'), 'the merge sheet: «دمج», with his key · ' + ms.hint);
  if (shots) await G.screenshot({ path: shots + '/gold-merge.png' });
  await click(G, 'دمج', '.merge .btn.primary', 1500);
  ok(await until(async () => { await store(A, m => m.sync()); return store(A, (m, a) => !m.getState().graph.nodes.has(a[1]) && m.getState().graph.nodes.has(a[0]), dup); }), 'merged on the root admin\'s phone: one record');

  // 7. removing someone with children (critical): his key alone
  const lv = await store(G, (m, id) => m.deleteLevel(m.getState(), id), P.parent);
  ok(lv.level === 'critical' && lv.own === 'done', 'removing a man with children: critical, and his key covers it · ' + JSON.stringify(lv));
  x = await profileTools(G, P.parent);
  ok(x.del && !x.del.off && x.del.why.includes('مع ذريته'), 'his row says his children go with him · ' + x.del?.why);
  await G.evaluate(() => document.querySelector('.page.profile .prow.delrow')?.scrollIntoView({ block: 'center' })); await wait(400);
  ok(await click(G, 'حذف من الشجرة', '.page.profile .prow.delrow', 1500), 'he presses «حذف من الشجرة» in «أدوات حامل المفتاح»');
  ok(await until(async () => { await store(A, m => m.sync()); return store(A, (m, id) => !m.getState().graph.nodes.has(id), P.parent); }), 'removed, with his children, on the root admin\'s phone');
  ok(await store(G, m => m.getState().profile === null), 'and his phone leaves the profile of someone no longer in the tree');

  // 8. a death: his key alone (two keys before)
  await store(G, (m, id) => m.recordDeath(id, null), L3);
  ok(await until(async () => (tx = await txBy(A, 'وفاة: ')) && tx.status === 'approved'), 'a death he records is approved at once · ' + tx?.status);

  // 9. a request from before 1.39 (no rules): one gold's approval leaves it waiting, as it always did
  const me = C.gold;
  const id = 'txold' + Date.now().toString(36);
  const lf = await store(G, (m, id) => m.getState().graph.nodes.get(id).father, L4);
  ok((await forge(G, { type: 'propose', tx: { id, at: Date.now(), by: me, title: 'طلب_قديم', subject: L4, level: 'critical', branch: C.branch, ops: [{ op: 'updatePerson', id: L4, before: { father: lf }, after: { father: F } }], status: 'pending', approvals: [] } })) === 'stored', 'a request as an older app sent it');
  await sync(G);
  await store(G, (m, id) => m.approve(id), id);
  await sync(G, A);
  tx = await txBy(A, 'طلب_قديم');
  ok(tx && tx.status === 'pending' && tx.approvals === 1 && tx.rules === null, 'his approval alone leaves it waiting for the second gold, as before · ' + JSON.stringify(tx));

  // 10. a silver: the tools in his branch; a move waits for one gold, who approves it alone
  await seat(A, 'silver', C.branch, C.silver);
  ok(await until(() => store(S, m => m.getState().seats.some(x => x.tier === 'silver'))), 'the second man now holds a silver key');
  x = await profileTools(S, L5);
  ok(x.tools, 'a silver has «أدوات حامل المفتاح» in his branch');
  const sh = await store(S, (m, a) => { const c = m.moveChange(a.l, a.to); return m.howSaved(m.getState(), a.l, c.ops).text; }, { l: L5, to: F });
  ok(sh.includes('يُرسل') && sh.includes('ذهبي واحد'), 'his move is sent for one gold · ' + sh);
  await store(S, (m, a) => m.movePerson(a.l, a.to), { l: L5, to: F });
  await sync(S, G);
  ok(await until(async () => (tx = await txBy(G, 'نقل: ')) && tx.status === 'pending' && tx.approvals === 0), 'it waits');
  await store(G, (m, id) => m.approve(id), tx.id);
  ok(await until(async () => { await store(A, m => m.sync()); return (tx = await txBy(A, 'نقل: ')) && tx.status === 'approved'; }), 'one gold approves it, and it is done');

  // 11. women: the gold sees every woman of his branch, not of another; the silver, by the degree
  ok(await until(async () => { await store(A, m => m.sync()); await store(G, m => m.sync()); return store(G, (m, id) => m.canSee(m.getState(), id), C.farWoman); }, 30000), 'the gold sees a woman of his branch far beyond the degree');
  const nameG = await store(G, (m, id) => m.nameOf(m.getState(), id), C.farWoman);
  ok(nameG === (await store(A, (m, id) => m.nameOf(m.getState(), id), C.farWoman)), 'her name opens on his phone as on the root admin\'s');
  ok(!(await store(G, (m, id) => m.canSee(m.getState(), id), C.otherWoman)), 'not a far woman of another branch');
  ok(!(await store(S, (m, id) => m.canSee(m.getState(), id), C.farWoman)), 'the silver still sees by the degree: not her');
  // vacated: no longer shown (the key he holds is not taken back, as when a reach narrows)
  await store(A, (m, id) => m.vacate(id), C.gold); await wait(1800);
  ok(await until(async () => { await store(G, m => m.sync()); return !(await store(G, (m, id) => m.canSee(m.getState(), id), C.farWoman)); }), 'once his seat is vacated, she is no longer shown to him');
  await t.finish();
} catch (e) { await t.crash(e); }
