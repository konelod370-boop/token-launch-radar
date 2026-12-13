// Pre-Token Radar page: refits RadarModel.build (model.js, the file main.ts ran) on the snapshot in
// data.js, checks itself against what Node wrote, and renders the evidence cover, the board, each
// protocol's dossier and the evidence view. Every number shown is computed here.
(function () {
  'use strict';
  const M = window.RadarModel, S = window.SNAPSHOT, N = window.NODE, app = document.getElementById('app');
  if (!M || !S || !N) { app.textContent = 'data.js is missing: run main.ts to write it beside dashboard/.'; return; }
  const $ = M.money, esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const pc = (x, d) => (x * 100).toFixed(d || 0) + '%', f2 = (x, d) => x.toFixed(d === undefined ? 2 : d), sx = (x) => (x > 0 ? '+' : '') + f2(x, 1);
  const SEG = { watchlist: 'watchlist', offlist: 'off-list', early: 'early' };
  const LEDGER = [['watchlist', 'ranked · watchlist'], ['offlist', 'ranked · off-list, over floor'], ['early', 'ranked · early, under $50M'], ['comp', 'token trades · priced comp'], ['nocap', 'token · no usable cap'],
    ['category', 'set aside · wrapper category or CEX'], ['version', 'set aside · versioned'], ['name', 'set aside · wrapped name'], ['exchange', 'set aside · exchange name'], ['brand', 'set aside · brand of a token']];
  const DEF = { tab: 'board', q: '', cat: '', v: '', seg: '', ch: '', pos: '7500', s: 'rank', d: '1', p: '' };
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
    const coef = N.value_coef.concat(N.odds_coef), mine = m.vb.concat(m.ob), dmax = Math.max(...mine.map((v, i) => Math.abs(v - coef[i])));
    const sameTerms = N.value_terms.join() === m.V.terms.join() && N.odds_terms.join() === m.O.terms.join() && coef.length === mine.length;
    const re = rows.filter((r) => M.explain(m, r).implied === r.implied).length;
    const plac = m.V.table.concat(m.O.table).filter((t) => /^placebo/.test(t.term)), wl = S.watchlist.filter((s) => bySlug[s]).length;
    return [
      [sum === N.checksum, 'Board checksum', `page ${sum} = board.json ${N.checksum}`],
      [rows.every((r, i) => r.rank === i + 1 && (!i || r.implied <= rows[i - 1].implied)), 'Ranks 1..' + rows.length + ' in order', 'implied value never rises down the board'],
      [wl === S.watchlist.length, `Watchlist ${wl}/${S.watchlist.length}`, 'every watchlist slug is ranked'],
      [m.L.length === S.protocols.length && slugs.size === S.protocols.length, `Ledger sums to ${m.L.length}`, `each of ${S.protocols.length} protocols once`],
      [sameTerms && dmax < 1e-9, 'Browser refit = printed fit', `max coefficient gap ${dmax.toExponential(1)}`],
      [re === rows.length, `${re}/${rows.length} values re-derive`, 'from the printed terms in explain()'],
      [plac.length > 0 && plac.every((t) => !t.kept), `${plac.filter((t) => !t.kept).length}/${plac.length} placebos rejected`, 'slug length and slug hash'],
    ];
  }

  function readHash() { const h = new URLSearchParams(location.hash.slice(1)); st = Object.assign({}, DEF); for (const k in DEF) if (h.has(k)) st[k] = h.get(k); }
  function set(p) {
    Object.assign(st, p); const h = new URLSearchParams();
    for (const k in DEF) if (st[k] !== DEF[k]) h.set(k, st[k]);
    history.replaceState(null, '', h.toString() ? '#' + h : location.pathname); render();
  }
  const econOf = (r) => { const k = r.slug + st.pos; return econ[k] || (econ[k] = M.farm(r, +st.pos)); };

  function render() {
    const y = scrollY;
    app.innerHTML = cover() + `<nav class="tabs" role="tablist"><button role="tab" data-tab="board" aria-selected="${st.tab === 'board'}">Board</button><button role="tab" data-tab="evidence" aria-selected="${st.tab === 'evidence'}">Evidence</button></nav>` + (st.tab === 'evidence' ? evidence() : board());
    scrollTo(0, y);
  }

  // ---- cover: formula, KPIs, accounting, ticks, the two term tables ----
  const NAME = { 'log TVL': 'ln(TVL/$50M)', 'years with no token': 'years', '7-day growth': 'g7', category: 'category', 'chain count': 'ln chains', curvature: 'ln²' };
  function fmla(terms, b) { let i = 1, s = f2(b[0]); for (const t of terms) { const w = M.TERMS[t]({ fam: '' }).length; s += w > 1 ? ' + ' + NAME[t] + ' effect' : ` ${b[i] < 0 ? '−' : '+'} ${f2(Math.abs(b[i]), 3)}·${NAME[t]}`; i += w; } return s; }
  function cover() {
    const e = m.ev, cnt = {}, farmN = m.rows.filter((r) => econOf(r).verdict === 'FARM').length;
    m.L.forEach((x) => { cnt[x.code] = (cnt[x.code] || 0) + 1; });
    const out = m.L.filter((x) => !SEG[x.bucket]).sort((a, b) => b.p.tvl_usd - a.p.tvl_usd).slice(0, 6);
    const worst = m.rows.slice().sort((a, b) => econOf(a).perHour - econOf(b).perHour).slice(0, 5);
    const kv = (k, v, s) => `<div class="kpi"><span>${k}</span><b>${v}</b><small>${s}</small></div>`;
    const termRows = (t, fmt, cols) => t.table.map((r) => `<tr class="${r.kept ? '' : 'out'}"><td>${esc(r.term)}</td><td class="n">${fmt(r.a)}</td><td class="n">${fmt(r.b)}</td><td class="n">${r.z ? r.z.map(sx).join(' / ') : '—'}</td><td>${r.base ? '<span class="k in">base</span>' : r.kept ? '<span class="k in">kept</span>' : '<span class="k">out</span>'}</td></tr>`).join('');
    return `<header class="mast"><div><h1>Pre-Token Radar <i>·</i> ledger</h1><p>Protocols that record no token, priced by a model fitted and tested on the snapshot itself.</p></div>
      <div class="meta">snapshot ${S.as_of} · ${S.protocols.length} protocols<br>board checksum ${M.checksum(m.rows)} · bootstrap ${m.A.B} refits, seed ${m.A.seed}</div></header>
      <p class="formula"><b>Implied value</b> = launch value × launch odds, where launch value = exp(${fmla(m.V.terms, m.vb)}) fitted on ${e.n} traded peers, and launch odds = σ(${fmla(m.O.terms, m.ob)}) fitted on ${e.nq} peers (${e.pos} record a token).</p>
      ${st.tab === 'evidence' ? '' : `<section class="kpis">${kv('Walk-forward miss', `×${f2(e.wfMiss)} <em>vs ×${f2(e.wfFlat)}</em>`, `median held-out miss on market cap vs a flat multiple, n=${e.nwf}`)}
        ${kv('Band honesty', `${pc(e.hit50)} · ${pc(e.hit80)}`, `real caps inside P25–P75 · P10–P90 (aim 50 · 80), n=${e.tested}`)}
        ${kv('Odds Brier · AUC', `${f2(e.brierCV, 3)} <em>vs ${f2(e.brierBase, 3)}</em>`, `10-fold vs base rate; AUC ${f2(e.aucCV)} · walk-forward ${f2(e.brierWF, 3)} vs ${f2(e.brierWFBase, 3)}, AUC ${f2(e.aucWF)}`)}
        ${kv('Terms kept', `${m.V.terms.length - 1}/${m.V.table.length - 1} · ${m.O.terms.length}/${m.O.table.length - 1}`, `value candidates beyond log TVL · odds candidates; ${m.V.table.concat(m.O.table).filter((t) => /^placebo/.test(t.term) && !t.kept).length} placebos out`)}
        ${kv('Worth farming', `${farmN} <em>FARM</em>`, `of ${m.rows.length} at ${$(+st.pos)} for ${m.A.weeks} weeks, ≥ $${m.A.hurdle}/hour`)}
        ${kv('Watchlist', `${S.watchlist.filter((s) => bySlug[s]).length}/${S.watchlist.length}`, `${m.rows.length} ranked, the floor not the ceiling`)}</section>
      <section class="row ledger"><div><div class="bar" role="img" aria-label="Every protocol accounted for once">${LEDGER.filter((l) => cnt[l[0]]).map((l) => `<div class="b-${l[0]}" style="flex:${cnt[l[0]]}" title="${l[1]}: ${cnt[l[0]]}">${cnt[l[0]] > 14 ? cnt[l[0]] : ''}</div>`).join('')}</div>
        <div class="legend">${LEDGER.filter((l) => cnt[l[0]]).map((l) => `<span><i class="b-${l[0]}"></i>${l[1]} <b class="mono">${cnt[l[0]]}</b></span>`).join('')}<span>= <b class="mono">${m.L.length}</b></span></div>
        <div class="strip"><b>Never ranked</b>${out.map((x) => `<span>${esc(x.p.name)} ${$(x.p.tvl_usd)} <small>${esc(x.bucket === 'comp' ? 'token trades, cap ' + $(x.p.mcap_usd) : x.bucket === 'nocap' ? 'records ' + (x.p.symbol || x.p.gecko_id) : x.reason)}</small></span>`).join('')}</div></div></section>
      <section class="row ticks">${ticks.map((t) => `<div class="tick${t[0] ? '' : ' fail'}"><b>${esc(t[1])}</b>${esc(t[2])}</div>`).join('')}</section>
      <section class="row" style="grid-template-columns:1fr 1fr .62fr">
        <div><h3>Launch value terms, in order</h3><table class="terms"><thead><tr><th>term</th><th class="n">LOO miss</th><th class="n">walk-fwd</th><th class="n">Δ loss, SE</th><th></th></tr></thead><tbody>${termRows(m.V, (v) => '×' + f2(v))}</tbody></table></div>
        <div><h3>Launch odds terms, in order</h3><table class="terms"><thead><tr><th>term</th><th class="n">10-fold Brier</th><th class="n">walk-fwd</th><th class="n">Δ loss, SE</th><th></th></tr></thead><tbody>${termRows(m.O, (v) => f2(v, 4))}</tbody></table></div>
        <div><h3>Never farm</h3><table><tbody>${worst.map((r) => `<tr data-p="${r.slug}"><td>${esc(r.name)}<small>${esc(r.category || '')}</small></td><td class="n sig">${$(econOf(r).perHour)}/h</td></tr>`).join('')}</tbody></table>
        <p class="note">A term is kept only if both held-out losses fall by more than one standard error of the paired gain (Δ below −1). Misses are median factors on market cap.</p></div></section>`}`;
  }

  // ---- board ----
  function rowsShown() {
    const q = st.q.toLowerCase(), key = { rank: (r) => r.rank, name: (r) => r.name.toLowerCase(), tvl: (r) => r.tvl, c7: (r) => r.change_7d ?? -1e9, age: (r) => r.age ?? -1, odds: (r) => r.odds, value: (r) => r.value, implied: (r) => r.implied, ph: (r) => econOf(r).perHour }[st.s];
    return m.rows.filter((r) => (!st.cat || r.category === st.cat) && (!st.v || econOf(r).verdict === st.v) && (!st.seg || r.segment === st.seg) && (!st.ch || r.chains.includes(st.ch)) &&
      (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q))).sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * st.d || a.rank - b.rank; });
  }
  const opts = (k, all, list) => `<option value="">${all}</option>` + list.map((o) => `<option${st[k] === o[0] ? ' selected' : ''} value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
  const uniq = (a) => [...new Set(a)].sort();
  function board() {
    const rows = rowsShown(), r0 = bySlug[st.p];
    const th = (k, t, c) => `<th class="${c || ''}${st.s === k ? ' on' : ''}" data-s="${k}" tabindex="0" aria-sort="${st.s === k ? (st.d === '1' ? 'ascending' : 'descending') : 'none'}">${t}${st.s === k ? (st.d === '1' ? ' ▲' : ' ▼') : ''}</th>`;
    return `<div class="controls"><label>Search<input id="q" type="search" value="${esc(st.q)}" placeholder="name, category, chain"></label>
      <label>Category<select data-k="cat">${opts('cat', 'all', uniq(m.rows.map((r) => r.category || '')).filter(Boolean).map((c) => [c, c]))}</select></label>
      <label>Verdict<select data-k="v">${opts('v', 'all', [['FARM', 'FARM'], ['MARGINAL', 'MARGINAL'], ['SKIP', 'SKIP']])}</select></label>
      <label>Segment<select data-k="seg">${opts('seg', 'all', Object.entries(SEG))}</select></label>
      <label>Chain<select data-k="ch">${opts('ch', 'all', uniq(m.rows.flatMap((r) => r.chains)).map((c) => [c, c]))}</select></label>
      <label>Position, ${m.A.weeks} weeks<span class="seg">${M.POSITIONS.map((p) => `<button data-pos="${p}" aria-pressed="${+st.pos === p}">${$(p).replace(',000', 'k').replace(',500', '.5k')}</button>`).join('')}</span></label>
      <button class="btn" data-x="csv">CSV</button><button class="btn" data-x="json">JSON</button>
      <span class="count"><b class="mono">${rows.length}</b> of ${m.rows.length} rows${st.q || st.cat || st.v || st.seg || st.ch ? ' · <button class="btn" data-reset>clear filters</button>' : ''}</span></div>
      <div class="split${r0 ? ' open' : ''}"><table class="board"><thead><tr>${th('rank', '#', 'n')}${th('name', 'Protocol')}${th('tvl', 'TVL', 'n wide')}${th('c7', '7d', 'n wide')}${th('age', 'No token', 'n wide')}${th('odds', 'Launch odds', 'w2')}${th('value', 'If it launches', 'n wide')}${th('implied', 'Implied · P25–P75', 'n')}${th('ph', 'Verdict · net · $/h', 'n')}</tr></thead>
      <tbody>${rows.map(tr).join('') || '<tr><td colspan="9" class="mute">No protocol matches these filters.</td></tr>'}</tbody></table>${r0 ? dossier(r0) : ''}</div>`;
  }
  function tr(r) {
    const e = econOf(r);
    return `<tr data-p="${r.slug}" tabindex="0"${st.p === r.slug ? ' class="sel"' : ''}><td class="n">${r.rank}<small>${r.rankLo}–${r.rankHi}</small></td>
      <td><b>${esc(r.name)}</b>${r.segment === 'watchlist' ? '<span class="wl">WL</span>' : ''}<small>${esc(r.category || '—')} · ${esc(r.route)}</small></td>
      <td class="n wide">${$(r.tvl)}</td><td class="n wide">${r.change_7d === null ? 'n/a' : sx(r.change_7d) + '%'}</td><td class="n wide">${r.age === null ? 'n/a' : f2(r.age / 365, 1) + 'y'}</td>
      <td class="mono w2"><span class="odds"><i style="width:${pc(r.odds)}"></i></span>${pc(r.odds)}</td><td class="n wide">${$(r.value)}</td>
      <td class="n"><b>${$(r.implied)}</b><div class="whisk"><i style="left:${f2(scale(r.band[1]), 1)}%;width:${f2(scale(r.band[2]) - scale(r.band[1]), 1)}%"></i><em style="left:${f2(scale(r.implied), 1)}%"></em></div></td>
      <td class="n"><span class="v ${e.verdict}">${e.verdict}</span><small>${$(e.net)} · ${$(e.perHour)}/h</small></td></tr>`;
  }

  // ---- one protocol's dossier ----
  function oddsCurve(r) {
    const W = 300, H = 110, px = (t) => 28 + (t / 6) * (W - 36), py = (p) => 8 + (1 - p) * (H - 26), at = (t) => M.sig(M.dot(m.ob, M.row(Object.assign({}, r.f, { y: t }), m.O.terms)));
    const d = [...Array(31)].map((_, i) => (i ? 'L' : 'M') + f2(px(i / 5), 1) + ' ' + f2(py(at(i / 5)), 1)).join(''), x = Math.min(6, r.f.y);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="launch odds against years with no token"><path d="M28 ${py(0)}H${W - 8}M28 ${py(1)}H${W - 8}" stroke="#d9d9d3"/><path d="${d}" fill="none" stroke="#151515" stroke-width="1.6"/>
      <circle cx="${px(x)}" cy="${py(at(x))}" r="4.5" fill="#e3471b"/><text x="2" y="${py(1) + 3}">100%</text><text x="8" y="${py(0) + 3}">0%</text>${[0, 2, 4, 6].map((t) => `<text x="${px(t) - 3}" y="${H - 3}">${t}y</text>`).join('')}<text x="${W - 150}" y="${H - 30}">now ${pc(r.odds, 1)} at ${f2(r.f.y, 1)}y</text></svg>`;
  }
  function dossier(r) {
    const x = M.explain(m, r), e = econOf(r), f = (v) => (v >= 0 ? '+' : '−') + f2(Math.abs(v), 3);
    const line = (t) => `<tr><td>${esc(t[0])}</td><td class="n">${t[2].length > 1 ? 'shrunk effect' : f2(t[2][0], 3) + ' × ' + f2(t[1][0], 3)}</td><td class="n">`;
    const named = ['log TVL', '7-day growth', 'years with no token'].map((t) => { const v = m.V.terms.includes(t), o = m.O.terms.includes(t); return `<b>${t}</b>: ${v ? 'value' : ''}${v && o ? ' and ' : ''}${o ? 'odds' : ''}${!v && !o ? 'out of both' : ''}${!v && o ? ' (out on value)' : ''}${v && !o ? ' (out on odds)' : ''}`; }).join(' · ');
    const peers = m.P.map((q, i) => [q, m.loo[i]]).sort((a, b) => Math.abs(a[0].f.l - r.f.l) - Math.abs(b[0].f.l - r.f.l)).slice(0, 4);
    const grid = M.DROPS.map((s) => `<tr><td>${pc(s)}</td>${M.POSITIONS.map((p) => { const g = M.farm(r, p, s); return `<td class="${g.verdict}">${$(g.net)}</td>`; }).join('')}</tr>`).join('');
    const kv = (k, v) => `<tr><td>${k}</td><td class="n">${v}</td></tr>`;
    return `<aside class="dossier" aria-label="Protocol dossier"><div class="dh"><div><p>Rank ${r.rank} of ${m.rows.length} · bootstrap 90% ${r.rankLo}–${r.rankHi} · ${SEG[r.segment]} · ${esc(r.category || '—')}</p><h2>${esc(r.name)}</h2>
      <p>${$(r.tvl)} TVL · ${r.change_7d === null ? 'no 7d change' : sx(r.change_7d) + '% in 7 days'} · ${r.age === null ? 'listing date unknown' : r.age + ' days with no token'} · ${esc(r.chains.join(', '))}</p>${r.flags.length ? `<p class="sig">Caution: ${esc(r.flags.join('; '))}</p>` : ''}</div><button class="x" data-close aria-label="Close dossier">✕</button></div>
      <div class="dgrid"><div><section><h3>How the implied value is built</h3><table><tbody>
        <tr><td>a $50M peer</td><td class="n">exp(${f2(m.vb[0], 3)})</td><td class="n">${$(Math.exp(m.vb[0]))}</td></tr>${x.tv.map((t) => line(t) + '×' + f2(Math.exp(t[3]), 3) + '</td></tr>').join('')}
        <tr class="tot"><td>launch value</td><td></td><td class="n">${$(x.value)}</td></tr>
        <tr><td>odds base</td><td class="n">logit</td><td class="n">${f(m.ob[0])}</td></tr>${x.to.map((t) => line(t) + f(t[3]) + '</td></tr>').join('')}
        <tr class="tot"><td>launch odds</td><td class="n">σ(${f2(Math.log(x.odds / (1 - x.odds)), 3)})</td><td class="n">${pc(x.odds, 1)}</td></tr>
        <tr class="tot"><td>implied = value × odds</td><td></td><td class="n big">${$(x.implied)}</td></tr></tbody></table>
        <p class="note">P25–P75 ${$(r.band[1])}–${$(r.band[2])} · P10–P90 ${$(r.band[0])}–${$(r.band[3])} (held-out residuals). Named inputs enter: ${named}.</p></section>
      <section><h3>Launch odds by years with no token</h3>${oddsCurve(r)}</section>
      <section><h3>Nearest priced peers</h3><table><thead><tr><th>peer</th><th class="n">TVL</th><th class="n">cap</th><th class="n">held-out miss</th></tr></thead><tbody>${peers.map((q) => `<tr><td>${esc(q[0].e.p.name)}</td><td class="n">${$(q[0].e.p.tvl_usd)}</td><td class="n">${$(q[0].e.p.mcap_usd)}</td><td class="n">×${f2(Math.exp(Math.abs(q[1])))}</td></tr>`).join('')}</tbody></table></section></div>
      <div><section><h3>Farm economics · ${$(e.P)} for ${e.W} weeks</h3><table><tbody>${kv(`capture: ${pc(e.s)} drop × ${f2((100 * e.P) / (r.tvl + e.P), 4)}% of TVL`, $(e.capture))}${kv(`gas on ${esc(r.route)}, ${e.tx} tx`, '−' + $(e.gas))}${kv('entry + exit friction', '−' + $(e.friction))}
        ${kv(`carry vs ${pc(m.A.tbill, 1)} T-bill`, (e.carry > 0 ? '−' : '+') + $(Math.abs(e.carry)))}<tr class="tot"><td>net · ${f2(e.hours, 1)} h · per hour</td><td class="n">${$(e.net)} · ${$(e.perHour)}/h</td></tr>
        ${kv('verdict at $' + m.A.hurdle + '/h hurdle', `<span class="v ${e.verdict}">${e.verdict}</span>`)}${kv(`break-even position at ${pc(e.s)}`, isFinite(e.breakEven) ? $(e.breakEven) : 'none')}</tbody></table></section>
      <section><h3>Net by drop share × position</h3><table class="sens"><thead><tr><th>drop</th>${M.POSITIONS.map((p) => `<th class="n">${$(p)}</th>`).join('')}</tr></thead><tbody>${grid}</tbody></table></section>
      <section><h3>Farm plan · ${r.steps.length} steps</h3><ol class="plan">${M.plan(r, e).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section></div></div></aside>`;
  }

  // ---- evidence ----
  function evidence() {
    const e = m.ev, W = 420, H = 300, pts = m.P.map((q, i) => [q.y - m.loo[i], q.y]), all = pts.flat(), lo = Math.min(...all) - 0.3, hi = Math.max(...all) + 0.3;
    const sc = (v, a, b) => a + ((v - lo) / (hi - lo)) * (b - a), X = (v) => sc(v, 36, W - 8), Y = (v) => sc(v, H - 24, 8), b = e.band;
    const ln = (o) => `<path d="M${X(lo)} ${Y(lo + o)}L${X(hi)} ${Y(hi + o)}" stroke="${o ? '#f08a6a' : '#151515'}" stroke-dasharray="${o ? '4 3' : ''}"/>`;
    const ticksAt = [17, 19, 21, 23].filter((v) => v > lo && v < hi);
    const coef = (terms, bb, off) => { let i = 1; const out = [['intercept', bb[0], m.sd[off]]]; for (const t of terms) { const w = M.TERMS[t]({ fam: '' }).length; out.push([t, bb[i], m.sd[off + i]]); i += w; } return out.map((c) => `<tr><td>${esc(c[0])}</td><td class="n">${f2(c[1], 3)}</td><td class="n">±${f2(c[2], 3)}</td></tr>`).join(''); };
    const reasons = {}; m.L.filter((x) => x.bucket === 'aside').forEach((x) => { (reasons[x.code] = reasons[x.code] || []).push(x); });
    return `<div class="ev"><section><h3>Launch value: held-out fit on ${e.n} traded peers</h3>
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="leave-one-out predicted against actual market cap">${ln(0)}${ln(b[0])}${ln(b[3])}${pts.map((p) => `<circle cx="${f2(X(p[0]), 1)}" cy="${f2(Y(p[1]), 1)}" r="3" fill="#e3471b" fill-opacity=".7"/>`).join('')}
      ${ticksAt.map((v) => `<text x="${X(v) - 12}" y="${H - 6}">${$(Math.exp(v))}</text><text x="0" y="${Y(v) + 3}">${$(Math.exp(v))}</text>`).join('')}</svg>
      <p class="note">Each dot: a peer's leave-one-out predicted cap (x) against its real cap (y); dashed lines are the P10 and P90 bands. LOO median miss ×${f2(e.looMiss)}; walk-forward ×${f2(e.wfMiss)} against ×${f2(e.wfFlat)} for a flat multiple (n=${e.nwf}). Bands held ${pc(e.hit50)} (P25–P75) and ${pc(e.hit80)} (P10–P90) of the next caps in walk-forward order, n=${e.tested}: narrower than they claim.</p>
      <h3>Coefficients ± bootstrap SD (${m.A.B} refits)</h3><table><tbody>${coef(m.V.terms, m.vb, 0)}</tbody></table></section>
      <section><h3>Launch odds: calibration by decile (10-fold)</h3><table><thead><tr><th>decile</th><th class="n">predicted</th><th class="n">observed</th><th class="n">n</th></tr></thead><tbody>${e.calib.map((c, i) => `<tr><td>${i + 1}</td><td class="n">${pc(c[0])}</td><td class="n">${pc(c[1])}</td><td class="n">${c[2]}</td></tr>`).join('')}</tbody></table>
      <p class="note">Brier ${f2(e.brierCV, 3)} vs ${f2(e.brierBase, 3)} for the base rate (10-fold, AUC ${f2(e.aucCV)}); walk-forward by listing date ${f2(e.brierWF, 3)} vs ${f2(e.brierWFBase, 3)}, AUC ${f2(e.aucWF)} on ${e.nwfq} later listings: the clock ranks less well on the newest protocols.</p>
      <h3>Coefficients ± bootstrap SD</h3><table><tbody>${coef(m.O.terms, m.ob, m.vb.length)}</tbody></table></section>
      <section><h3>Set aside, by rule</h3><table><thead><tr><th>rule</th><th class="n">n</th><th>largest</th></tr></thead><tbody>${Object.keys(reasons).map((k) => `<tr><td>${esc(LEDGER.find((l) => l[0] === k)[1].replace('set aside · ', ''))}</td><td class="n">${reasons[k].length}</td><td>${reasons[k].sort((a, b) => b.p.tvl_usd - a.p.tvl_usd).slice(0, 3).map((x) => esc(x.p.name)).join(', ')}</td></tr>`).join('')}</tbody></table>
      <p class="note">Rules read only category, name pattern and shared brand. Tokens that trade with a usable cap are the value peers; tokens with no usable cap still count as "records a token" for the odds fit.</p>
      <h3>Assumptions</h3><p class="note">Drop share ${pc(m.A.drop)} of the implied value, pro-rata to TVL; T-bill ${pc(m.A.tbill, 1)}; own yield, friction and hours by category (model.js KINDS); gas by chain (GAS); hurdle $${m.A.hurdle}/h. The model does not predict whether or when a token launches; DefiLlama's record is not proof that none exists.</p></section></div>`;
  }

  function download(kind) {
    const rows = rowsShown().map((r) => { const e = econOf(r); return { rank: r.rank, slug: r.slug, name: r.name, implied_usd: r.implied, launch_value_usd: Math.round(r.value), launch_odds: +r.odds.toFixed(4), tvl_usd: r.tvl, verdict: e.verdict, net_usd: +e.net.toFixed(2), net_per_hour_usd: +e.perHour.toFixed(2) }; });
    const text = kind === 'json' ? JSON.stringify(rows, null, 1) : [Object.keys(rows[0] || {}).join(',')].concat(rows.map((o) => Object.values(o).map((v) => (/[",]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v)).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/csv' })); a.download = 'pre-token-radar.' + kind; a.click();
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-p],[data-s],[data-tab],[data-pos],[data-x],[data-close],[data-reset]'); if (!t || !m) return;
    const d = t.dataset;
    if (d.tab) set({ tab: d.tab, p: '' }); else if (d.s) set({ s: d.s, d: st.s === d.s ? String(-st.d) : ['rank', 'name'].includes(d.s) ? '1' : '-1' });
    else if (d.pos) set({ pos: d.pos }); else if (d.x) download(d.x); else if ('close' in d) set({ p: '' });
    else if ('reset' in d) set({ q: '', cat: '', v: '', seg: '', ch: '' }); else if (d.p) set({ p: d.p, tab: 'board' });
  });
  document.addEventListener('change', (ev) => { if (ev.target.dataset.k) set({ [ev.target.dataset.k]: ev.target.value }); });
  document.addEventListener('input', (ev) => { if (ev.target.id !== 'q') return; const at = ev.target.selectionStart; set({ q: ev.target.value }); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(at, at); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && st.p) set({ p: '' });
    else if (ev.key === 'Enter' && ev.target.dataset && (ev.target.dataset.p || ev.target.dataset.s)) ev.target.click();
  });
})();
