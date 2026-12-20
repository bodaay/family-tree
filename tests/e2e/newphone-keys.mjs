// A new phone a member adds himself sees what his other phone sees (version 1.42),
// and «الرقم», each person's id, shown faintly, copied with a tap, found by search.
//   MOVE=1 node newphone-keys.mjs <BASE url> <admin-link file>   (a family moved to per-person keys)
// - B joins with the root admin's invite and is given «مشاهدة الكل»: his phone
//   opens every woman's details. The root admin's phone is then closed.
// - B adds a phone with «إضافة جهاز»: before its link shows, his phone hands the
//   invite the women's keys he holds (one entry, signed by his phone, for the
//   invite). The new phone joins and opens every woman at once; أنا says nothing
//   is waiting. Before 1.42 it opened none until the root admin's phone came back.
// - A device invite of B's written without the keys (as by an app before 1.42):
//   the phone that joins with it opens none, and أنا says how many are on the way;
//   a woman's id finds nothing there. When the root admin's phone opens again it
//   hands them, the phone opens them all and the note goes. It hands nothing again
//   to the phone that already had them from B's own.
// - «الرقم» (version 1.43): each person's short number, under the name on a profile,
//   faint, seen as it opens; a tap copies it. أنا: «رقمك»; the root admin's «رقمك p00»,
//   in gold. The chart's people keep their own (p12), the others the next after the
//   highest, as they come into the tree (a son the root admin adds: the next one, on
//   B's phone too); every number once, the same on every phone. The search finds a
//   person by number (with or without #, p00 too) or id, and only that person.
//   New ids end in random letters, so two phones never make the same one.
import {
  C$, K$, check, run, wait, until, phone, click, tab, ready, invite, rootAdmin, keysOf, forge, fetchLog, closeApp, reopen, meId, addDeviceLink, shot, base, fid,
} from './multidev-lib.mjs';

const mod = (p, path, fn, arg) => p.evaluate((path, src, a) => import(performance.getEntriesByType('resource').map(e => e.name).find(n => new URL(n).pathname === path) ?? path).then(m => new Function('m', 'a', 'return (' + src + ')(m, a)')(m, a)), path, fn.toString(), arg);
const st = (p, fn, arg) => mod(p, '/src/data/store.ts', fn, arg);
// what a phone holds: its era, women sealed in the tree, how many it opens, whether it sees all, what أنا says is waiting
const holds = p => st(p, m => {
  const s = m.getState();
  const sealed = [...s.graph.nodes.values()].filter(n => n.sex === 'f' && n.sealed).length;
  return { era: s.sealedEra, sealed, opened: s.opened.size, seesAll: s.seesAll, awaited: m.keysAwaited(s) };
});
const num = (p, id) => st(p, (m, id) => m.numberOf(m.getState(), id), id);
const note = p => p.evaluate(() => document.querySelector('.page.me .warnbox.keyswait')?.innerText.replace(/\s+/g, ' ') ?? '');

