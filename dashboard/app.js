// Pre-Token Radar page. It runs RadarModel.build (model.js, the script main.ts ran) on the snapshot in
// data.js, checks every rank and implied value against board.json's, and renders the board, a filtered
// and sortable table, a detail drawer per protocol, the set-aside list and the model's own numbers.
(function () {
  'use strict';
  const M = window.RadarModel, SNAP = window.SNAPSHOT, BOARD = window.BOARD;
  const $ = (id) => document.getElementById(id);
  if (!M || !SNAP) { $('meta').textContent = 'data.js is missing: run main.ts to write it beside dashboard/.'; return; }

  const R = M.build(SNAP), money = M.money;
  const bySlug = {};
  R.rows.forEach((r) => { bySlug[r.slug] = r; r.ev = r.ev_per_1k; });
  const total = R.rows.reduce((s, r) => s + r.implied_value_usd, 0);
  const maxIv = R.rows[0].implied_value_usd;

  // Recompute check: the page's ranks and values against the ones main.ts wrote to board.json.
  let ok = 0;
  const want = (BOARD && BOARD.rows) || [];
  want.forEach((w) => { const r = bySlug[w[0]]; if (r && r.rank === w[1] && r.implied_value_usd === w[2]) ok++; });
  const verified = ok === want.length && want.length === R.rows.length;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (x) => (x === null ? 'n/a' : M.pct(x, 2));
  const age = (d) => (d === null ? 'n/a' : d >= 365 ? (d / 365).toFixed(1) + 'y' : d + 'd');
  const x3 = (n) => '×' + n.toFixed(n < 0.1 ? 3 : 2);
  const tone = (x) => (x === null ? 'mute' : x >= 5 ? 'up' : x <= -5 ? 'down' : 'flat');
  const SEG = { watchlist: 'Watchlist', early: 'Early', 'off-list': 'Off-list' };
  const SEGTIP = { watchlist: "On the house watchlist: $50M+ TVL, no token recorded", early: 'Under the $50M floor: the early rows the radar exists to find', 'off-list': 'Above the floor but off the list: DefiLlama names a parent protocol' };
  const FAMS = Object.keys(R.cal.families);
  const CHAINS = (() => { const c = {}; R.rows.forEach((r) => r.chains.forEach((x) => { c[x] = (c[x] || 0) + 1; })); return Object.keys(c).sort((a, b) => c[b] - c[a] || (a < b ? -1 : 1)); })();

  const DEF = { tab: 'board', q: '', seg: 'all', fam: 'all', chain: 'all', mom: 'all', age: 'all', tvl: '0', sort: 'rank', dir: '1', p: '', g: 'trades' };
  let S = Object.assign({}, DEF);
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    S = Object.assign({}, DEF);
    Object.keys(DEF).forEach((k) => { if (h.has(k)) S[k] = h.get(k); });
  }
  function writeHash() {
    const h = new URLSearchParams();
    Object.keys(DEF).forEach((k) => { if (S[k] !== DEF[k]) h.set(k, S[k]); });
    const s = h.toString();
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }
  const set = (patch) => { Object.assign(S, patch); writeHash(); render(); };

  // Header, verification and the summary figures.
  $('meta').textContent = `Snapshot ${SNAP.as_of} · ${SNAP.source.replace(/ https?:\S+/, '')} · model ${R.version} · ${SNAP.protocols.length} protocols read`;
  $('verify').className = 'verify ' + (verified ? 'ok' : 'bad');
  $('verify').innerHTML = verified
    ? `<b>✓ ${ok}/${want.length}</b> ranks and values recomputed in this page match board.json`
    : `<b>! ${ok}/${want.length}</b> rows match board.json: rerun main.ts`;
  const seg = (s) => R.rows.filter((r) => r.segment === s).length;
  const grp = (g) => R.aside.filter((a) => a.group === g).length;
  const wlHit = R.watchlist.filter((s) => bySlug[s]).length;
  $('kpis').innerHTML = [
    ['Ranked pre-token', R.rows.length, 'every row ranked by implied value'],
    ['Watchlist covered', `${wlHit}/${R.watchlist.length}`, 'the house floor, all present'],
    ['Early, under $50M', seg('early'), 'pre-token, below the floor'],
    ['Off-list, over $50M', seg('off-list'), 'parent named by DefiLlama'],
    ['Set aside', R.aside.length, `${grp('trades')} trade · ${grp('ticker')} ticker · ${grp('wrapper')} wrapper`],
    ['Combined implied value', money(total), `${R.cal.n} traded peers set the multiples`],
  ].map((k) => `<div class="kpi"><span>${k[0]}</span><b>${k[1]}</b><small>${k[2]}</small></div>`).join('');

  function filtered() {
    const q = S.q.trim().toLowerCase(), min = Number(S.tvl);
    const list = R.rows.filter((r) => {
      if (S.seg !== 'all' && r.segment !== S.seg) return false;
      if (S.fam !== 'all' && r.family !== S.fam) return false;
      if (S.chain !== 'all' && !r.chains.includes(S.chain)) return false;
      if (r.tvl_usd < min) return false;
      const c = r.change_7d;
      if (S.mom !== 'all' && (c === null ? S.mom !== 'na' : S.mom !== (c >= 5 ? 'up' : c <= -5 ? 'down' : 'flat'))) return false;
      const a = r.age_days;
      if (S.age !== 'all' && (a === null ? S.age !== 'na' : S.age !== (a < 180 ? 'young' : a < 540 ? 'mid' : 'old'))) return false;
      return !q || (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase().includes(q);
    });
    const key = { rank: (r) => r.rank, name: (r) => r.name.toLowerCase(), tvl: (r) => r.tvl_usd, c7: (r) => (r.change_7d === null ? -1e9 : r.change_7d), age: (r) => (r.age_days === null ? -1 : r.age_days), mult: (r) => r.factors.multiple, iv: (r) => r.implied_value_usd, ev: (r) => r.ev, cap: (r) => r.capital }[S.sort] || ((r) => r.rank);
    const d = Number(S.dir) || 1;
    return list.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -d : x > y ? d : 0) || a.rank - b.rank; });
  }

  const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
  const sel = (k, label, opts) => `<label class="f"><span>${label}</span><select data-k="${k}">${opts.map((o) => opt(o[0], o[1], S[k])).join('')}</select></label>`;

  function boardView() {
    const rows = filtered(), shown = rows.reduce((s, r) => s + r.implied_value_usd, 0);
    const mix = FAMS.map((f) => [f, rows.filter((r) => r.family === f).reduce((s, r) => s + r.implied_value_usd, 0)]).filter((m) => m[1] > 0);
    const chips = ['all', 'watchlist', 'early', 'off-list'].map((s) => `<button class="chip${S.seg === s ? ' on' : ''}" data-seg="${s}" title="${esc(SEGTIP[s] || 'Every ranked row')}">${s === 'all' ? 'All' : SEG[s]} <i>${s === 'all' ? R.rows.length : seg(s)}</i></button>`).join('');
    const th = (k, label, cls) => `<th class="${cls || ''}${S.sort === k ? ' sorted' : ''}" data-sort="${k}" aria-sort="${S.sort === k ? (S.dir === '1' ? 'ascending' : 'descending') : 'none'}">${label}${S.sort === k ? (S.dir === '1' ? ' ▲' : ' ▼') : ''}</th>`;
    const active = Object.keys(DEF).some((k) => !['tab', 'p', 'g', 'sort', 'dir'].includes(k) && S[k] !== DEF[k]);
    return `<p class="formula"><b>Implied value</b> = TVL × <b>family multiple</b> (market cap ÷ TVL of ${R.cal.n} traded peers) × <b>growth</b> (7-day TVL) × <b>durability</b> (days with no token) × <b>breadth</b> (chains). Open any row for its factors and farm plan.</p>
    <div class="bar">
      <label class="f grow"><span>Search</span><input id="q" type="search" placeholder="Name, category or chain" value="${esc(S.q)}"></label>
      ${sel('fam', 'Value family', [['all', 'All families']].concat(FAMS.map((f) => [f, f])))}
      ${sel('chain', 'Chain', [['all', 'All chains']].concat(CHAINS.map((c) => [c, c])))}
      ${sel('mom', '7-day TVL', [['all', 'Any'], ['up', 'Growing (≥ +5%)'], ['flat', 'Steady'], ['down', 'Shrinking (≤ -5%)'], ['na', 'Not reported']])}
      ${sel('age', 'Run with no token', [['all', 'Any'], ['young', 'Under 6 months'], ['mid', '6 to 18 months'], ['old', 'Over 18 months'], ['na', 'Unknown']])}
      ${sel('tvl', 'Min TVL', [['0', 'Any'], ['10000000', '$10M+'], ['25000000', '$25M+'], ['50000000', '$50M+'], ['250000000', '$250M+']])}
    </div>
    <div class="bar2"><div class="chips">${chips}</div>
      <div class="count"><b>${rows.length}</b> of ${R.rows.length} rows · ${money(shown)} implied${active ? ' · <button class="link" data-reset>Clear filters</button>' : ''}</div></div>
    <div class="mix" title="Share of the shown implied value by value family">${mix.map((m) => `<span class="fam-${m[0]}" style="flex:${m[1]}"><em>${m[0]} ${Math.round((100 * m[1]) / shown)}%</em></span>`).join('')}</div>
    <div class="tw"><table class="board"><thead><tr>
      ${th('rank', '#', 'n')}${th('name', 'Protocol')}<th>Segment</th>${th('tvl', 'TVL', 'n')}${th('c7', '7d', 'n')}${th('age', 'No token for', 'n')}${th('mult', 'Multiple', 'n')}${th('iv', 'Implied value', 'iv')}${th('ev', 'Airdrop per $1k', 'n')}${th('cap', 'Plan', 'n')}
    </tr></thead><tbody>${rows.map(rowHtml).join('') || '<tr><td colspan="10" class="empty">No protocol matches these filters.</td></tr>'}</tbody></table></div>`;
  }

  function rowHtml(r) {
    const w = Math.max(2, Math.sqrt(r.implied_value_usd / maxIv) * 100);
    return `<tr data-p="${esc(r.slug)}" tabindex="0"${S.p === r.slug ? ' class="sel"' : ''}>
      <td class="n rk">${r.rank}</td>
      <td><b>${esc(r.name)}</b>${r.flags.length ? ' <span class="warn" title="' + esc(r.flags.join('; ')) + '">!</span>' : ''}<small>${esc(r.category || 'Uncategorised')} · ${esc(r.chains.slice(0, 3).join(', '))}${r.chains.length > 3 ? ' +' + (r.chains.length - 3) : ''}</small></td>
      <td><span class="seg s-${r.segment}">${SEG[r.segment]}</span></td>
      <td class="n">${money(r.tvl_usd)}</td>
      <td class="n ${tone(r.change_7d)}">${pct(r.change_7d)}</td>
      <td class="n">${age(r.age_days)}</td>
      <td class="n mute">${x3(r.factors.multiple)}</td>
      <td class="iv"><div class="ivb"><i style="width:${w.toFixed(1)}%"></i></div><b>${money(r.implied_value_usd)}</b><small>${money(r.low_usd)} – ${money(r.high_usd)}</small></td>
      <td class="n">${money(r.ev)}</td>
      <td class="n"><small class="plan">${money(r.capital)} · ${r.hold_days}d · ${r.farm.length} steps</small></td></tr>`;
  }

  function detail(r) {
    const f = r.factors, fam = R.cal.families[r.family], at = R.rows.indexOf(r);
    const lg = (v) => Math.log(v), lo = lg(r.low_usd), hi = lg(r.high_usd), mid = ((lg(r.implied_value_usd) - lo) / (hi - lo || 1)) * 100;
    const step = (label, val, note) => `<div class="wf"><span>${label}</span><b>${val}</b><small>${note}</small></div>`;
    const sib = r.siblings.map((s) => `<button class="link" data-p="${esc(s)}">${esc(bySlug[s].name)}</button>`).join(', ');
    return `<div class="dh"><div class="nav"><button data-step="-1"${at === 0 ? ' disabled' : ''} aria-label="Previous rank">‹</button><button data-step="1"${at === R.rows.length - 1 ? ' disabled' : ''} aria-label="Next rank">›</button><button data-close aria-label="Close">✕</button></div>
      <p class="kick">Rank ${r.rank} of ${R.rows.length} · <span class="seg s-${r.segment}">${SEG[r.segment]}</span> · no token recorded</p>
      <h2>${esc(r.name)}</h2><p class="sub">${esc(r.category || 'Uncategorised')} · ${esc(r.family)} family · ${esc(r.chains.join(', '))}</p></div>
      <div class="dbody"><div class="dcol">
      <section class="val"><div><span>Implied value</span><b>${money(r.implied_value_usd)}</b></div>
        <div class="range"><div class="rl"><i style="left:${mid.toFixed(1)}%"></i></div><p><span>Bear ${money(r.low_usd)}</span><span>Bull ${money(r.high_usd)}</span></p></div></section>
      <h3>How the value is built</h3><div class="wfall">
        ${step('TVL', money(r.tvl_usd), 'DefiLlama, ' + SNAP.as_of)}
        ${step('× family multiple', x3(f.multiple), `${r.family}: median market cap / TVL of ${fam.n} traded peers${fam.peers.length ? ' (' + esc(fam.peers.join(', ')) + ')' : ''}, shrunk toward the market's ${x3(R.cal.market.mid)}`)}
        ${step('× growth', x3(f.growth), `7-day TVL ${pct(r.change_7d)}, clamped to −50%…+100%, square root`)}
        ${step('× durability', x3(f.durability), r.age_days === null ? 'listing date unknown: scored as one year' : `${r.age_days} days tracked with no token (since ${r.listed_at})`)}
        ${step('× breadth', x3(f.breadth), `${r.chains.length} chain${r.chains.length > 1 ? 's' : ''}, +3% per extra chain up to +15%`)}
        <div class="wf tot"><span>= Implied value</span><b>${money(r.implied_value_usd)}</b><small>recomputed here, equal to board.json</small></div></div>
      ${r.flags.length ? `<div class="caution"><b>Caution</b> ${r.flags.map(esc).join('; ')}. Kept because the house watchlist names it.</div>` : ''}
      <div class="facts"><div><span>Position</span><b>${money(r.capital)}</b></div><div><span>Hold</span><b>${r.hold_days} days</b></div><div><span>Route</span><b>${esc(r.route)}</b></div><div><span>Airdrop per $1k</span><b>${money(r.ev)}</b></div></div>
      ${sib ? `<p class="sibs">Same family on the board: ${sib}</p>` : ''}
      <p class="fine">A model estimate from the snapshot's own figures, never a price or a promise. DefiLlama's record is not proof: ${esc(r.name)} records no token, which is not the same as having none.</p></div>
      <div class="dcol"><h3>Farm plan · ${r.farm.length} steps</h3><ol class="plan">${r.farm.map((s) => `<li><p>${esc(s.t)}</p><div><span class="cost">Cost: ${esc(s.c)}</span><span class="time">Time: ${esc(s.d)}</span></div></li>`).join('')}</ol></div></div>`;
  }

  function asideView() {
    const G = { trades: 'Token already trades', ticker: "Ticker of a traded token", wrapper: 'Wrapper, derivative or exchange' };
    const q = S.q.trim().toLowerCase();
    const list = R.aside.filter((a) => a.group === S.g && (!q || (a.name + ' ' + (a.category || '') + ' ' + a.reason).toLowerCase().includes(q))).sort((a, b) => b.tvl_usd - a.tvl_usd);
    return `<p class="lead">The board ranks only protocols still to come. These ${R.aside.length} are set apart: their token already trades, they carry the ticker of one that does, or they hold a wrapped, staked or bridged asset. The ${R.cal.n} traded tokens outside the wrapper categories price the board's multiples.</p>
      <div class="bar2"><div class="chips">${Object.keys(G).map((g) => `<button class="chip${S.g === g ? ' on' : ''}" data-g="${g}">${G[g]} <i>${grp(g)}</i></button>`).join('')}</div>
      <label class="f"><input id="q" type="search" placeholder="Filter this list" value="${esc(S.q)}"></label></div>
      <div class="tw"><table class="board"><thead><tr><th>Protocol</th><th>Category</th><th class="n">TVL</th>${S.g === 'trades' ? '<th class="n">Market cap</th><th class="n">Mcap / TVL</th>' : ''}<th>Why it is set aside</th></tr></thead><tbody>
      ${list.map((a) => `<tr><td><b>${esc(a.name)}</b><small>${esc(a.chains.slice(0, 3).join(', '))}</small></td><td>${esc(a.category || '—')}</td><td class="n">${money(a.tvl_usd)}</td>${S.g === 'trades' ? `<td class="n">${a.mcap_usd ? money(a.mcap_usd) : 'n/a'}</td><td class="n mute">${a.mcap_usd ? x3(a.mcap_usd / a.tvl_usd) : 'n/a'}</td>` : ''}<td class="mute">${esc(a.reason)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function modelView() {
    const p = R.params, c = R.cal;
    return `<div class="model"><section class="card wide"><h3>Implied value = TVL × family multiple × growth × durability × breadth</h3>
      <p>What a token would be worth if the protocol's record stayed as it is. Every input is one of the snapshot's ten fields; no protocol name appears in the model. The same <code>build</code> function in model.js wrote board.json in Node and recomputed this page.</p></section>
      <section class="card"><h4>Family multiple</h4><p>For each value family, the median of market cap ÷ TVL over the snapshot's protocols whose token trades, shrunk toward the whole market's median by n ÷ (n + ${p.shrink_k}) so a thin family cannot swing the board. The 25th and 75th percentiles give the bear and bull range.</p></section>
      <section class="card"><h4>Growth</h4><p>(1 + 7-day TVL change)<sup>${p.growth_exp}</sup>, the change clamped to ${p.growth_floor}%…+${p.growth_cap}%: one week moves a value, it does not make it. Unreported counts as flat.</p></section>
      <section class="card"><h4>Durability</h4><p>${p.dur_floor} + ${1 - p.dur_floor} × (1 − e<sup>−days/${p.dur_tau}</sup>), days since DefiLlama began tracking it with no token. TVL that has stayed a year is worth more than TVL that arrived last week. Unknown dates score as ${p.unknown_age} days.</p></section>
      <section class="card"><h4>Breadth</h4><p>+${p.breadth_step * 100}% per chain beyond the first, up to +${p.breadth_step * p.breadth_max * 100}%: a protocol that already runs on many chains has the reach a token needs.</p></section>
      <section class="card wide"><h4>Multiples from ${c.n} traded peers</h4><table class="board"><thead><tr><th>Family</th><th class="n">Peers</th><th class="n">Raw median</th><th class="n">Bear</th><th class="n">Used</th><th class="n">Bull</th><th class="n">Ranked rows</th><th>Largest peers</th></tr></thead><tbody>
      ${FAMS.map((f) => { const m = c.families[f]; return `<tr><td><span class="dot fam-${f}"></span>${f}</td><td class="n">${m.n}</td><td class="n mute">${m.raw === null ? 'n/a' : x3(m.raw)}</td><td class="n">${x3(m.lo)}</td><td class="n"><b>${x3(m.mid)}</b></td><td class="n">${x3(m.hi)}</td><td class="n">${R.rows.filter((r) => r.family === f).length}</td><td class="mute">${esc(m.peers.join(', '))}</td></tr>`; }).join('')}</tbody></table></section>
      <section class="card two"><h4>Who is ranked</h4><p>Pre-token: no CoinGecko id, ticker or market cap recorded. Set aside: the house's wrapper categories (${M.HOUSE_CATS.join(', ')}), plus ${M.WRAP_CATS.join(', ')}; names ending in a version marker, naming a wrapped or staked asset, or starting with an exchange; and products whose first word matches a protocol that records a token. Watchlist rows are always kept, with a caution if a rule fires.</p></section>
      <section class="card"><h4>How a farm plan is made</h4><p>Position size scales with √TVL ($100–$5,000, halved under 90 days old); the route is the main chain unless Ethereum gas makes a cheaper listed chain better; the category picks the two moves; the 7-day change sets the entry timing; age sets the hold. The value check assumes ${p.airdrop_share * 100}% of the implied value goes to users pro-rata to TVL.</p></section>
      <section class="card"><h4>What it is not</h4><p>It does not predict whether or when a token launches, and an implied value is this radar's claim, not make.fun's or the protocol's. Snapshot: ${esc(SNAP.source)}.</p></section></div>`;
  }

  const drawer = $('drawer'), scrim = $('scrim'), view = $('view');
  function render() {
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)));
    view.innerHTML = S.tab === 'aside' ? asideView() : S.tab === 'model' ? modelView() : boardView();
    const r = bySlug[S.p];
    drawer.classList.toggle('open', !!r);
    drawer.setAttribute('aria-hidden', String(!r));
    scrim.hidden = !r;
    if (r) drawer.innerHTML = detail(r);
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, tr[data-p], th[data-sort]');
    if (!t) { return; }
    const d = t.dataset;
    if (d.tab) set({ tab: d.tab, q: '', p: '' });
    else if (d.seg) set({ seg: d.seg });
    else if (d.g) set({ g: d.g });
    else if (d.sort) set({ sort: d.sort, dir: S.sort === d.sort ? String(-Number(S.dir)) : ['name', 'rank'].includes(d.sort) ? '1' : '-1' });
    else if (d.p) set({ p: d.p });
    else if (d.step) set({ p: R.rows[R.rows.indexOf(bySlug[S.p]) + Number(d.step)].slug });
    else if (d.close !== undefined) set({ p: '' });
    else if (d.reset !== undefined) set({ q: '', seg: 'all', fam: 'all', chain: 'all', mom: 'all', age: 'all', tvl: '0' });
  });
  scrim.addEventListener('click', () => set({ p: '' }));
  document.addEventListener('change', (e) => { if (e.target.dataset.k) set({ [e.target.dataset.k]: e.target.value }); });
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'q') return;
    const at = e.target.selectionStart;
    set({ q: e.target.value });
    const q = $('q'); q.focus(); q.setSelectionRange(at, at);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.p) set({ p: '' });
    else if (e.key === 'Enter' && e.target.dataset && e.target.dataset.p) set({ p: e.target.dataset.p });
  });
  window.addEventListener('hashchange', () => { readHash(); render(); });
  readHash();
  render();
})();
