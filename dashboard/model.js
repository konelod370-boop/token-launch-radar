// Pre-Token Radar model radar-4, run by main.ts (Node) and by the page. Implied value = launch value
// (Huber fit of market cap on TVL over traded peers) x launch odds (logistic fit: records a token = 1),
// both fitted on the snapshot, every term tested held-out. No protocol name or slug appears here.
(function (root) {
  'use strict';
  const A = { position: 7500, weeks: 12, drop: 0.10, tbill: 0.04, hurdle: 50, B: 200, seed: 20261114, lambda: 3, huberK: 1.345 };
  const POSITIONS = [1000, 3000, 7500, 30000], DROPS = [0.05, 0.10, 0.20];
  const L0 = Math.log(5e7); // sizes are centred on a $50M protocol

  // ---- set-aside rules: category, name pattern, shared brand ----
  const HOUSE = ['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'];
  const WRAPS = ['Cross Chain Bridge', 'Anchor BTC', 'Decentralized BTC', 'Stablecoin Wrapper'];
  const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/, WRAPWORD = /\b(wrapped|staked|staking)\b/i, LST = /\bst[A-Z]{3,}\b/;
  const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/;
  const STOP = ['the', 'project', 'network', 'protocol', 'finance', 'capital', 'labs', 'dao', 'money', 'stable'];
  const FAMILY = {
    credit: ['Lending', 'CDP', 'CDP Manager', 'Uncollateralized Lending', 'Collateral Management'],
    trading: ['Dexs', 'Derivatives', 'Options', 'Prediction Market', 'Interest Rate Derivatives', 'OTC Marketplace', 'NFT Marketplace', 'Launchpad'],
    curation: ['Risk Curators', 'Onchain Capital Allocator', 'Liquidity Manager', 'Yield Aggregator', 'Indexes', 'Options Vault'],
    yield: ['Yield', 'Basis Trading', 'Leveraged Farming', 'Farm', 'Stablecoin Wrapper', 'Dual-Token Stablecoin', 'CeDeFi', 'Governance Incentives', 'Token Locker'],
    rwa: ['RWA'],
  };
  const FAMS = Object.keys(FAMILY).concat('infra');
  const famOf = (c) => FAMS.find((f) => FAMILY[f] && FAMILY[f].includes(c)) || 'infra';
  const lead = (n) => { const w = n.toLowerCase().split(/[\s-]+/)[0]; return w.length > 2 && !STOP.includes(w) ? w : null; };
  const hasToken = (p) => p.gecko_id !== null || p.symbol !== null || p.mcap_usd > 0;

  // ---- small numerics ----
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sig = (z) => 1 / (1 + Math.exp(-z));
  function quant(a, t) { const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * t, l = Math.floor(i); return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l); }
  const median = (a) => quant(a, 0.5);
  function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function solve(M, b) { // Gaussian elimination with partial pivoting
    const n = b.length, a = M.map((r, i) => r.concat(b[i]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
      [a[c], a[p]] = [a[p], a[c]];
      for (let r = c + 1; r < n; r++) { const f = a[r][c] / a[c][c]; for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = a[r][n]; for (let k = r + 1; k < n; k++) s -= a[r][k] * x[k]; x[r] = s / a[r][r]; }
    return x;
  }
  function normal(X, w, z, pen) { // solve (X'WX + diag(pen)) b = X'Wz
    const p = pen.length, M = pen.map((v, i) => { const r = new Array(p).fill(0); r[i] = v; return r; }), v = new Array(p).fill(0);
    X.forEach((x, i) => { for (let j = 0; j < p; j++) { const a = w[i] * x[j]; v[j] += a * z[i]; for (let k = 0; k <= j; k++) M[j][k] += a * x[k]; } });
    for (let j = 0; j < p; j++) for (let k = 0; k < j; k++) M[k][j] = M[j][k];
    return solve(M, v);
  }
  const dot = (b, x) => x.reduce((s, v, i) => s + v * b[i], 0);

  // Huber M-estimate by reweighted least squares: big misses get weight k*s/|r|.
  function huber(X, y, pen, b0) {
    let w = y.map(() => 1), b = b0 || normal(X, w, y, pen);
    for (let it = 0; it < 40; it++) {
      const r = X.map((x, i) => y[i] - dot(b, x)), s = median(r.map(Math.abs)) / 0.6745 || 1e-9, c = A.huberK * s;
      w = r.map((v) => (Math.abs(v) <= c ? 1 : c / Math.abs(v)));
      const nb = normal(X, w, y, pen), d = Math.max(...nb.map((v, i) => Math.abs(v - b[i]))); b = nb;
      if (d < 1e-10) break;
    }
    return b;
  }
  // Ridge-penalised logistic regression by Newton steps.
  function logit(X, y, pen) {
    let b = pen.map(() => 0);
    for (let it = 0; it < 50; it++) {
      const p = X.map((x) => sig(dot(b, x))), w = p.map((v) => Math.max(v * (1 - v), 1e-9));
      const z = X.map((x, i) => dot(b, x) + (y[i] - p[i]) / w[i]);
      const nb = normal(X, w, z, pen), d = Math.max(...nb.map((v, i) => Math.abs(v - b[i]))); b = nb;
      if (d < 1e-10) break;
    }
    return b;
  }

  // ---- features and terms ----
  function features(p, asOf, ymed, brand) {
    const d = p.listed_at ? (Date.parse(asOf) - Date.parse(p.listed_at)) / 864e5 : null, fam = famOf(p.category);
    return { l: Math.log(p.tvl_usd) - L0, g: clamp(p.change_7d === null ? 0 : p.change_7d, -50, 100) / 100, y: d === null ? ymed : Math.max(0, d) / 365,
      c: Math.log(Math.max(1, p.chains.length)), fam, w: +(fam === 'yield' || fam === 'curation'), b: +!!(brand && brand(p)),
      sl: (p.slug.length - 12) / 10, sh: fnv(p.slug) / 4294967296, known: d !== null };
  }
  const TERMS = {
    'log TVL': (f) => [f.l], 'category': (f) => FAMS.map((x) => +(f.fam === x)), '7-day growth': (f) => [f.g],
    'years with no token': (f) => [f.y], 'log clock': (f) => [Math.log1p(f.y)], 'chain count': (f) => [f.c], 'curvature': (f) => [f.l * f.l],
    'yield/wrapper flag': (f) => [f.w], 'log TVL × clock': (f) => [f.l * Math.log1p(f.y)], 'brand records a token': (f) => [f.b],
    'placebo: slug length': (f) => [f.sl], 'placebo: slug hash': (f) => [f.sh],
  };
  const row = (f, terms) => terms.reduce((x, t) => x.concat(TERMS[t](f)), [1]);
  const pens = (terms, lam) => terms.reduce((x, t) => x.concat(TERMS[t]({ fam: '' }).map(() => (t === 'category' ? lam || A.lambda : 1e-6))), [0]);

  // ---- launch value: held-out tests ----
  const mmiss = (r) => Math.exp(median(r.map(Math.abs)));
  function valueLOO(P, terms) {
    const X = P.map((q) => row(q.f, terms)), y = P.map((q) => q.y), pen = pens(terms), b = huber(X, y, pen);
    return X.map((x, i) => { const k = X.filter((_, j) => j !== i), bi = huber(k, y.filter((_, j) => j !== i), pen, b); return y[i] - dot(bi, x); });
  }
  function walkOrder(P) { // dated peers by listed_at; the first 40% only ever train
    const dated = P.map((q, i) => i).filter((i) => P[i].f.known).sort((a, b) => (P[a].date < P[b].date ? -1 : P[a].date > P[b].date ? 1 : a - b));
    return { always: P.map((q, i) => i).filter((i) => !P[i].f.known), dated, start: Math.ceil(dated.length * 0.4) };
  }
  function valueWF(P, terms) {
    const o = walkOrder(P), pen = pens(terms), out = [];
    for (let k = o.start; k < o.dated.length; k++) {
      const tr = o.always.concat(o.dated.slice(0, k)), i = o.dated[k];
      const b = huber(tr.map((j) => row(P[j].f, terms)), tr.map((j) => P[j].y), pen);
      const flat = median(tr.map((j) => P[j].y - P[j].f.l));
      out.push({ i, r: P[i].y - dot(b, row(P[i].f, terms)), flat: P[i].y - P[i].f.l - flat });
    }
    return out;
  }
  // ---- launch odds: held-out tests ----
  const brier = (p, y) => p.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / p.length;
  function auc(p, y) {
    const idx = p.map((v, i) => i).sort((a, b) => p[a] - p[b]); let r = 0, n1 = 0, k = 0;
    while (k < idx.length) { let j = k; while (j + 1 < idx.length && p[idx[j + 1]] === p[idx[k]]) j++; for (let m = k; m <= j; m++) if (y[idx[m]]) { r += (k + j) / 2 + 1; n1++; } k = j + 1; }
    const n0 = y.length - n1; return (r - (n1 * (n1 + 1)) / 2) / (n1 * n0);
  }
  // Category shrinkage strength, picked by 3-fold CV inside the training rows it is given, never the test rows.
  function pickLambda(T, terms) {
    let best = 1, bs = Infinity;
    for (const lam of [1, 4, 16]) {
      let s = 0;
      for (let k = 0; k < 3; k++) {
        const tr = T.filter((_, i) => i % 3 !== k), b = logit(tr.map((q) => row(q.f, terms)), tr.map((q) => q.y), pens(terms, lam));
        T.forEach((q, i) => { if (i % 3 === k) s += (sig(dot(b, row(q.f, terms))) - q.y) ** 2; });
      }
      if (s < bs) { bs = s; best = lam; }
    }
    return best;
  }
  function fitOdds(T, terms, lam) {
    lam = lam || (terms.includes('category') ? pickLambda(T, terms) : A.lambda);
    return { b: logit(T.map((q) => row(q.f, terms)), T.map((q) => q.y), pens(terms, lam)), lam };
  }
  function oddsCV(Q, terms, folds) {
    const pred = new Array(Q.length);
    for (let k = 0; k < 10; k++) {
      const { b } = fitOdds(Q.filter((_, i) => folds[i] !== k), terms);
      Q.forEach((q, i) => { if (folds[i] === k) pred[i] = sig(dot(b, row(q.f, terms))); });
    }
    return pred;
  }
  function oddsWF(Q, terms) {
    const o = walkOrder(Q), test = o.dated.slice(o.start), pred = [], ys = [], step = Math.ceil(test.length / 8);
    for (let k = 0; k < test.length; k += step) {
      const { b } = fitOdds(o.always.concat(o.dated.slice(0, o.start + k)).map((j) => Q[j]), terms);
      test.slice(k, k + step).forEach((i) => { pred.push(sig(dot(b, row(Q[i].f, terms)))); ys.push(Q[i].y); });
    }
    return { pred, ys };
  }
  // Forward selection in a fixed order. score(terms) gives per-point held-out losses for two tests;
  // a term stays only if, in BOTH tests, the paired gain beats one standard error of that gain.
  function gain(a, b) { const d = a.map((v, i) => b[i] - v), m = d.reduce((s, v) => s + v, 0) / d.length; const sd = Math.sqrt(d.reduce((s, v) => s + (v - m) ** 2, 0) / (d.length - 1)); return { m, se: sd / Math.sqrt(d.length) }; }
  function select(cands, base, score, show) {
    let cur = base.slice(), s = score(cur); const table = [{ term: base.length ? base.join(' + ') : 'base rate', a: show(s[0]), b: show(s[1]), kept: true, base: true }];
    for (const t of cands) {
      const s2 = score(cur.concat(t)), g = [gain(s[0], s2[0]), gain(s[1], s2[1])], kept = g.every((x) => x.m < -x.se);
      table.push({ term: t, a: show(s2[0]), b: show(s2[1]), z: g.map((x) => x.m / (x.se || 1e-12)), kept }); if (kept) { cur = cur.concat(t); s = s2; }
    }
    return { terms: cur, table };
  }

  // ---- the ledger: every protocol exactly once ----
  function ledger(s) {
    const wl = new Set(s.watchlist), tok = {};
    for (const p of s.protocols) if (hasToken(p)) { const l = lead(p.name); if (l && (!tok[l] || tok[l].tvl_usd < p.tvl_usd)) tok[l] = p; }
    return s.protocols.map((p) => {
      const why = [], code = [];
      const add = (c, t) => { code.push(c); why.push(t); };
      if (p.category === 'CEX') add('category', 'exchange reserves (CEX)');
      else if (HOUSE.includes(p.category) || WRAPS.includes(p.category)) add('category', p.category + ': wraps a traded asset');
      if (VERSIONED.test(p.name)) add('version', 'versioned release');
      if (WRAPWORD.test(p.name) || LST.test(p.name)) add('name', 'wrapped or staked asset');
      if (EXCHANGE.test(p.name)) add('exchange', "starts with an exchange's name");
      const t = !hasToken(p) && lead(p.name) && tok[lead(p.name)];
      const sib = t && t.slug !== p.slug ? 'brand of ' + t.name + ' (' + (t.symbol || t.gecko_id) + ')' : null;
      let bucket;
      if (wl.has(p.slug)) bucket = 'watchlist';
      else if (why.length) bucket = 'aside';
      else if (hasToken(p)) bucket = p.gecko_id !== null && p.mcap_usd > 0 ? 'comp' : 'nocap';
      else if (sib) bucket = 'aside';
      else bucket = p.tvl_usd >= s.floor_usd ? 'offlist' : 'early';
      return { p, bucket, code: bucket === 'aside' ? code[0] || 'brand' : bucket, reason: why[0] || sib || null, flags: wl.has(p.slug) ? why.concat(sib ? [sib] : []) : [] };
    });
  }
  const RANKED = ['watchlist', 'offlist', 'early'];

  // ---- farm economics: chain costs by chain, frictions and plans by category ----
  const GAS = { Ethereum: 1.5, Bitcoin: 2, Tron: 1, Cardano: 0.2, Binance: 0.08, Avalanche: 0.05, Polygon: 0.02, Solana: 0.01, Sui: 0.02, Aptos: 0.02, Algorand: 0.01, Stellar: 0.01, Ripple: 0.01, Near: 0.02 };
  const gasOf = (c) => (c in GAS ? GAS[c] : 0.05);
  // kind: [categories, friction (entry+exit share of position), assumed own yield a year, hours a week, KYC hours, core move, second move]
  const KINDS = {
    curator: [FAMILY.curation, 0.001, 0.045, 0.1, 0, 'Deposit {P} USDC into the deepest stablecoin vault {n} curates on {ch}, picked by deposits, not APY', 'Move {q} into a second {n} vault (ETH or BTC) so the wallet shows two strategies'],
    credit: [FAMILY.credit.filter((c) => !/CDP/.test(c)), 0.001, 0.04, 0.15, 0, 'Supply {P} USDC to {n} on {ch} as collateral', 'Borrow {q} of another stablecoin at 25% LTV (health factor near 3) and supply it back'],
    cdp: [['CDP', 'CDP Manager'], 0.003, 0.03, 0.15, 0, 'Lock {P} of collateral in {n} on {ch} and mint {h} of its stablecoin (250% ratio)', 'Put the {h} in its stability pool or savings module; top up below 200%'],
    dex: [['Dexs'], 0.006, 0.03, 0.25, 0, 'LP {P} into the deepest stable or major pair on {n} ({ch}) in a ±5% range', 'Swap {q} out and back through {n} weekly to show volume too'],
    perp: [['Derivatives', 'Options', 'Interest Rate Derivatives'], 0.004, 0, 0.5, 0, 'Deposit {P} USDC margin on {n} ({ch}) and quote limit orders at maker fees', 'Run {v} of delta-neutral notional a week (long here, short elsewhere)'],
    predict: [['Prediction Market', 'OTC Marketplace'], 0.01, 0, 0.5, 1, 'Fund {n} with {P} USDC on {ch} across 4-5 liquid markets resolving inside {W} weeks', 'Rest limit orders on two markets instead of crossing the spread; trade weekly'],
    yield: [FAMILY.yield, 0.002, 0.05, 0.1, 0, 'Mint or deposit {P} into the main yield product of {n} on {ch}; stake it if it can be staked', 'Read the redemption cooldown first; keep {q1} liquid for exits'],
    rwa: [['RWA', 'Crypto Card Issuer', 'Payments'], 0.003, 0.04, 0.1, 1, 'Pass the KYC of {n} and subscribe or load {P} on {ch}', 'Hold the asset in your own wallet and use it monthly so the account stays active'],
    stake: [['Staking Pool', 'Restaking', 'Collateral Markets', 'Chain', 'Insurance', 'Privacy'], 0.002, 0.03, 0.1, 0, 'Stake or deposit {P} through {n} on {ch}; keep the receipt token in the wallet', 'Pick an operator under 10% commission; note the unbonding period'],
  };
  const kindOf = (c) => Object.keys(KINDS).find((k) => KINDS[k][0].includes(c)) || 'yield';
  const money = (x) => { const a = Math.abs(x), s = x < 0 ? '-$' : '$'; return a >= 1e9 ? s + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? s + (a / 1e6).toFixed(1) + 'M' : a >= 1e4 ? s + Math.round(a / 1e3) + 'K' : a >= 100 ? s + Math.round(a).toLocaleString('en-US') : s + a.toFixed(2); };
  const cost = (x, what) => (x < 0 ? `${what} earns ${money(-x)}` : `${money(x)} ${what}`);
  const hrs = (h) => (h < 1 ? Math.round(h * 60) + ' min' : h.toFixed(1) + ' h');

  // One position's economics: capture = implied x drop share x pro-rata share of TVL, less costs.
  function farm(r, P, s, W) {
    P = P || A.position; s = s || A.drop; W = W || A.weeks;
    const k = KINDS[r.kind], g = gasOf(r.route), tx = 4 + W;
    const capture = (r.implied * s * P) / (r.tvl + P), gas = g * tx, friction = P * k[1], carry = (P * (A.tbill - k[2]) * W) / 52;
    const net = capture - gas - friction - carry, hours = 0.75 + k[4] + W * k[3], perHour = net / hours;
    const per = (r.implied * s) / r.tvl, rate = k[1] + ((A.tbill - k[2]) * W) / 52;
    return { P, s, W, capture, gas, tx, friction, carry, net, hours, perHour, verdict: net <= 0 ? 'SKIP' : perHour >= A.hurdle ? 'FARM' : 'MARGINAL',
      breakEven: per > rate ? gas / (per - rate) : Infinity, dropBE: ((gas + friction + carry) * (r.tvl + P)) / (r.implied * P) };
  }

  // The farm plan: 9 or 10 steps, each with an action, a dollar cost and a time; the last is the total.
  function plan(r, e) {
    const k = KINDS[r.kind], g = gasOf(r.route), P = e.P, n = r.name, main = r.chains[0], c7 = r.change_7d, pct = (x) => Math.round(x * 100) + '%';
    const fill = (t) => t.replace(/\{(\w+)\}/g, (_, v) => ({ P: money(P), q: money(P / 4), h: money(P * 0.4), q1: money(P * 0.1), v: money(P * 5), W: e.W, n, ch: r.route })[v]);
    const step = (t, c, d) => `${t}. Cost: ${c}. Time: ${d}.`, costs = e.gas + e.friction + e.carry, stop = Math.min(-15, Math.round((c7 || 0) - 15));
    const out = [
      step(`Fund a fresh wallet on ${r.route} with ${money(P)} USDC: the cheapest of its ${r.chains.length} chain${r.chains.length > 1 ? 's' : ''} by the gas table at ${money(g)} a transaction${main !== r.route ? ' against ' + money(gasOf(main)) + ' on ' + main : ''}; ${e.tx} transactions over the plan`, `${money(Math.max(5, g * e.tx))} gas float, bridge fee extra`, '15 min'),
      step(fill(k[5]), `${money(P)} in, ${money(e.friction / 2)} entry friction, ${money(2 * g)} gas`, k[4] ? k[4] + ' h KYC, then 15 min' : '15 min'),
      step(fill(k[6]), `${money(2 * g)} gas`, '10 min'),
      c7 === null ? step(`No 7-day change is reported: read two weeks of TVL for ${n} before entering`, '$0', '5 min')
        : c7 <= -10 ? step(`TVL fell ${(-c7).toFixed(1)}% in 7 days to ${money(r.tvl)}: put in ${money(P / 2)} now and ${money(P / 2)} in 7 days only if TVL holds above ${money(r.tvl * 0.9)}`, `${money(2 * g)} for the second deposit`, '7 days')
        : step(`TVL ${c7 >= 0 ? 'rose ' + c7.toFixed(1) : 'slipped ' + (-c7).toFixed(1)}% in 7 days to ${money(r.tvl)}: ${c7 >= 10 ? 'a fixed points pool is split more ways each week, so enter the full ' + money(P) + ' now' : 'enter the full ' + money(P) + ' at once'}`, '$0', 'today'),
      step(`Weekly for ${e.W} weeks: one claim, compound or re-quote on ${r.route}, ${e.W} transactions in all`, `${money(g * e.W)} gas in total`, `${hrs(k[3])} a week, ${hrs(k[3] * e.W)} in all`),
      step(`Carry: ${money(P)} for ${e.W} weeks at an assumed ${(k[2] * 100).toFixed(1)}% own yield (${r.kind} positions) against a ${(A.tbill * 100).toFixed(1)}% T-bill, plus entry and exit friction`, `${cost(e.carry, 'carry')}, ${money(e.friction)} friction`, `${e.W} weeks`),
      step(`Break-even: at ${money(P)} the drop must reach ${e.dropBE <= 0 ? '0% (yield covers costs)' : e.dropBE > 1 ? 'more than 100% of the token, so it cannot' : (e.dropBE * 100).toFixed(2) + '% of the token'}; at a ${pct(e.s)} drop the smallest position that pays is ${isFinite(e.breakEven) ? money(e.breakEven) : 'none'}`, '$0', '5 min'),
      step(`Exit trigger: withdraw if TVL falls below ${money(r.tvl * 0.7)} (30% under today's ${money(r.tvl)}) or the 7-day change drops below ${stop}% (today ${c7 === null ? 'n/a' : c7.toFixed(1) + '%'})`, `${money(2 * g + e.friction / 2)} to exit`, '15 min'),
      step(`Total: capture ${money(e.capture)} (implied ${money(r.implied)} x ${pct(e.s)} drop x ${((100 * P) / (r.tvl + P)).toPrecision(2)}% of TVL) ${costs < 0 ? 'plus ' + money(-costs) + ' of yield above costs' : 'less ' + money(costs) + ' costs'} = net ${money(e.net)} over ${hrs(e.hours)}, ${money(e.perHour)} an hour: ${e.verdict} at the $${A.hurdle}/h hurdle`, cost(costs, 'all-in'), hrs(e.hours)),
    ];
    if (r.flags.length) out.splice(8, 0, step(`Caution: ${r.flags.join('; ')}; rewards may come in an existing token, so treat the capture as an upper bound`, '$0', '5 min'));
    return out;
  }

  // ---- the whole radar: fits, tests, bands, odds, bootstrap ranks, economics ----
  function build(s) {
    const L = ledger(s), known = s.protocols.filter((p) => p.listed_at).map((p) => (Date.parse(s.as_of) - Date.parse(p.listed_at)) / 864e5 / 365);
    const toks = {};
    for (const p of s.protocols) if (hasToken(p) && lead(p.name)) (toks[lead(p.name)] = toks[lead(p.name)] || []).push(p.slug);
    const brand = (p) => (toks[lead(p.name)] || []).some((x) => x !== p.slug);
    const ymed = median(known), F = (e) => ({ e, f: features(e.p, s.as_of, ymed, brand), date: e.p.listed_at || '' });
    const P = L.filter((e) => e.bucket === 'comp').map((e) => Object.assign(F(e), { y: Math.log(e.p.mcap_usd) }));
    const Q = L.filter((e) => e.bucket !== 'aside' || e.code === 'brand').map((e) => Object.assign(F(e), { y: e.bucket === 'comp' || e.bucket === 'nocap' ? 1 : 0 }));
    const R = rng(A.seed), folds = new Array(Q.length);
    Q.map((q, i) => [R(), i]).sort((a, b) => a[0] - b[0]).forEach((o, k) => { folds[o[1]] = k % 10; });
    const absr = (r) => r.map(Math.abs), mean = (a) => a.reduce((x, v) => x + v, 0) / a.length, ys = Q.map((q) => q.y), sq = (p, y) => p.map((v, i) => (v - y[i]) ** 2);
    const V = select(['category', '7-day growth', 'years with no token', 'chain count', 'curvature', 'placebo: slug length', 'placebo: slug hash'], ['log TVL'],
      (t) => [absr(valueLOO(P, t)), absr(valueWF(P, t).map((w) => w.r))], (a) => Math.exp(median(a)));
    const O = select(['log clock', 'years with no token', 'log TVL', '7-day growth', 'category', 'yield/wrapper flag', 'chain count', 'log TVL × clock', 'brand records a token', 'placebo: slug length', 'placebo: slug hash'], [],
      (t) => [sq(oddsCV(Q, t, folds), ys), (({ pred, ys: y }) => sq(pred, y))(oddsWF(Q, t))], mean);
    const vb = huber(P.map((q) => row(q.f, V.terms)), P.map((q) => q.y), pens(V.terms)), loo = valueLOO(P, V.terms), wf = valueWF(P, V.terms);
    // Conformal bands: half-widths are the 50% and 80% quantiles of held-out absolute log errors.
    const width = (r) => [quant(absr(r), 0.5), quant(absr(r), 0.8)], band = width(loo);
    // Honesty test on a split that did not set the width: widths and fit from the earlier-listed
    // half (plus undated peers), coverage measured on the later-listed half.
    const o = walkOrder(P), cut = Math.ceil(o.dated.length / 2), C = o.always.concat(o.dated.slice(0, cut)).map((i) => P[i]), T = o.dated.slice(cut).map((i) => P[i]);
    const cw = width(valueLOO(C, V.terms)), cb = huber(C.map((q) => row(q.f, V.terms)), C.map((q) => q.y), pens(V.terms));
    const te = T.map((q) => Math.abs(q.y - dot(cb, row(q.f, V.terms)))), cover = cw.map((w) => te.filter((v) => v <= w).length / te.length);
    // final odds, held-out quality, calibration by decile
    const { b: ob, lam } = fitOdds(Q, O.terms), cv = oddsCV(Q, O.terms, folds), ow = oddsWF(Q, O.terms);
    const base = oddsCV(Q, [], folds), bw = oddsWF(Q, []), dec = cv.map((p, i) => [p, ys[i]]).sort((a, b) => a[0] - b[0]);
    const calib = [...Array(10)].map((_, d) => { const g = dec.slice(Math.floor((d * dec.length) / 10), Math.floor(((d + 1) * dec.length) / 10)); return [mean(g.map((x) => x[0])), mean(g.map((x) => x[1])), g.length]; });
    const ev = { n: P.length, nq: Q.length, pos: ys.reduce((a, v) => a + v, 0), looMiss: mmiss(loo), wfMiss: mmiss(wf.map((w) => w.r)), wfFlat: mmiss(wf.map((w) => w.flat)), nwf: wf.length,
      band, cover, ncal: C.length, ntest: T.length, brierCV: brier(cv, ys), brierBase: brier(base, ys), aucCV: auc(cv, ys),
      brierWF: brier(ow.pred, ow.ys), brierWFBase: brier(bw.pred, bw.ys), aucWF: auc(ow.pred, ow.ys), nwfq: ow.ys.length, calib };
    const ranked = L.filter((e) => RANKED.includes(e.bucket)).map((e) => {
      const p = e.p, f = features(p, s.as_of, ymed, brand), route = p.chains.slice().sort((a, b) => gasOf(a) - gasOf(b))[0] || 'Ethereum';
      return { slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl: p.tvl_usd, change_7d: p.change_7d, listed_at: p.listed_at, segment: e.bucket, flags: e.flags,
        f, kind: kindOf(p.category), route, age: f.known ? Math.round(f.y * 365) : null };
    });
    const price = (r, b1, b2) => { const v = Math.exp(dot(b1, row(r.f, V.terms))), o = sig(dot(b2, row(r.f, O.terms))); return [v, o, v * o]; };
    ranked.forEach((r) => { [r.value, r.odds] = price(r, vb, ob); r.implied = Math.max(1, Math.round(r.value * r.odds)); r.band = [-band[1], -band[0], band[0], band[1]].map((q) => Math.round(r.implied * Math.exp(q))); });
    ranked.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1)).forEach((r, i) => { r.rank = i + 1; });
    // bootstrap: refit both models on seeded resamples, record each row's rank
    const ranks = ranked.map(() => []), Rb = rng(A.seed + 1), boot = [];
    for (let b = 0; b < A.B; b++) {
      const pi = P.map(() => P[Math.floor(Rb() * P.length)]), qi = Q.map(() => Q[Math.floor(Rb() * Q.length)]);
      const b1 = huber(pi.map((q) => row(q.f, V.terms)), pi.map((q) => q.y), pens(V.terms)), b2 = fitOdds(qi, O.terms, lam).b;
      boot.push(b1.concat(b2));
      ranked.map((r, i) => [price(r, b1, b2)[2], i]).sort((x, y) => y[0] - x[0]).forEach((x, k) => ranks[x[1]].push(k + 1));
    }
    ranked.forEach((r, i) => { r.rankLo = Math.round(quant(ranks[i], 0.05)); r.rankHi = Math.round(quant(ranks[i], 0.95)); r.econ = farm(r); r.steps = plan(r, r.econ); });
    const sd = vb.concat(ob).map((_, j) => { const c = boot.map((b) => b[j]), m = c.reduce((a, v) => a + v, 0) / c.length; return Math.sqrt(c.reduce((a, v) => a + (v - m) ** 2, 0) / (c.length - 1)); });
    return { A, L, P, V, O, vb, ob, sd, ev, rows: ranked, loo };
  }
  // Each row's implied value re-derived term by term from the printed coefficients.
  function explain(m, r) {
    const tv = [], to = [];
    let i = 1, lv = m.vb[0], lo = m.ob[0];
    for (const t of m.V.terms) { const x = TERMS[t](r.f), c = x.reduce((s, v, j) => s + v * m.vb[i + j], 0); tv.push([t, x, m.vb.slice(i, i + x.length), c]); lv += c; i += x.length; }
    i = 1;
    for (const t of m.O.terms) { const x = TERMS[t](r.f), c = x.reduce((s, v, j) => s + v * m.ob[i + j], 0); to.push([t, x, m.ob.slice(i, i + x.length), c]); lo += c; i += x.length; }
    return { tv, to, value: Math.exp(lv), odds: sig(lo), implied: Math.round(Math.exp(lv) * sig(lo)) };
  }
  // A checksum of the board: FNV-1a over "slug:rank:implied" lines.
  const checksum = (rows) => fnv(rows.map((r) => r.slug + ':' + r.rank + ':' + r.implied).join('\n')).toString(16).padStart(8, '0');

  const api = { A, POSITIONS, DROPS, TERMS, ledger, build, explain, farm, plan, checksum, money, row, sig, dot, lead };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.RadarModel = api;
})(typeof self !== 'undefined' ? self : this);