await run(async () => {
  const A = await rootAdmin();
  const b = await invite(A, 'محمد', []);
  const B1 = await phone('B1', b.link);
  await click(B1, 'نعم، أنا');
  check(!!(await until(() => ready(B1))), 'B joined on his first phone');
  const bId = await meId(B1);
  const era = await holds(B1);
  check(era.era && era.sealed > 50, 'the family is moved to per-person keys', JSON.stringify(era));
  check(era.opened < era.sealed && !era.seesAll, 'B opens only the women within his reach', JSON.stringify(era));

  // ---- view all: the root admin's phone hands him every woman's key
  await st(A, (m, id) => m.setViewAll(id, true), bId);
  check(!!(await until(async () => { const h = await holds(B1); return h.seesAll && h.opened === h.sealed; }, 30000)), 'given view all, his phone opens every woman', JSON.stringify(await holds(B1)));
  await tab(B1, 'أنا');
  check((await note(B1)) === '', 'nothing waiting on his phone');

  // ---- the root admin's أنا: «رقمك p00», in the key's gold
  await tab(A, 'أنا');
  const king = await A.evaluate(() => { const e = document.querySelector('.page.me .card .pid'); return e ? { text: e.innerText.replace(/\s+/g, ' ').trim(), king: e.classList.contains('king') } : null; });
  check(king?.text === 'رقمك p00' && king.king, 'the root admin\'s أنا: «رقمك p00», in gold', JSON.stringify(king));
  await shot(A, 'newphone-king');
  // a son the root admin adds: the next number, the same on B's phone
  const top0 = await st(A, m => Math.max(...[...m.getState().numbers.values()]));
  const kid = 'ابن' + String(Date.now()).slice(-5).split('').map(d => 'ابتثجحخدذر'[+d]).join('');
  await st(A, (m, a) => m.addChildTx(a.bId, { name: a.kid, sex: 'm' }, true), { bId, kid });
  const kidId = await (async () => { for (let i = 0; i < 30; i++) { const x = await st(A, (m, n) => [...m.getState().graph.nodes.values()].find(p => p.name === n)?.id, kid); if (x) return x; await wait(500); } return null; })();
  const kidNo = kidId && (await num(A, kidId));
  check(!!kidId && kidNo === 'p' + (top0 + 1), 'a son added gets the next number', `${kidNo} after p${top0}`);
  check(!!(await until(async () => (await num(B1, kidId)) === kidNo)), 'and B\'s phone gives him the same');

  // ---- the root admin's phone closes; B adds a phone himself
  const ctxA = await closeApp(A);
  const b1 = (await keysOf(B1)).d.pk;
  const before = (await fetchLog()).length;
  const link2 = await addDeviceLink(B1);
  const log = await fetchLog();
  const mine = log.slice(before);
  check(mine.length === 2, 'adding a device wrote two entries: the invite and its keys', String(mine.length));
  check(mine.every(e => e.pub === b1), 'both signed by his phone');
  const B2 = await phone('B2', link2);
  await click(B2, 'نعم، أنا');
  check(!!(await until(() => ready(B2))), 'the new phone joined');
  const b2 = (await keysOf(B2)).d.pk;
  check(!!(await until(async () => { const h = await holds(B2); return h.seesAll && h.opened === h.sealed; }, 20000)), 'with the root admin\'s phone closed, the new phone opens every woman at once', JSON.stringify(await holds(B2)));
  await tab(B2, 'أنا');
  check((await note(B2)) === '' && (await holds(B2)).awaited === 0, 'أنا on the new phone: nothing waiting');
  check(await B2.evaluate(() => [...document.querySelectorAll('.page.me .hint')].some(e => e.innerText.includes('لديك مشاهدة الكل'))), 'and it says he sees all');

  // ---- «رقمك» on أنا, «الرقم» on a profile
  const myId = await B2.evaluate(() => document.querySelector('.page.me .card .pid')?.innerText.replace(/\s+/g, ' ').trim() ?? '');
  const bNo = await num(B2, bId);
  check(/^p\d+$/.test(bNo) && myId === `رقمك ${bNo}`, 'أنا shows «رقمك» and his number', myId);
  await shot(B2, 'newphone-me');
  const woman = await st(B2, m => [...m.getState().graph.nodes.values()].find(n => n.sex === 'f' && n.sealed && !n.external)?.id);
  const wNo = await num(B2, woman);
  await st(B2, (m, id) => m.set({ profile: id }), woman);
  await wait(900);
  // under the name, seen as the profile opens, without scrolling (version 1.43)
  const pid = await B2.evaluate(() => { const e = document.querySelector('.page.profile .pc .pid'); if (!e) return null; const r = e.getBoundingClientRect(); const bar = document.querySelector('nav.tabs')?.getBoundingClientRect().top ?? innerHeight; return { text: e.innerText.replace(/\s+/g, ' ').trim(), op: +getComputedStyle(e).opacity, seen: r.top > 0 && r.bottom < bar, under: !!e.parentElement.querySelector('h1') }; });
  check(!!pid && pid.text === `الرقم ${wNo}` && pid.op < 1 && pid.seen && pid.under, 'a profile shows «الرقم» and the number faintly under the name, as it opens', JSON.stringify(pid));
  check((await B2.evaluate(() => document.querySelectorAll('.page.profile .pid').length)) === 1, 'once on the profile');
  await shot(B2, 'newphone-profile-id');
  await B2.evaluate(() => { window.__copied = null; document.querySelector('.page.profile .pid').click(); });
  await wait(500);
  check((await B2.evaluate(() => window.__copied)) === wNo, 'a tap copies the number');
  check((await B2.evaluate(() => document.querySelector('.toast')?.innerText ?? '')).includes('نُسخ الرقم'), 'and says it was copied');
  await st(B2, m => m.set({ profile: null }));

  // ---- the search finds a person by id
  const find = async (p, q) => {
    await st(p, m => m.set({ searchOpen: 'focus' }));
    await wait(500);
    await p.evaluate(() => { const i = document.querySelector('.sfield input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.type('.sfield input', q, { delay: 5 });
    await wait(700);
    const rows = await p.evaluate(() => [...document.querySelectorAll('.results .prow')].length);
    await st(p, m => m.set({ searchOpen: false }));
    return rows;
  };
  const man = await st(B2, m => { const s = m.getState(); return [...s.graph.nodes.values()].find(n => n.sex === 'm' && !n.external && !n.familyRoot && n.id !== s.me)?.id; });
  const mNo = await num(B2, man);
  check((await find(B2, mNo)) === 1 && (await find(B2, '#' + mNo)) === 1 && (await find(B2, wNo)) === 1 && (await find(B2, man)) === 1, 'the search finds a person by number, with or without #, and by id, and only that one');
  check((await find(B2, 'p00')) === 1 && (await find(B2, 'P00')) === 1, 'p00 finds the root admin\'s own place');

  // ---- the numbers: the chart's own, the next after the highest for the others, p00 the root admin's place
  const rules = await st(B2, m => {
    const s = m.getState();
    const ids = [...s.graph.nodes.keys()];
    const shown = ids.map(id => m.numberOf(s, id));
    const own = ids.filter(id => /^p\d+$/.test(id));
    const top = Math.max(...own.map(id => +id.slice(1)));
    const others = ids.filter(id => !/^p\d+$/.test(id) && id !== s.adminPerson);
    return {
      unique: new Set(shown).size === ids.length,
      own: own.filter(id => id !== s.adminPerson).every(id => m.numberOf(s, id) === id),
      above: others.every(id => +m.numberOf(s, id).slice(1) > top),
      king: m.numberOf(s, s.adminPerson) === 'p00' && shown.filter(x => x === 'p00').length === 1,
      others: others.length,
    };
  });
  check(rules.unique && rules.own && rules.above && rules.king, 'every number shown once: the chart\'s own, the others above the highest, p00 the root admin\'s place', JSON.stringify(rules));
  const same = await st(B1, m => { const s = m.getState(); return [...s.graph.nodes.keys()].map(id => id + '=' + m.numberOf(s, id)).join(); });
  check(same === (await st(B2, m => { const s = m.getState(); return [...s.graph.nodes.keys()].map(id => id + '=' + m.numberOf(s, id)).join(); })), 'both phones give everyone the same number');

  // ---- new ids end in random letters
  const ids = await mod(B2, '/src/data/graph.ts', m => [m.newId('n'), m.newId('n')]);
  check(ids[0] !== ids[1] && ids.every(x => /^n[0-9a-z]+[0-9a-z]{4}$/.test(x) && x.length >= 14), 'a new id: the time, a count and four random letters', JSON.stringify(ids));

  // ---- a device invite of B's without the keys (as before 1.42)
  const { m: bm, d: bd } = await keysOf(B1);
  const k3 = C$.newDeviceKey();
  const status = await forge(bm, bd, [bd.sk], { type: 'device', act: { kind: 'invite', key: k3.pk }, by: bId });
  check(status === 200 || status === 201, 'a device invite with no keys is written', String(status));
  const B3 = await phone('B3', `${base}/#join=${fid}.${bm.key}.i${k3.sk}`);
  await click(B3, 'نعم، أنا');
  check(!!(await until(() => ready(B3))), 'the phone joins with it');
  const h3 = await holds(B3);
  check(h3.seesAll && h3.opened === 0 && h3.awaited === h3.sealed, 'it opens no woman: all are on the way', JSON.stringify(h3));
  await tab(B3, 'أنا');
  const said = await note(B3);
  check(said.includes(`${h3.sealed} من النساء`) && said.includes('مشرف العائلة'), 'أنا says how many are on the way, and that they come from the root admin\'s phone', said);
  await shot(B3, 'newphone-waiting');
  check((await find(B3, wNo)) === 0 && (await find(B3, woman)) === 0, 'a woman it cannot open is not found by her number or id');

  // ---- the root admin's phone opens again: it hands them, once
  const A2 = await reopen(ctxA, 'A');
  check(!!(await until(async () => { const h = await holds(B3); return h.opened === h.sealed && h.awaited === 0; }, 40000)), 'the root admin\'s phone opens again: the phone opens every woman', JSON.stringify(await holds(B3)));
  await tab(B3, 'الشجرة');
  await tab(B3, 'أنا');
  check((await note(B3)) === '', 'and the note is gone');
  await wait(3000);
  const ka = await keysOf(A2);
  const adminPub = C$.deviceFromSecret(ka.m.admin).pk;
  const b3 = (await keysOf(B3)).d.pk;
  const inv2 = await st(B1, (m, k) => m.getState().invites.find(i => i.device === k)?.key, b2);
  // the hand-outs since B added his phone, as the root admin's keys open them
  const all = await fetchLog();
  const ring = new Map();
  K$.addKeys(ring, [ka.m.key, ...Object.values(ka.m.keys ?? {})]);
  const opened = [];
  K$.openLog(all, opened, ring, [ka.m.admin, ka.d.sk]);
  const fromAdmin = opened.map((p, i) => ({ p, e: all[i] })).slice(before).filter(x => x.p?.type === 'pkeys' && x.e.pub === adminPub).map(x => x.p);
  check(fromAdmin.some(p => Object.hasOwn(p.to, b3)), 'the root admin\'s phone handed the waiting phone its keys', String(fromAdmin.length));
  check(!!inv2 && !fromAdmin.some(p => Object.hasOwn(p.to, b2) || Object.hasOwn(p.to, inv2)), 'and nothing to the phone that had them from B\'s own', JSON.stringify(fromAdmin.map(p => Object.keys(p.to).length)));
});
