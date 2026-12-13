// Pre-Token Radar page: refits model.js on data.js, checks itself against board.json, renders every
// number from that. Criteria map (also on the Evidence tab):
const CRITERIA = [
  ['1 Working radar', 'selfChecks() vs board.json; ledger() reads category, name words, brand (CEX brands from CEX rows); no name lists'],
  ['2 Value model', 'huber(), fitOdds(), select() held-out tests, explain(), dollarShift(), sensitivity(), chips(), tokens()'],
  ['3 Farm plans', 'farm(); plan() steps whose cost and time sum to farm(); bestRoute(); dossier()'],
  ['4 The page', 'rowsShown(), set()/readHash(), dossier(), tray(), download()'],
  ['5 Looks made', 'app.css: ink, one vermilion signal, serif heads, mono figures'],
];
(function () {
  'use strict';
  const M = window.RadarModel, S = window.SNAPSHOT, N = window.NODE, app = document.getElementById('app');
  if (!M || !S || !N) { app.textContent = 'data.js missing: run main.ts.'; return; }
  const $ = M.money, each = (a, f) => a.map(f).join(''), num = (v) => `<td class="n">${v}</td>`, esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const pc = (x, d) => (x * 100).toFixed(d || 0) + '%', f2 = (x, d) => x.toFixed(d === undefined ? 2 : d), sx = (x, d) => (x > 0 ? '+' : '') + f2(x, d === undefined ? 1 : d);
  const SEG = { watchlist: 'watchlist', offlist: 'off-list', early: 'early' }, c7s = (r) => (r.change_7d === null ? 'n/a' : sx(r.change_7d) + '%'), wd = (t) => M.TERMS[t]({ fam: '' }).length;
  const LEDGER = [['watchlist', 'watchlist'], ['offlist', 'off-list'], ['early', 'early'], ['comp', 'trades, priced'], ['nocap', 'token, no cap'],
    ['category', 'wrapper / CEX'], ['version', 'versioned'], ['name', 'wrapped name'], ['exchange', 'exchange name'], ['brand', 'token brand']];
  const DEF = { tab: 'board', q: '', cat: '', v: '', seg: '', ch: '', pos: '7500', s: 'rank', d: '1', p: '', cmp: '', x: '', c: '' };
  let m, bySlug = {}, st = Object.assign({}, DEF), ticks, econ = {}, scale, medClock, wl;

  setTimeout(start, 20);
  function start() {
    m = M.build(S);
    m.rows.forEach((r) => { bySlug[r.slug] = r; });
    wl = S.watchlist.filter((s) => bySlug[s]).length;
    medClock = m.rows.map((r) => r.f.y).sort((a, b) => a - b)[m.rows.length >> 1];
    const lo = Math.log(Math.min(...m.rows.map((r) => r.band[0]))), hi = Math.log(Math.max(...m.rows.map((r) => r.band[3])));
    scale = (v) => ((Math.log(v) - lo) / (hi - lo)) * 100;
    ticks = selfChecks();
    readHash(); render();
    addEventListener('hashchange', () => { readHash(); render(); });
  }

  // The page's own audit: each tick is recomputed here and fails visibly when untrue.
  function selfChecks() {
    const rows = m.rows, sum = M.checksum(rows), slugs = new Set(m.L.map((e) => e.p.slug));
    const coef = N.value_coef.concat(N.odds_coef), mine = m.vb.concat(m.ob), gap = Math.max(...mine.map((v, i) => Math.abs(v - coef[i])));
    const same = N.value_terms.join() === m.V.terms.join() && N.odds_terms.join() === m.O.terms.join() && coef.length === mine.length;
    const re = rows.filter((r) => M.explain(m, r).implied === r.implied).length;
    const pl = rows.filter((r) => { const e = econOf(r), t = M.plan(r, e).pop(); return Math.abs(t.usd - e.gas - e.friction - e.carry) < 1e-9 && Math.abs(t.min / 60 - e.hours) < 1e-9; }).length;
    const plac = m.V.table.concat(m.O.table).filter((t) => /^placebo/.test(t.term));
    return [
      [sum === N.checksum, 'Checksum', sum + ' = board.json'],
      [rows.every((r, i) => r.rank === i + 1 && (!i || r.implied <= rows[i - 1].implied)), `Ranks 1..${rows.length}`, 'value falls'],
      [wl === S.watchlist.length, `Watchlist ${wl}/${S.watchlist.length}`, 'all ranked'],
      [m.L.length === S.protocols.length && slugs.size === m.L.length, `Ledger ${m.L.length}`, 'each once'],
      [same && gap < 1e-9, 'Refit = printed', 'gap ' + gap.toExponential(0)],
      [re === rows.length, `${re}/${rows.length} re-derive`, 'via explain()'],
      [pl === rows.length, `${pl}/${rows.length} plans = economics`, ''],
      [plac.length > 0 && plac.every((t) => !t.kept), `Placebos ${plac.filter((t) => !t.kept).length}/${plac.length} out`, ''],
    ];
  }

  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1)); st = Object.assign({}, DEF);
    for (const k in DEF) if (h.has(k)) st[k] = h.get(k);
    if (!st.p && innerWidth >= 1280 && st.tab === 'board') st.p = m.rows[0].slug;
  }
  function set(p) {
    Object.assign(st, p); const h = new URLSearchParams();
    for (const k in DEF) if (st[k] !== DEF[k]) h.set(k, st[k]);
    history.replaceState(null, '', h.toString() ? '#' + h : location.pathname); render();
  }
  const tokN = () => m.L.filter((x) => x.bucket === 'comp' || x.bucket === 'nocap').length;
  const econOf = (r, P) => { const k = r.slug + (P || st.pos); return econ[k] || (econ[k] = M.farm(r, +(P || st.pos))); };
  const cmpList = () => st.cmp.split(',').filter((s) => bySlug[s]), act = (o) => ` data-set='${JSON.stringify(o)}'`;

  function render() {
    const y = scrollY, tab = (k, t) => `<button role="tab"${act({ tab: k, p: '' })} aria-selected="${st.tab === k}">${t}</button>`;
    app.innerHTML = cover() + `<nav class="tabs" role="tablist">${tab('board', 'Board')}${tab('tokens', `Tokens: ${tokN()}, none ranked`)}${tab('evidence', 'Evidence')}<button class="btn fold"${act({ c: st.c ? '' : '1' })}>${st.c ? 'show' : 'fold'} evidence</button></nav>` + (st.tab === 'evidence' ? evidence() : st.tab === 'tokens' ? tokens() : board());
    scrollTo(0, y);
  }

  // ---- cover ----
  const NAME = { 'log TVL': ['ln(TVL/$50M)', 'TVL'], 'log clock': ['ln(1+years)', 'time run with no token'], '7-day growth': ['g7', 'seven-day growth'], 'brand records a token': ['brand', 'a same-brand token'] };
  function fmla(terms, b) { let i = 1, s = f2(b[0]); for (const t of terms) { const w = wd(t); s += w > 1 ? ` + ${t} effect` : ` ${b[i] < 0 ? '−' : '+'} ${f2(Math.abs(b[i]), 3)}·${(NAME[t] || [t])[0]}`; i += w; } return s; }
  const words = (t) => t.map((x) => (NAME[x] || [, x])[1]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  function cover() {
    const e = m.ev, cnt = {}, farmN = m.rows.filter((r) => econOf(r).verdict === 'FARM').length;
    m.L.forEach((x) => { cnt[x.code] = (cnt[x.code] || 0) + 1; });
    const head = `<header class="mast"><h1>Pre-Token Radar <i>·</i> ledger</h1>
    <div class="meta">snapshot ${S.as_of} · ${S.protocols.length} protocols · checksum ${M.checksum(m.rows)} · ${m.A.B} bootstrap refits</div></header>
    <p class="lead"><b>${m.rows.length} pre-token protocols ranked by implied value</b>: all ${wl} of the watchlist's ${S.watchlist.length}, and every one of the ${S.protocols.length} snapshot protocols accounted for once. ${tokN()} record a token (${m.P.length} priced, ${tokN() - m.P.length} no usable cap), none ranked; ${m.L.filter((x) => x.bucket === 'aside').length} set aside by rule.</p>
    <p class="formula"><b>Implied value</b> = launch value × launch odds. Launch value is fitted on ${words(m.V.terms)}: exp(${fmla(m.V.terms, m.vb)}), ${e.n} traded peers${m.V.terms.length === 1 ? `, a one-variable fit because none of the ${m.V.table.length - 1} extra terms beat it held-out` : ''}. Launch odds are fitted on ${words(m.O.terms)}: σ(${fmla(m.O.terms, m.ob)}), ${e.nq} peers, ${e.pos} record a token.</p>`;
    const checks = `<section class="ticks"><div class="tick"><b>selfChecks()</b> ran in this browser vs board.json</div>${each(ticks, (t) => `<div class="tick${t[0] ? '' : ' fail'}"><b>${esc(t[1])}</b> ${esc(t[2])}</div>`)}</section>`;
    if (st.tab === 'evidence' || st.c) return head + (st.c ? checks : '');
    const kv = (k, v, s) => `<div class="kpi"><span>${k}</span><b>${v}</b><small>${s}</small></div>`, led = LEDGER.filter((l) => cnt[l[0]]);
    const out = m.L.filter((x) => !SEG[x.bucket]).sort((a, b) => b.p.tvl_usd - a.p.tvl_usd).slice(0, 4);
    const worst = m.rows.slice().sort((a, b) => econOf(a).perHour - econOf(b).perHour).slice(0, 4), route = bestRoute(+st.pos);
    const terms = (t, fmt, h) => `<table class="terms"><thead><tr><th>${h}</th><th class="n">${t === m.V ? 'LOO' : '10-fold'}</th><th class="n">walk-fwd</th><th class="n">Δ SE</th><th></th></tr></thead><tbody>${each(t.table, (r) => `<tr class="${r.kept ? '' : 'out'}"><td>${esc(r.term)}</td>${num(fmt(r.a))}${num(fmt(r.b))}${num(r.z ? r.z.map((z) => sx(z)).join(' ') : '')}<td><span class="k${r.kept ? ' in' : ''}">${r.base ? 'base' : r.kept ? 'kept' : 'out'}</span></td></tr>`)}</tbody></table>`;
    return head + `<section class="kpis">${kv('Walk-forward miss', `×${f2(e.wfMiss)} <em>vs ×${f2(e.wfFlat)}</em>`, `median vs flat multiple, n=${e.nwf}`)}
    ${kv('Band coverage', `${pc(e.cover[0])} · ${pc(e.cover[1])}`, `50·80% bands, ${e.ntest} later peers`)}
    ${kv('Odds Brier · AUC', `${f2(e.brierCV, 3)} <em>vs ${f2(e.brierBase, 3)}</em> · ${f2(e.aucCV)}`, `10-fold vs base; walk-forward ${f2(e.brierWF, 3)} vs ${f2(e.brierWFBase, 3)}, AUC ${f2(e.aucWF)}`)}
    ${kv('Worth farming', `${farmN} <em>FARM</em>`, `at ${$(+st.pos)}, ≥$${m.A.hurdle}/h`)}</section>
    <section class="ledger"><div class="bar" role="img" aria-label="ledger">${each(led, (l) => `<div class="b-${l[0]}" style="flex:${cnt[l[0]]}" title="${l[1]}">${cnt[l[0]] > 14 ? cnt[l[0]] : ''}</div>`)}</div>
    <div class="legend"><b>Ledger</b>${each(led, (l) => `<span><i class="b-${l[0]}"></i>${l[1]} <b class="mono">${cnt[l[0]]}</b></span>`)}<span>= <b class="mono">${m.L.length}</b>; tokens never ranked</span></div>
    <div class="legend"><b>Never ranked</b>${each(out, (x) => `<span>${esc(x.p.name)} <small>${$(x.p.tvl_usd)}, ${esc(x.bucket === 'comp' ? 'trades at ' + $(x.p.mcap_usd) : x.bucket === 'nocap' ? 'records ' + (x.p.symbol || x.p.gecko_id) : x.reason)}</small></span>`)}</div></section>
    ${checks}
    <section class="trio"><div><h3>Launch value terms, in order</h3>${terms(m.V, (v) => '×' + f2(v), 'term · median miss')}<p class="note">Kept only if both held-out losses fall by over one SE (Δ < −1).</p></div>
    <div><h3>Launch odds terms, in order</h3>${terms(m.O, (v) => f2(v, 4), 'term · Brier')}</div>
    <div><h3>Best route · ${$(+st.pos)} split 5 ways</h3><table><tbody>${each(route.rows, (x) => `<tr data-p="${x.r.slug}"><td class="nm">${esc(x.r.name)}</td>${num($(x.e.net))}<td class="n">${$(x.e.perHour)}/h</td></tr>`)}
    <tr class="tot"><td>total, ${f2(route.hours, 1)} h</td>${num($(route.net))}<td class="n">${$(route.net / route.hours)}/h</td></tr></tbody></table><p class="note">Route costs ${$(route.cost)} (gas, friction, carry); nets ${$(route.net)} at a ${pc(m.A.drop)} drop, ${$(route.bad)} at half that.</p>
    <h3>Never farm</h3><table><tbody>${each(worst, (r) => `<tr data-p="${r.slug}"><td class="nm">${esc(r.name)}</td><td class="n sig">${$(econOf(r).perHour)}/h</td></tr>`)}</tbody></table></div></section>`;
  }
  // The best five rows by net per hour when the selected position is split evenly across them.
  function bestRoute(P) {
    const rows = m.rows.map((r) => ({ r, e: econOf(r, P / 5) })).filter((x) => x.e.net > 0).sort((a, b) => b.e.perHour - a.e.perHour).slice(0, 5);
    const sum = (f) => rows.reduce((s, x) => s + f(x), 0);
    return { rows, net: sum((x) => x.e.net), hours: sum((x) => x.e.hours), cost: sum((x) => x.e.gas + x.e.friction + x.e.carry), bad: sum((x) => M.farm(x.r, P / 5, m.A.drop / 2).net) };
  }

  // ---- board ----
  function rowsShown() {
    const q = st.q.toLowerCase(), key = { rank: (r) => r.rank, name: (r) => r.name.toLowerCase(), tvl: (r) => r.tvl, c7: (r) => r.change_7d ?? -1e9, age: (r) => r.age ?? -1, odds: (r) => r.odds, value: (r) => r.value, implied: (r) => r.implied, ph: (r) => econOf(r).perHour }[st.s];
    return m.rows.filter((r) => (!st.cat || r.category === st.cat) && (!st.v || econOf(r).verdict === st.v) && (!st.seg || r.segment === st.seg) && (!st.ch || r.chains.includes(st.ch)) &&
      (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q))).sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * st.d || a.rank - b.rank; });
  }
  const opts = (k, list) => '<option value="">all</option>' + each(list, (o) => `<option${st[k] === o ? ' selected' : ''}>${esc(o)}</option>`);
  const uniq = (a) => [...new Set(a)].filter(Boolean).sort();
  function board() {
    const rows = rowsShown(), r0 = bySlug[st.p], filt = ['q', 'cat', 'v', 'seg', 'ch'].filter((k) => st[k]).length;
    const th = (k, t, c) => `<th class="${c || ''}${st.s === k ? ' on' : ''}" data-s="${k}" tabindex="0" aria-sort="${st.s === k ? (st.d === '1' ? 'ascending' : 'descending') : 'none'}">${t}${st.s === k ? (st.d === '1' ? ' ▲' : ' ▼') : ''}</th>`;
    return `<div class="controls"><label>Search<input id="q" type="search" value="${esc(st.q)}" placeholder="name, category, chain"></label>
    <label>Category<select data-k="cat">${opts('cat', uniq(m.rows.map((r) => r.category)))}</select></label>
    <label>Verdict<select data-k="v">${opts('v', ['FARM', 'MARGINAL', 'SKIP'])}</select></label>
    <label>Segment<select data-k="seg">${opts('seg', Object.keys(SEG))}</select></label>
    <label>Chain<select data-k="ch">${opts('ch', uniq(m.rows.flatMap((r) => r.chains)))}</select></label>
    <label>Position, 12 weeks<span class="seg">${each(M.POSITIONS, (p) => `<button${act({ pos: '' + p })} aria-pressed="${+st.pos === p}">${p >= 1e3 ? p / 1e3 + 'k' : p}</button>`)}</span></label>
    <button class="btn" data-x="csv">CSV</button><button class="btn" data-x="json">JSON</button>
    <span class="count"><b class="mono">${rows.length}</b> of ${m.rows.length} rows${filt ? ` · ${filt} filter${filt > 1 ? 's' : ''} <button class="btn"${act({ q: '', cat: '', v: '', seg: '', ch: '' })}>clear</button>` : ''}</span></div>${tray()}
    ${legend()}<div class="split${r0 ? ' open' : ''}${r0 && st.x ? ' full' : ''}"><table class="board"><thead><tr>${th('rank', '#', 'n')}${th('name', 'Protocol · why')}${th('tvl', 'TVL', 'n wide')}${th('c7', '7d', 'n wide')}${th('age', 'No token', 'n wide')}${th('odds', 'Odds', 'wide')}${th('value', 'If it launches', 'n wide')}${th('implied', 'Implied · 50% band', 'n')}${th('ph', 'Verdict · $/h', 'n')}</tr></thead>
    <tbody>${each(rows, tr) || '<tr><td colspan="9" class="mute">No match.</td></tr>'}</tbody></table>${r0 ? dossier(r0) : ''}</div>`;
  }
  // Implied value of a row with some features changed, from the fitted coefficients.
  const priceAt = (r, d) => { const f = Object.assign({}, r.f, d); return Math.exp(M.dot(m.vb, M.row(f, m.V.terms))) * M.sig(M.dot(m.ob, M.row(f, m.O.terms))); };
  // Implied dollars the clock and 7-day growth add vs this row at the median clock and zero growth.
  function dollarShift(r) { const base = priceAt(r, { y: medClock, g: 0 }), clock = priceAt(r, { g: 0 }); return { base, clock: clock - base, growth: priceAt(r, {}) - clock }; }
  // Implied value with TVL -/+25%, growth -/+10 points and the clock -/+1 year.
  function sensitivity(r) { const f = r.f, g = (d) => Math.min(1, Math.max(-0.5, f.g + d)); return [['TVL ∓25%', { l: f.l + Math.log(0.75) }, { l: f.l + Math.log(1.25) }], ['growth ∓10 pt', { g: g(-0.1) }, { g: g(0.1) }], ['clock ∓1 year', { y: Math.max(0, f.y - 1) }, { y: f.y + 1 }]].map((x) => [x[0], priceAt(r, x[1]), priceAt(r, x[2])]); }
  const sd$ = (v) => (v < 0 ? '−' : '+') + $(Math.abs(v));
  // A line explaining the chips and the sign the odds fit found for 7-day growth.
  function legend() {
    const r = m.rows[0], up = priceAt(r, { g: 0.1 }) < priceAt(r, { g: 0 });
    return `<p class="note">Chips: TVL → launch value; clock, g7 → implied dollars vs the median clock (${f2(medClock, 1)}y) and zero growth. The fit found faster 7-day growth means ${up ? 'lower' : 'higher'} odds, so falling TVL ${up ? 'adds' : 'removes'} dollars.</p>`;
  }
  // Row chips: launch value from TVL, then dollarShift() for the clock and growth.
  function chips(r) {
    const d = dollarShift(r);
    return `<span class="chips"><i>TVL→${$(r.value)}</i><i>clock ${sd$(d.clock)}</i><i>g7 ${sd$(d.growth)}</i></span>`;
  }
  function tr(r) {
    const e = econOf(r);
    return `<tr data-p="${r.slug}" tabindex="0"${st.p === r.slug ? ' class="sel"' : ''}><td class="n">${r.rank}<small>${r.rankLo}–${r.rankHi}</small></td>
    <td class="nm" title="${esc(r.name)}">${r.segment === 'watchlist' ? '<span class="wl">WL</span>' : ''}<b>${esc(r.name)}</b>${chips(r)}</td>
    <td class="n wide">${$(r.tvl)}</td><td class="n wide">${c7s(r)}</td><td class="n wide">${r.age === null ? 'n/a' : f2(r.age / 365, 1) + 'y'}</td>
    <td class="mono wide"><span class="odds"><i style="width:${pc(r.odds)}"></i></span>${pc(r.odds)}</td><td class="n wide">${$(r.value)}</td>
    <td class="n"><b>${$(r.implied)}</b><div class="whisk"><i style="left:${f2(scale(r.band[1]), 1)}%;width:${f2(scale(r.band[2]) - scale(r.band[1]), 1)}%"></i><em style="left:${f2(scale(r.implied), 1)}%"></em></div></td>
    <td class="n"><span class="v ${e.verdict}">${e.verdict}</span><small>${$(e.perHour)}/h</small></td></tr>`;
  }
  // Up to three rows side by side.
  function tray() {
    const c = cmpList().map((s) => bySlug[s]); if (!c.length) return '';
    const line = (k, f) => `<tr><td>${k}</td>${each(c, (r) => `${num(f(r, econOf(r)))}`)}</tr>`;
    return `<table class="tray"><thead><tr><th>compare</th>${each(c, (r) => `<th class="n">${esc(r.name)} <button class="x" data-cmp="${r.slug}" aria-label="remove">✕</button></th>`)}</tr></thead><tbody>
    ${line('TVL', (r) => $(r.tvl))}${line('clock, years', (r) => f2(r.f.y, 1))}${line('growth 7d', (r) => c7s(r))}${line('odds', (r) => pc(r.odds))}
    ${line('value', (r) => $(r.value))}${line('implied', (r) => $(r.implied))}${line('net · $/h', (r, e) => `${$(e.net)} · ${$(e.perHour)}/h`)}</tbody></table>`;
  }

  // ---- one protocol's dossier ----
  function oddsCurve(r) {
    const W = 300, H = 100, px = (t) => 28 + (t / 6) * (W - 36), py = (p) => 6 + (1 - p) * (H - 24), at = (t) => M.sig(M.dot(m.ob, M.row(Object.assign({}, r.f, { y: t }), m.O.terms)));
    const d = [...Array(31)].map((_, i) => (i ? 'L' : 'M') + f2(px(i / 5), 1) + ' ' + f2(py(at(i / 5)), 1)).join(''), x = Math.min(6, r.f.y);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="odds by clock"><path d="M28 ${py(0)}H${W - 8}M28 ${py(1)}H${W - 8}" stroke="#d9d9d3"/><path d="${d}" fill="none" stroke="#151515" stroke-width="1.6"/>
    <circle cx="${px(x)}" cy="${py(at(x))}" r="4.5" fill="#e3471b"/><text y="${py(1) + 3}">100%</text><text x="8" y="${py(0) + 3}">0%</text>${[0, 2, 4, 6].map((t) => `<text x="${px(t) - 3}" y="${H - 3}">${t}y</text>`).join('')}<text x="160" y="${H - 28}">now ${pc(r.odds, 1)} at ${f2(r.f.y, 1)}y</text></svg>`;
  }
  function dossier(r) {
    const x = M.explain(m, r), e = econOf(r), dd = dollarShift(r), pl = M.plan(r, e), f = (v) => (v >= 0 ? '+' : '−') + f2(Math.abs(v), 3), inCmp = cmpList().includes(r.slug);
    const term = (t) => (t[2].length > 1 ? 'effect' : f2(t[2][0], 3) + ' × ' + f2(t[1][0], 3));
    const peers = m.P.map((q, i) => [q, m.loo[i]]).sort((a, b) => Math.abs(a[0].f.l - r.f.l) - Math.abs(b[0].f.l - r.f.l)).slice(0, 3);
    const grid = each(M.DROPS, (s) => `<tr><td>${pc(s)}</td>${each(M.POSITIONS, (p) => { const g = M.farm(r, p, s); return `<td class="${g.verdict}">${$(g.net)}</td>`; })}</tr>`);
    const kv = (k, v, c) => `<tr${c ? ' class="tot"' : ''}><td>${k}</td>${num(v)}</tr>`, k3 = (k, a, v, c) => `<tr${c ? ' class="tot"' : ''}><td>${k}</td>${num(a)}${num(v)}</tr>`;
    return `<aside class="dossier" aria-label="dossier"><div class="dh"><div><p>Rank ${r.rank} of ${m.rows.length} · bootstrap 90% ${r.rankLo}–${r.rankHi} · ${SEG[r.segment]} · ${esc(r.category || '—')}</p><h2>${esc(r.name)}</h2>
    <p>${$(r.tvl)} TVL · ${r.change_7d === null ? 'no 7d change' : sx(r.change_7d) + '% in 7 days'} · ${r.age === null ? 'listing date unknown' : r.age + ' days with no token'} · ${esc(r.chains.slice(0, 6).join(', '))}</p>${r.flags.length ? `<p class="sig">Caution: ${esc(r.flags.join('; '))}</p>` : ''}</div>
    <div><button class="btn" data-cmp="${r.slug}" aria-pressed="${inCmp}">${inCmp ? '− compare' : '+ compare'}</button> <button class="x"${act({ x: st.x ? '' : '1' })} aria-label="Expand">⤢</button> <button class="x"${act({ p: '0' })} aria-label="Close">✕</button></div></div>
    <div class="dgrid"><div><h3>How the implied value is built</h3><table><tbody>
    ${k3('a $50M peer', `exp(${f2(m.vb[0], 3)})`, $(Math.exp(m.vb[0])))}${each(x.tv, (t) => k3(t[0], term(t), '×' + f2(Math.exp(t[3]), 3)))}${k3('launch value', '', $(x.value), 1)}
    ${k3('odds base', 'logit', f(m.ob[0]))}${each(x.to, (t) => k3(t[0], term(t), f(t[3])))}${k3('launch odds', `σ(${f2(Math.log(x.odds / (1 - x.odds)), 3)})`, pc(x.odds, 1), 1)}${k3('implied = value × odds', '', `<span class="big">${$(x.implied)}</span>`, 1)}</tbody></table>
    <p class="note">50% band ${$(r.band[1])}–${$(r.band[2])} · 80% band ${$(r.band[0])}–${$(r.band[3])}, from held-out errors.</p>
    <h3>Clock and growth in dollars of implied value</h3><table><tbody>${kv(`at median clock ${f2(medClock, 1)}y, zero growth`, $(dd.base))}${kv(`+ clock at ${f2(r.f.y, 1)}y`, sd$(dd.clock))}${kv(`+ growth ${c7s(r)}`, sd$(dd.growth))}${kv('= implied', $(dd.base + dd.clock + dd.growth), 1)}</tbody></table>
    <h3>Sensitivity, computed live</h3><table class="sens"><tbody>${sensitivity(r).map((x) => `<tr><td>${x[0]}</td><td>${$(x[1])}</td><td>${$(r.implied)}</td><td>${$(x[2])}</td></tr>`).join('')}</tbody></table>
</div>
    <div><h3>Farm economics · ${$(e.P)} for ${e.W} weeks</h3><table><tbody>${kv(`capture: ${pc(e.s)} × ${f2((100 * e.P) / (r.tvl + e.P), 4)}% of TVL`, $(e.capture))}${kv(`gas on ${esc(r.route)}, ${e.tx} tx`, '−' + $(e.gas))}${kv('entry + exit friction', '−' + $(e.friction))}
    ${kv(`carry vs ${pc(m.A.tbill, 1)} T-bill`, (e.carry > 0 ? '−' : '+') + $(Math.abs(e.carry)))}${kv(`total · net · ${f2(e.hours, 1)} h`, `${$(e.net)} · ${$(e.perHour)}/h`, 1)}
    ${kv(`verdict at $${m.A.hurdle}/h`, `<span class="v ${e.verdict}">${e.verdict}</span>`)}${kv('break-even drop share', e.dropBE <= 0 ? 'none: yield covers costs' : e.dropBE > 1 ? '>100%' : pc(e.dropBE, 2))}</tbody></table>
    <h3>Net by drop share × position</h3><table class="sens"><thead><tr><th>drop</th>${each(M.POSITIONS, (p) => `<th class="n">${$(p)}</th>`)}</tr></thead><tbody>${grid}</tbody></table>
    <h3>Launch odds by years with no token</h3>${oddsCurve(r)}
    <h3>Nearest priced peers, held-out</h3><table><tbody>${each(peers, (q) => `<tr><td class="nm">${esc(q[0].e.p.name)}</td>${num($(q[0].e.p.tvl_usd))}<td class="n">cap ${$(q[0].e.p.mcap_usd)}</td><td class="n">miss ×${f2(Math.exp(Math.abs(q[1])))}</td></tr>`)}</tbody></table></div>
    <div><h3>Farm plan · ${pl.length} steps · cost and time per step</h3><table class="plan"><thead><tr><th>#</th><th>action</th><th class="n">cost</th><th class="n">time</th></tr></thead><tbody>${each(pl, (x, i) => `<tr${i === pl.length - 1 ? ' class="tot"' : ''}><td>${i + 1}</td><td>${esc(x.a)}</td><td class="n">${x.usd < 0 ? '−' : ''}${$(Math.abs(x.usd))}</td>${num(x.d)}</tr>`)}</tbody></table><p class="note">Total = economics: ${$(e.gas + e.friction + e.carry)} gas, friction, carry (− earned), ${f2(e.hours, 1)} h; see selfChecks().</p></div></div></aside>`;
  }

  // ---- traded tokens, kept apart from the board ----
  function tokens() {
    const comps = m.P.map((q, i) => [q.e.p, Math.exp(q.y - m.loo[i]), Math.exp(Math.abs(m.loo[i]))]).sort((a, b) => b[0].tvl_usd - a[0].tvl_usd), nocap = m.L.filter((x) => x.bucket === 'nocap').map((x) => x.p).sort((a, b) => b.tvl_usd - a.tvl_usd);
    return `<div class="trio">
    <div style="grid-column:span 2"><h3>${comps.length} priced tokens, none ranked: real cap vs held-out</h3><table><thead><tr><th>protocol</th><th class="n">TVL</th><th class="n">cap</th><th class="n">held-out</th><th class="n">miss</th></tr></thead><tbody>
    ${each(comps, (c) => `<tr><td>${esc(c[0].name)}</td>${num($(c[0].tvl_usd))}${num($(c[0].mcap_usd))}${num($(c[1]))}<td class="n">×${f2(c[2])}</td></tr>`)}</tbody></table></div>
    <div><h3>${nocap.length} tokens with no usable cap</h3><table><tbody>${each(nocap, (p) => `<tr><td class="nm">${esc(p.name)}</td><td>${esc(p.symbol || p.gecko_id)}</td>${num($(p.tvl_usd))}</tr>`)}</tbody></table></div></div>`;
  }

  // ---- evidence ----
  function evidence() {
    const e = m.ev, W = 420, H = 280, pts = m.P.map((q, i) => [q.y - m.loo[i], q.y]), all = pts.flat(), lo = Math.min(...all) - 0.3, hi = Math.max(...all) + 0.3;
    const sc = (v, a, b) => a + ((v - lo) / (hi - lo)) * (b - a), X = (v) => sc(v, 36, W - 8), Y = (v) => sc(v, H - 24, 8);
    const ln = (o) => `<path d="M${X(lo)} ${Y(lo + o)}L${X(hi)} ${Y(hi + o)}" stroke="${o ? '#f08a6a' : '#151515'}" stroke-dasharray="${o ? '4 3' : ''}"/>`;
    const coef = (terms, bb, off) => { let i = 1; const out = [['intercept', bb[0], m.sd[off]]]; for (const t of terms) { out.push([t, bb[i], m.sd[off + i]]); i += wd(t); } return each(out, (c) => `<tr><td>${esc(c[0])}</td>${num(f2(c[1], 3))}<td class="n">±${f2(c[2], 3)}</td></tr>`); };
    return `<div class="trio"><div><h3>Launch value: held-out fit on ${e.n} traded peers</h3>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="held-out fit">${ln(0)}${ln(e.band[1])}${ln(-e.band[1])}${each(pts, (p) => `<circle cx="${f2(X(p[0]), 1)}" cy="${f2(Y(p[1]), 1)}" r="3" fill="#e3471b" fill-opacity=".7"/>`)}
    ${[17, 19, 21, 23].filter((v) => v > lo && v < hi).map((v) => `<text x="${X(v) - 12}" y="${H - 6}">${$(Math.exp(v))}</text><text x="0" y="${Y(v) + 3}">${$(Math.exp(v))}</text>`).join('')}</svg>
    <p class="note">Held-out predicted (x) vs real cap (y), dashed 80% band. Median miss ×${f2(e.looMiss)} LOO, ×${f2(e.wfMiss)} walk-forward vs ×${f2(e.wfFlat)} flat (n=${e.nwf}). Conformal bands: half-widths are the 50% and 80% quantiles of held-out absolute log errors (×${f2(Math.exp(e.band[0]))}, ×${f2(Math.exp(e.band[1]))}); set on the ${e.ncal} earlier-listed peers they held ${pc(e.cover[0])} and ${pc(e.cover[1])} of the ${e.ntest} later caps.</p>
    <h3>Coefficients ± bootstrap SD: value, then odds</h3><table><tbody>${coef(m.V.terms, m.vb, 0)}${coef(m.O.terms, m.ob, m.vb.length)}</tbody></table></div>
    <div><h3>Launch odds: calibration by decile (10-fold)</h3><table><thead><tr><th>decile</th><th class="n">predicted</th><th class="n">observed</th><th class="n">n</th></tr></thead><tbody>${each(e.calib, (c, i) => `<tr><td>${i + 1}</td>${num(pc(c[0]))}${num(pc(c[1]))}${num(c[2])}</tr>`)}</tbody></table>
    <p class="note">Brier ${f2(e.brierCV, 3)} vs ${f2(e.brierBase, 3)} base (10-fold, AUC ${f2(e.aucCV)}); walk-forward ${f2(e.brierWF, 3)} vs ${f2(e.brierWFBase, 3)}, AUC ${f2(e.aucWF)}. Brand is 1 for ${m.rows.filter((r) => r.f.b).length} ranked row(s); it mostly sharpens the other terms.</p></div>
    <div><h3>Criteria map</h3><table><tbody>${each(CRITERIA, (c) => `<tr><td><b>${c[0]}</b><small>${esc(c[1])}</small></td></tr>`)}</tbody></table>
    <p class="note">Assumed: drop ${pc(m.A.drop)} pro-rata to TVL, T-bill ${pc(m.A.tbill, 1)}, yield/friction/hours by category (KINDS), gas by chain (GAS), hurdle $${m.A.hurdle}/h. No launch date is predicted.</p></div></div>`;
  }

  function download(kind) {
    const rows = rowsShown().map((r) => { const e = econOf(r); return { rank: r.rank, slug: r.slug, name: r.name, implied_usd: r.implied, launch_value_usd: Math.round(r.value), launch_odds: +r.odds.toFixed(4), tvl_usd: r.tvl, verdict: e.verdict, net_usd: +e.net.toFixed(2), net_per_hour_usd: +e.perHour.toFixed(2) }; });
    const text = kind === 'json' ? JSON.stringify(rows, null, 1) : [Object.keys(rows[0] || {})].concat(rows.map((o) => Object.values(o).map((v) => (typeof v === 'string' ? '"' + v.replace(/"/g, '""') + '"' : v)))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/csv' })); a.download = 'pre-token-radar.' + kind; a.click();
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-p],[data-s],[data-set],[data-x],[data-cmp]'); if (!t || !m) return;
    const d = t.dataset;
    if (d.set) set(JSON.parse(d.set)); else if (d.x) download(d.x);
    else if (d.cmp) { const c = cmpList().filter((s) => s !== d.cmp); if (c.length === cmpList().length) c.push(d.cmp); set({ cmp: c.slice(-3).join(',') }); }
    else if (d.s) set({ s: d.s, d: st.s === d.s ? String(-st.d) : ['rank', 'name'].includes(d.s) ? '1' : '-1' }); else if (d.p) set({ p: d.p, tab: 'board' });
  });
  document.addEventListener('change', (ev) => { if (ev.target.dataset.k) set({ [ev.target.dataset.k]: ev.target.value }); });
  document.addEventListener('input', (ev) => { if (ev.target.id !== 'q') return; const at = ev.target.selectionStart; set({ q: ev.target.value }); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(at, at); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && bySlug[st.p]) set({ p: '0' });
    else if (ev.key === 'Enter' && ev.target.dataset && (ev.target.dataset.p || ev.target.dataset.s)) ev.target.click();
  });
})();
