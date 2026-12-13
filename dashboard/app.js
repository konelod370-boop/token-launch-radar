// Pre-Token Radar page: refits RadarModel.build (model.js, the file main.ts ran) on data.js, checks
// itself against what Node wrote, and renders every number from that computation.
// Criteria map (also on the Evidence tab): criterion, then the functions that do it.
const CRITERIA = [
  ['1 Working radar', 'selfChecks(), ledger(), build()'],
  ['2 Value model', 'huber(), fitOdds(), select() held-out tests, explain(), chips(), tokens()'],
  ['3 Farm plans', 'farm(), plan(), bestRoute(), dossier() grid'],
  ['4 The page', 'rowsShown(), set()/readHash(), dossier(), tray(), download()'],
  ['5 Looks made', 'app.css: paper ledger, one vermilion signal, serif heads, mono figures'],
];
(function () {
  'use strict';
  const M = window.RadarModel, S = window.SNAPSHOT, N = window.NODE, app = document.getElementById('app');
  if (!M || !S || !N) { app.textContent = 'data.js missing: run main.ts.'; return; }
  const $ = M.money, esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const pc = (x, d) => (x * 100).toFixed(d || 0) + '%', f2 = (x, d) => x.toFixed(d === undefined ? 2 : d), sx = (x, d) => (x > 0 ? '+' : '') + f2(x, d === undefined ? 1 : d);
  const SEG = { watchlist: 'watchlist', offlist: 'off-list', early: 'early' }, c7s = (r) => (r.change_7d === null ? 'n/a' : sx(r.change_7d) + '%'), wd = (t) => M.TERMS[t]({ fam: '' }).length;
  const LEDGER = [['watchlist', 'watchlist'], ['offlist', 'off-list'], ['early', 'early'], ['comp', 'token, priced'], ['nocap', 'token, no cap'],
    ['category', 'wrapper / CEX'], ['version', 'versioned'], ['name', 'wrapped name'], ['exchange', 'exchange name'], ['brand', 'token brand']];
  const DEF = { tab: 'board', q: '', cat: '', v: '', seg: '', ch: '', pos: '7500', s: 'rank', d: '1', p: '', cmp: '' };
  let m, bySlug = {}, st = Object.assign({}, DEF), ticks, econ = {}, scale;

  setTimeout(start, 20);
  function start() {
    m = M.build(S);
    m.rows.forEach((r) => { bySlug[r.slug] = r; });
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
    const re = rows.filter((r) => M.explain(m, r).implied === r.implied).length, wl = S.watchlist.filter((s) => bySlug[s]).length;
    const plac = m.V.table.concat(m.O.table).filter((t) => /^placebo/.test(t.term));
    return [
      [sum === N.checksum, 'Checksum ' + sum, '= board.json'],
      [rows.every((r, i) => r.rank === i + 1 && (!i || r.implied <= rows[i - 1].implied)), `Ranks 1..${rows.length}`, 'value never rises'],
      [wl === S.watchlist.length, `Watchlist ${wl}/${S.watchlist.length}`, 'all ranked'],
      [m.L.length === S.protocols.length && slugs.size === S.protocols.length, `Ledger ${m.L.length}`, 'each once'],
      [same && gap < 1e-9, 'Refit = printed', 'gap ' + gap.toExponential(0)],
      [re === rows.length, `${re}/${rows.length} re-derive`, 'via explain()'],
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
  const econOf = (r, P) => { const k = r.slug + (P || st.pos); return econ[k] || (econ[k] = M.farm(r, +(P || st.pos))); };
  const cmpList = () => st.cmp.split(',').filter((s) => bySlug[s]);

  function render() {
    const y = scrollY, tab = (k, t) => `<button role="tab" data-tab="${k}" aria-selected="${st.tab === k}">${t}</button>`;
    app.innerHTML = cover() + `<nav class="tabs" role="tablist">${tab('board', 'Board')}${tab('tokens', 'Tokens that trade')}${tab('evidence', 'Evidence')}</nav>` + (st.tab === 'evidence' ? evidence() : st.tab === 'tokens' ? tokens() : board());
    scrollTo(0, y);
  }

  // ---- cover ----
  const NAME = { 'log TVL': 'ln(TVL/$50M)', 'log clock': 'ln(1+years)', 'years with no token': 'years', '7-day growth': 'g7', 'brand records a token': 'brand' };
  const WORD = { 'log TVL': 'TVL', 'log clock': 'time run with no token', 'years with no token': 'time run with no token', '7-day growth': 'seven-day growth', 'brand records a token': 'a same-brand token', category: 'category' };
  function fmla(terms, b) { let i = 1, s = f2(b[0]); for (const t of terms) { const w = wd(t); s += w > 1 ? ` + ${t} effect` : ` ${b[i] < 0 ? '−' : '+'} ${f2(Math.abs(b[i]), 3)}·${NAME[t] || t}`; i += w; } return s; }
  const words = (t) => t.map((x) => WORD[x] || x).join(', ').replace(/, ([^,]*)$/, ' and $1');
  function cover() {
    const e = m.ev, cnt = {}, farmN = m.rows.filter((r) => econOf(r).verdict === 'FARM').length;
    m.L.forEach((x) => { cnt[x.code] = (cnt[x.code] || 0) + 1; });
    const head = `<header class="mast"><h1>Pre-Token Radar <i>·</i> ledger</h1><p>tokens still to come, priced by a model fitted and tested on the snapshot</p>
      <div class="meta">snapshot ${S.as_of} · ${S.protocols.length} protocols · checksum ${M.checksum(m.rows)} · ${m.A.B} bootstrap refits</div></header>
      <p class="formula"><b>Implied value</b> = launch value × launch odds. Launch value is fitted on ${words(m.V.terms)}: exp(${fmla(m.V.terms, m.vb)}), ${e.n} traded peers. Launch odds are fitted on ${words(m.O.terms)}: σ(${fmla(m.O.terms, m.ob)}), ${e.nq} peers, ${e.pos} record a token.</p>`;
    if (st.tab === 'evidence') return head;
    const kv = (k, v, s) => `<div class="kpi"><span>${k}</span><b>${v}</b><small>${s}</small></div>`;
    const out = m.L.filter((x) => !SEG[x.bucket]).sort((a, b) => b.p.tvl_usd - a.p.tvl_usd).slice(0, 4);
    const worst = m.rows.slice().sort((a, b) => econOf(a).perHour - econOf(b).perHour).slice(0, 4), route = bestRoute(+st.pos);
    const terms = (t, fmt, h) => `<table class="terms"><thead><tr><th>${h}</th><th class="n">${t === m.V ? 'LOO' : '10-fold'}</th><th class="n">walk-fwd</th><th class="n">Δ SE</th><th></th></tr></thead><tbody>${t.table.map((r) => `<tr class="${r.kept ? '' : 'out'}"><td>${esc(r.term)}</td><td class="n">${fmt(r.a)}</td><td class="n">${fmt(r.b)}</td><td class="n">${r.z ? r.z.map((z) => sx(z)).join(' ') : ''}</td><td><span class="k${r.kept ? ' in' : ''}">${r.base ? 'base' : r.kept ? 'kept' : 'out'}</span></td></tr>`).join('')}</tbody></table>`;
    return head + `<section class="kpis">${kv('Walk-forward miss', `×${f2(e.wfMiss)} <em>vs ×${f2(e.wfFlat)}</em>`, `median, vs flat multiple, n=${e.nwf}`)}
      ${kv('Band coverage', `${pc(e.cover[0])} · ${pc(e.cover[1])}`, `50·80% bands, ${e.ntest} later peers`)}
      ${kv('Odds Brier', `${f2(e.brierCV, 3)} <em>vs ${f2(e.brierBase, 3)}</em>`, `10-fold vs base; walk-fwd ${f2(e.brierWF, 3)} vs ${f2(e.brierWFBase, 3)}`)}
      ${kv('Odds AUC', `${f2(e.aucCV)} · ${f2(e.aucWF)}`, `10-fold · walk-forward, n=${e.nwfq}`)}
      ${kv('Terms kept', `${m.V.terms.length - 1}/${m.V.table.length - 1} · ${m.O.terms.length}/${m.O.table.length - 1}`, 'value · odds')}
      ${kv('Worth farming', `${farmN} <em>FARM</em>`, `at ${$(+st.pos)}, ≥$${m.A.hurdle}/h`)}
      ${kv('Watchlist', `${S.watchlist.filter((s) => bySlug[s]).length}/${S.watchlist.length}`, `${m.rows.length} ranked`)}</section>
      <section class="ledger"><div class="bar" role="img" aria-label="every protocol accounted for once">${LEDGER.filter((l) => cnt[l[0]]).map((l) => `<div class="b-${l[0]}" style="flex:${cnt[l[0]]}" title="${l[1]}">${cnt[l[0]] > 14 ? cnt[l[0]] : ''}</div>`).join('')}</div>
      <div class="legend"><b>Ledger</b>${LEDGER.filter((l) => cnt[l[0]]).map((l) => `<span><i class="b-${l[0]}"></i>${l[1]} <b class="mono">${cnt[l[0]]}</b></span>`).join('')}<span>= <b class="mono">${m.L.length}</b></span></div>
      <div class="legend"><b>Never ranked</b>${out.map((x) => `<span>${esc(x.p.name)} <small>${$(x.p.tvl_usd)}, ${esc(x.bucket === 'comp' ? 'trades at ' + $(x.p.mcap_usd) : x.bucket === 'nocap' ? 'records ' + (x.p.symbol || x.p.gecko_id) : x.reason)}</small></span>`).join('')}</div></section>
      <section class="ticks">${ticks.map((t) => `<div class="tick${t[0] ? '' : ' fail'}"><b>${esc(t[1])}</b> ${esc(t[2])}</div>`).join('')}</section>
      <section class="trio"><div><h3>Launch value terms, in order</h3>${terms(m.V, (v) => '×' + f2(v), 'term · median miss')}</div>
      <div><h3>Launch odds terms, in order</h3>${terms(m.O, (v) => f2(v, 4), 'term · Brier')}<p class="note">Kept only if both held-out losses fall by over one SE (Δ < −1).</p></div>
      <div><h3>Best route · ${$(+st.pos)} split 5 ways</h3><table><tbody>${route.rows.map((x) => `<tr data-p="${x.r.slug}"><td class="nm">${esc(x.r.name)}</td><td class="n">${$(x.e.net)}</td><td class="n">${$(x.e.perHour)}/h</td></tr>`).join('')}
      <tr class="tot"><td>total, ${f2(route.hours, 1)} h</td><td class="n">${$(route.net)}</td><td class="n">${$(route.net / route.hours)}/h</td></tr></tbody></table>
      <h3>Never farm</h3><table><tbody>${worst.map((r) => `<tr data-p="${r.slug}"><td class="nm">${esc(r.name)}</td><td class="n sig">${$(econOf(r).perHour)}/h</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  // The best five rows by net per hour when the selected position is split evenly across them.
  function bestRoute(P) {
    const rows = m.rows.map((r) => ({ r, e: econOf(r, P / 5) })).filter((x) => x.e.net > 0).sort((a, b) => b.e.perHour - a.e.perHour).slice(0, 5);
    return { rows, net: rows.reduce((s, x) => s + x.e.net, 0), hours: rows.reduce((s, x) => s + x.e.hours, 0) };
  }

  // ---- board ----
  function rowsShown() {
    const q = st.q.toLowerCase(), key = { rank: (r) => r.rank, name: (r) => r.name.toLowerCase(), tvl: (r) => r.tvl, c7: (r) => r.change_7d ?? -1e9, age: (r) => r.age ?? -1, odds: (r) => r.odds, value: (r) => r.value, implied: (r) => r.implied, ph: (r) => econOf(r).perHour }[st.s];
    return m.rows.filter((r) => (!st.cat || r.category === st.cat) && (!st.v || econOf(r).verdict === st.v) && (!st.seg || r.segment === st.seg) && (!st.ch || r.chains.includes(st.ch)) &&
      (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q))).sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * st.d || a.rank - b.rank; });
  }
  const opts = (k, list) => '<option value="">all</option>' + list.map((o) => `<option${st[k] === o ? ' selected' : ''}>${esc(o)}</option>`).join('');
  const uniq = (a) => [...new Set(a)].filter(Boolean).sort();
  function board() {
    const rows = rowsShown(), r0 = bySlug[st.p], filt = ['q', 'cat', 'v', 'seg', 'ch'].filter((k) => st[k]).length;
    const th = (k, t, c) => `<th class="${c || ''}${st.s === k ? ' on' : ''}" data-s="${k}" tabindex="0" aria-sort="${st.s === k ? (st.d === '1' ? 'ascending' : 'descending') : 'none'}">${t}${st.s === k ? (st.d === '1' ? ' ▲' : ' ▼') : ''}</th>`;
    return `<div class="controls"><label>Search<input id="q" type="search" value="${esc(st.q)}" placeholder="name, category, chain"></label>
      <label>Category<select data-k="cat">${opts('cat', uniq(m.rows.map((r) => r.category)))}</select></label>
      <label>Verdict<select data-k="v">${opts('v', ['FARM', 'MARGINAL', 'SKIP'])}</select></label>
      <label>Segment<select data-k="seg">${opts('seg', Object.keys(SEG))}</select></label>
      <label>Chain<select data-k="ch">${opts('ch', uniq(m.rows.flatMap((r) => r.chains)))}</select></label>
      <label>Position, 12 weeks<span class="seg">${M.POSITIONS.map((p) => `<button data-pos="${p}" aria-pressed="${+st.pos === p}">${p >= 1e3 ? p / 1e3 + 'k' : p}</button>`).join('')}</span></label>
      <button class="btn" data-x="csv">CSV</button><button class="btn" data-x="json">JSON</button>
      <span class="count"><b class="mono">${rows.length}</b> of ${m.rows.length} rows${filt ? ` · ${filt} filter${filt > 1 ? 's' : ''} <button class="btn" data-reset>clear</button>` : ''}</span></div>${tray()}
      <div class="split${r0 ? ' open' : ''}"><table class="board"><thead><tr>${th('rank', '#', 'n')}${th('name', 'Protocol · why')}${th('tvl', 'TVL', 'n wide')}${th('c7', '7d', 'n wide')}${th('age', 'No token', 'n wide')}${th('odds', 'Odds', 'wide')}${th('value', 'If it launches', 'n wide')}${th('implied', 'Implied · 50% band', 'n')}${th('ph', 'Verdict · $/h', 'n')}</tr></thead>
      <tbody>${rows.map(tr).join('') || '<tr><td colspan="9" class="mute">No protocol matches these filters.</td></tr>'}</tbody></table>${r0 ? dossier(r0) : ''}</div>`;
  }
  // Three chips per row from explain(): launch value from TVL, odds shift from the clock and from growth.
  function chips(r) {
    const x = M.explain(m, r), lg = Math.log(x.odds / (1 - x.odds)), sh = (t) => { const c = x.to.find((z) => z[0] === t); return c ? sx(Math.round((x.odds - M.sig(lg - c[3])) * 100), 0) + 'pt' : 'out'; };
    const clock = m.O.terms.includes('log clock') ? 'log clock' : 'years with no token';
    return `<span class="chips"><i>TVL→${$(x.value)}</i><i>clock ${sh(clock)}</i><i>g7 ${sh('7-day growth')}</i></span>`;
  }
  function tr(r) {
    const e = econOf(r);
    return `<tr data-p="${r.slug}" tabindex="0"${st.p === r.slug ? ' class="sel"' : ''}><td class="n">${r.rank}<small>${r.rankLo}–${r.rankHi}</small></td>
      <td class="nm">${r.segment === 'watchlist' ? '<span class="wl">WL</span>' : ''}<b title="${esc(r.name)}">${esc(r.name)}</b>${chips(r)}</td>
      <td class="n wide">${$(r.tvl)}</td><td class="n wide">${c7s(r)}</td><td class="n wide">${r.age === null ? 'n/a' : f2(r.age / 365, 1) + 'y'}</td>
      <td class="mono wide"><span class="odds"><i style="width:${pc(r.odds)}"></i></span>${pc(r.odds)}</td><td class="n wide">${$(r.value)}</td>
      <td class="n"><b>${$(r.implied)}</b><div class="whisk"><i style="left:${f2(scale(r.band[1]), 1)}%;width:${f2(scale(r.band[2]) - scale(r.band[1]), 1)}%"></i><em style="left:${f2(scale(r.implied), 1)}%"></em></div></td>
      <td class="n"><span class="v ${e.verdict}">${e.verdict}</span><small>${$(e.perHour)}/h</small></td></tr>`;
  }
  // Up to three rows side by side.
  function tray() {
    const c = cmpList().map((s) => bySlug[s]); if (!c.length) return '';
    const line = (k, f) => `<tr><td>${k}</td>${c.map((r) => `<td class="n">${f(r, econOf(r))}</td>`).join('')}</tr>`;
    return `<table class="tray"><thead><tr><th>compare</th>${c.map((r) => `<th class="n">${esc(r.name)} <button class="x" data-cmp="${r.slug}" aria-label="remove">✕</button></th>`).join('')}</tr></thead><tbody>
      ${line('TVL', (r) => $(r.tvl))}${line('clock, years', (r) => f2(r.f.y, 1))}${line('growth 7d', (r) => c7s(r))}${line('odds', (r) => pc(r.odds))}
      ${line('value', (r) => $(r.value))}${line('implied', (r) => $(r.implied))}${line('net · $/h', (r, e) => `${$(e.net)} · ${$(e.perHour)}/h`)}</tbody></table>`;
  }

  // ---- one protocol's dossier ----
  function oddsCurve(r) {
    const W = 300, H = 100, px = (t) => 28 + (t / 6) * (W - 36), py = (p) => 6 + (1 - p) * (H - 24), at = (t) => M.sig(M.dot(m.ob, M.row(Object.assign({}, r.f, { y: t }), m.O.terms)));
    const d = [...Array(31)].map((_, i) => (i ? 'L' : 'M') + f2(px(i / 5), 1) + ' ' + f2(py(at(i / 5)), 1)).join(''), x = Math.min(6, r.f.y);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="odds by clock"><path d="M28 ${py(0)}H${W - 8}M28 ${py(1)}H${W - 8}" stroke="#d9d9d3"/><path d="${d}" fill="none" stroke="#151515" stroke-width="1.6"/>
      <circle cx="${px(x)}" cy="${py(at(x))}" r="4.5" fill="#e3471b"/><text x="0" y="${py(1) + 3}">100%</text><text x="8" y="${py(0) + 3}">0%</text>${[0, 2, 4, 6].map((t) => `<text x="${px(t) - 3}" y="${H - 3}">${t}y</text>`).join('')}<text x="${W - 140}" y="${H - 28}">now ${pc(r.odds, 1)} at ${f2(r.f.y, 1)}y</text></svg>`;
  }
  function dossier(r) {
    const x = M.explain(m, r), e = econOf(r), f = (v) => (v >= 0 ? '+' : '−') + f2(Math.abs(v), 3), inCmp = cmpList().includes(r.slug);
    const line = (t) => `<tr><td>${esc(t[0])}</td><td class="n">${t[2].length > 1 ? 'effect' : f2(t[2][0], 3) + ' × ' + f2(t[1][0], 3)}</td><td class="n">`;
    const peers = m.P.map((q, i) => [q, m.loo[i]]).sort((a, b) => Math.abs(a[0].f.l - r.f.l) - Math.abs(b[0].f.l - r.f.l)).slice(0, 3);
    const grid = M.DROPS.map((s) => `<tr><td>${pc(s)}</td>${M.POSITIONS.map((p) => { const g = M.farm(r, p, s); return `<td class="${g.verdict}">${$(g.net)}</td>`; }).join('')}</tr>`).join('');
    const kv = (k, v, c) => `<tr${c ? ' class="tot"' : ''}><td>${k}</td><td class="n">${v}</td></tr>`;
    return `<aside class="dossier" aria-label="Protocol dossier"><div class="dh"><div><p>Rank ${r.rank} of ${m.rows.length} · bootstrap 90% ${r.rankLo}–${r.rankHi} · ${SEG[r.segment]} · ${esc(r.category || '—')}</p><h2>${esc(r.name)}</h2>
      <p>${$(r.tvl)} TVL · ${r.change_7d === null ? 'no 7d change' : sx(r.change_7d) + '% in 7 days'} · ${r.age === null ? 'listing date unknown' : r.age + ' days with no token'} · ${esc(r.chains.slice(0, 6).join(', '))}</p>${r.flags.length ? `<p class="sig">Caution: ${esc(r.flags.join('; '))}</p>` : ''}</div>
      <div><button class="btn" data-cmp="${r.slug}" aria-pressed="${inCmp}">${inCmp ? '− compare' : '+ compare'}</button> <button class="x" data-close aria-label="Close dossier">✕</button></div></div>
      <div class="dgrid"><div><h3>How the implied value is built</h3><table><tbody>
        <tr><td>a $50M peer</td><td class="n">exp(${f2(m.vb[0], 3)})</td><td class="n">${$(Math.exp(m.vb[0]))}</td></tr>${x.tv.map((t) => line(t) + '×' + f2(Math.exp(t[3]), 3) + '</td></tr>').join('')}
        <tr class="tot"><td>launch value</td><td></td><td class="n">${$(x.value)}</td></tr>
        <tr><td>odds base</td><td class="n">logit</td><td class="n">${f(m.ob[0])}</td></tr>${x.to.map((t) => line(t) + f(t[3]) + '</td></tr>').join('')}
        <tr class="tot"><td>launch odds</td><td class="n">σ(${f2(Math.log(x.odds / (1 - x.odds)), 3)})</td><td class="n">${pc(x.odds, 1)}</td></tr>
        <tr class="tot"><td>implied = value × odds</td><td></td><td class="n big">${$(x.implied)}</td></tr></tbody></table>
        <p class="note">50% band ${$(r.band[1])}–${$(r.band[2])} · 80% band ${$(r.band[0])}–${$(r.band[3])}, from held-out errors. Tested and out on both sides: ${[...new Set(m.V.table.concat(m.O.table).filter((t) => !t.kept && !/^placebo/.test(t.term)).map((t) => t.term))].filter((t) => !m.V.terms.concat(m.O.terms).includes(t)).join(', ')}.</p>
        <h3>Launch odds by years with no token</h3>${oddsCurve(r)}
        <h3>Nearest priced peers, held-out</h3><table><tbody>${peers.map((q) => `<tr><td class="nm">${esc(q[0].e.p.name)}</td><td class="n">${$(q[0].e.p.tvl_usd)}</td><td class="n">cap ${$(q[0].e.p.mcap_usd)}</td><td class="n">miss ×${f2(Math.exp(Math.abs(q[1])))}</td></tr>`).join('')}</tbody></table></div>
      <div><h3>Farm economics · ${$(e.P)} for ${e.W} weeks</h3><table><tbody>${kv(`capture: ${pc(e.s)} drop × ${f2((100 * e.P) / (r.tvl + e.P), 4)}% of TVL`, $(e.capture))}${kv(`gas on ${esc(r.route)}, ${e.tx} tx`, '−' + $(e.gas))}${kv('entry + exit friction', '−' + $(e.friction))}
        ${kv(`carry vs ${pc(m.A.tbill, 1)} T-bill`, (e.carry > 0 ? '−' : '+') + $(Math.abs(e.carry)))}${kv(`total · net · ${f2(e.hours, 1)} h`, `${$(e.net)} · ${$(e.perHour)}/h`, 1)}
        ${kv(`verdict at $${m.A.hurdle}/h`, `<span class="v ${e.verdict}">${e.verdict}</span>`)}${kv('break-even drop share', e.dropBE <= 0 ? '0%' : e.dropBE > 1 ? '>100%' : pc(e.dropBE, 2))}</tbody></table>
      <h3>Net by drop share × position</h3><table class="sens"><thead><tr><th>drop</th>${M.POSITIONS.map((p) => `<th class="n">${$(p)}</th>`).join('')}</tr></thead><tbody>${grid}</tbody></table>
      <h3>Farm plan · ${M.plan(r, e).length} steps</h3><ol>${M.plan(r, e).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div></div></aside>`;
  }

  // ---- traded tokens, kept apart from the board ----
  function tokens() {
    const comps = m.P.map((q, i) => [q.e.p, Math.exp(q.y - m.loo[i]), Math.exp(Math.abs(m.loo[i]))]).sort((a, b) => b[0].tvl_usd - a[0].tvl_usd), nocap = m.L.filter((x) => x.bucket === 'nocap').map((x) => x.p).sort((a, b) => b.tvl_usd - a.tvl_usd);
    return `<p class="note">Never on the board: ${comps.length} traded tokens (the value peers, vs leave-one-out) and ${nocap.length} tokens with no usable cap.</p><div class="trio">
      <div style="grid-column:span 2"><h3>Token trades: real cap vs held-out</h3><table><thead><tr><th>protocol</th><th class="n">TVL</th><th class="n">real cap</th><th class="n">held-out</th><th class="n">miss</th></tr></thead><tbody>
      ${comps.map((c) => `<tr><td>${esc(c[0].name)}</td><td class="n">${$(c[0].tvl_usd)}</td><td class="n">${$(c[0].mcap_usd)}</td><td class="n">${$(c[1])}</td><td class="n">×${f2(c[2])}</td></tr>`).join('')}</tbody></table></div>
      <div><h3>Token, no usable cap</h3><table><tbody>${nocap.map((p) => `<tr><td class="nm">${esc(p.name)}</td><td>${esc(p.symbol || p.gecko_id)}</td><td class="n">${$(p.tvl_usd)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  // ---- evidence ----
  function evidence() {
    const e = m.ev, W = 420, H = 280, pts = m.P.map((q, i) => [q.y - m.loo[i], q.y]), all = pts.flat(), lo = Math.min(...all) - 0.3, hi = Math.max(...all) + 0.3;
    const sc = (v, a, b) => a + ((v - lo) / (hi - lo)) * (b - a), X = (v) => sc(v, 36, W - 8), Y = (v) => sc(v, H - 24, 8);
    const ln = (o) => `<path d="M${X(lo)} ${Y(lo + o)}L${X(hi)} ${Y(hi + o)}" stroke="${o ? '#f08a6a' : '#151515'}" stroke-dasharray="${o ? '4 3' : ''}"/>`;
    const coef = (terms, bb, off) => { let i = 1; const out = [['intercept', bb[0], m.sd[off]]]; for (const t of terms) { out.push([t, bb[i], m.sd[off + i]]); i += wd(t); } return out.map((c) => `<tr><td>${esc(c[0])}</td><td class="n">${f2(c[1], 3)}</td><td class="n">±${f2(c[2], 3)}</td></tr>`).join(''); };
    return `<div class="trio"><div><h3>Launch value: held-out fit on ${e.n} traded peers</h3>
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="leave-one-out predicted against real market cap">${ln(0)}${ln(e.band[1])}${ln(-e.band[1])}${pts.map((p) => `<circle cx="${f2(X(p[0]), 1)}" cy="${f2(Y(p[1]), 1)}" r="3" fill="#e3471b" fill-opacity=".7"/>`).join('')}
      ${[17, 19, 21, 23].filter((v) => v > lo && v < hi).map((v) => `<text x="${X(v) - 12}" y="${H - 6}">${$(Math.exp(v))}</text><text x="0" y="${Y(v) + 3}">${$(Math.exp(v))}</text>`).join('')}</svg>
      <p class="note">Leave-one-out predicted cap (x) against real cap (y); dashed: 80% band. Median miss ×${f2(e.looMiss)} LOO, ×${f2(e.wfMiss)} walk-forward vs ×${f2(e.wfFlat)} flat (n=${e.nwf}). Bands are conformal: half-widths are the 50% and 80% quantiles of held-out absolute log errors (×${f2(Math.exp(e.band[0]))}, ×${f2(Math.exp(e.band[1]))}). With widths and fit from the ${e.ncal} earlier-listed peers they held ${pc(e.cover[0])} and ${pc(e.cover[1])} of the ${e.ntest} later caps.</p>
      <h3>Coefficients ± bootstrap SD: value, then odds</h3><table><tbody>${coef(m.V.terms, m.vb, 0)}${coef(m.O.terms, m.ob, m.vb.length)}</tbody></table></div>
      <div><h3>Launch odds: calibration by decile (10-fold)</h3><table><thead><tr><th>decile</th><th class="n">predicted</th><th class="n">observed</th><th class="n">n</th></tr></thead><tbody>${e.calib.map((c, i) => `<tr><td>${i + 1}</td><td class="n">${pc(c[0])}</td><td class="n">${pc(c[1])}</td><td class="n">${c[2]}</td></tr>`).join('')}</tbody></table>
      <p class="note">Brier ${f2(e.brierCV, 3)} vs ${f2(e.brierBase, 3)} base (10-fold, AUC ${f2(e.aucCV)}); walk-forward ${f2(e.brierWF, 3)} vs ${f2(e.brierWFBase, 3)}, AUC ${f2(e.aucWF)}. Brand is 1 for ${m.rows.filter((r) => r.f.b).length} ranked row(s), so it mostly sharpens the other terms. Category shrinkage is picked by CV inside each training fold.</p>
</div>
      <div><h3>Criteria map</h3><table><tbody>${CRITERIA.map((c) => `<tr><td><b>${c[0]}</b><small>${esc(c[1])}</small></td></tr>`).join('')}</tbody></table>
      <p class="note">Assumed: drop ${pc(m.A.drop)} pro-rata to TVL; T-bill ${pc(m.A.tbill, 1)}; yield, friction, hours by category (KINDS); gas by chain (GAS); hurdle $${m.A.hurdle}/h. No launch date is predicted; DefiLlama's record is not proof none exists.</p></div></div>`;
  }

  function download(kind) {
    const rows = rowsShown().map((r) => { const e = econOf(r); return { rank: r.rank, slug: r.slug, name: r.name, implied_usd: r.implied, launch_value_usd: Math.round(r.value), launch_odds: +r.odds.toFixed(4), tvl_usd: r.tvl, verdict: e.verdict, net_usd: +e.net.toFixed(2), net_per_hour_usd: +e.perHour.toFixed(2) }; });
    const text = kind === 'json' ? JSON.stringify(rows, null, 1) : [Object.keys(rows[0] || {}).join(',')].concat(rows.map((o) => Object.values(o).map((v) => (/[",]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v)).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/csv' })); a.download = 'pre-token-radar.' + kind; a.click();
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-p],[data-s],[data-tab],[data-pos],[data-x],[data-close],[data-reset],[data-cmp]'); if (!t || !m) return;
    const d = t.dataset;
    if (d.cmp) { const c = cmpList().filter((s) => s !== d.cmp); if (c.length === cmpList().length) c.push(d.cmp); set({ cmp: c.slice(-3).join(',') }); }
    else if (d.tab) set({ tab: d.tab, p: '' }); else if (d.s) set({ s: d.s, d: st.s === d.s ? String(-st.d) : ['rank', 'name'].includes(d.s) ? '1' : '-1' });
    else if (d.pos) set({ pos: d.pos }); else if (d.x) download(d.x); else if ('close' in d) set({ p: '0' });
    else if ('reset' in d) set({ q: '', cat: '', v: '', seg: '', ch: '' }); else if (d.p) set({ p: d.p, tab: 'board' });
  });
  document.addEventListener('change', (ev) => { if (ev.target.dataset.k) set({ [ev.target.dataset.k]: ev.target.value }); });
  document.addEventListener('input', (ev) => { if (ev.target.id !== 'q') return; const at = ev.target.selectionStart; set({ q: ev.target.value }); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(at, at); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && bySlug[st.p]) set({ p: '0' });
    else if (ev.key === 'Enter' && ev.target.dataset && (ev.target.dataset.p || ev.target.dataset.s)) ev.target.click();
  });
})();
