// Pre-Token Radar model, radar-2. One file, run twice: main.ts loads it in Node to write board.json,
// and the page loads it to recompute every row from the same snapshot. Nothing here names a protocol:
// each figure comes from the snapshot's ten fields, and the market multiples come from the snapshot's
// own protocols whose token already trades.
(function (root) {
  'use strict';
  const VERSION = 'radar-2';
  const DAY = 86400000;

  const P = {
    airdrop_share: 0.10, // share of the implied value a farm plan assumes goes to users, pro-rata to TVL
    shrink_k: 5,         // pseudo-count pulling a thin family's multiple toward the whole market's
    mult_min: 0.02, mult_max: 2,
    growth_floor: -50, growth_cap: 100, growth_exp: 0.5,
    dur_floor: 0.5, dur_tau: 365, unknown_age: 365,
    breadth_step: 0.03, breadth_max: 5,
  };

  // The house watchlist rule (input/README.md) and three wrapper categories the radar adds below it.
  const HOUSE_CATS = ['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'];
  const WRAP_CATS = ['Cross Chain Bridge', 'Anchor BTC', 'Decentralized BTC', 'Stablecoin Wrapper'];
  const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  const WRAP_WORD = /\b(wrapped|staked|staking)\b/i;
  const LST_TICKER = /\bst[A-Z]{3,}\b/;
  const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/;
  const STOP = ['the', 'project', 'network', 'protocol', 'finance', 'capital', 'labs', 'dao', 'money', 'stable'];

  // Value families: categories whose traded tokens price TVL alike. Anything unlisted is infra.
  const FAMILY = {
    credit: ['Lending', 'CDP', 'CDP Manager', 'Uncollateralized Lending', 'Collateral Management'],
    trading: ['Dexs', 'Derivatives', 'Options', 'Prediction Market', 'Interest Rate Derivatives', 'OTC Marketplace', 'NFT Marketplace', 'Launchpad'],
    'asset-mgmt': ['Risk Curators', 'Onchain Capital Allocator', 'Liquidity Manager', 'Yield Aggregator', 'Indexes', 'Options Vault'],
    yield: ['Yield', 'Basis Trading', 'Leveraged Farming', 'Farm', 'Stablecoin Wrapper', 'Dual-Token Stablecoin', 'CeDeFi', 'Governance Incentives', 'Token Locker'],
    rwa: ['RWA'],
  };
  const famOf = (cat) => Object.keys(FAMILY).find((f) => FAMILY[f].includes(cat)) || 'infra';

  // Typical cost of one DeFi transaction, in dollars, by chain; any chain unlisted is an L2 at $0.05.
  const GAS = { Ethereum: 1.5, Bitcoin: 2, Tron: 1, Cardano: 0.2, Binance: 0.08, Avalanche: 0.05, Polygon: 0.02, Solana: 0.01, Sui: 0.02, Aptos: 0.02, Algorand: 0.01, Stellar: 0.01, Ripple: 0.01, Near: 0.02 };
  const gasOf = (c) => (GAS[c] === undefined ? 0.05 : GAS[c]);

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const quant = (a, t) => {
    const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * t, l = Math.floor(i);
    return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l);
  };
  const commas = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  function money(x) {
    const a = Math.abs(x), s = x < 0 ? '-' : '';
    if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e4) return s + '$' + Math.round(a / 1e3) + 'K';
    if (a >= 100) return s + '$' + commas(a);
    return s + '$' + a.toFixed(2).replace(/\.00$/, '');
  }
  const poss = (n) => (/s$/i.test(n) ? n + "'" : n + "'s");
  const pct = (x, d) => (x > 0 ? '+' : '') + x.toFixed(d === undefined ? 1 : d) + '%';
  const lead = (name) => {
    const w = name.toLowerCase().split(/[\s\-]+/)[0];
    return w.length >= 3 && !STOP.includes(w) ? w : null;
  };
  function ageDays(asOf, listed) {
    if (!listed) return null;
    const d = Math.floor((Date.parse(asOf + 'T00:00:00Z') - Date.parse(listed + 'T00:00:00Z')) / DAY);
    return Number.isFinite(d) ? Math.max(0, d) : null;
  }
  const hasToken = (p) => p.gecko_id !== null || (p.mcap_usd !== null && p.mcap_usd > 0);

  // Market multiples: log(mcap / TVL) of every traded token outside the wrapper categories, by family,
  // median and quartiles shrunk toward the whole market's by n / (n + k).
  function calibrate(protocols) {
    const skip = HOUSE_CATS.concat(WRAP_CATS);
    const peers = protocols.filter((p) => p.gecko_id !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && !skip.includes(p.category));
    const logs = (list) => list.map((p) => Math.log(p.mcap_usd / p.tvl_usd));
    const all = logs(peers);
    const g = [quant(all, 0.25), quant(all, 0.5), quant(all, 0.75)];
    const out = { n: all.length, market: { lo: Math.exp(g[0]), mid: Math.exp(g[1]), hi: Math.exp(g[2]) }, families: {} };
    for (const f of Object.keys(FAMILY).concat('infra')) {
      const own = peers.filter((p) => famOf(p.category) === f), a = logs(own), n = a.length;
      const w = n / (n + P.shrink_k);
      const at = (t, i) => Math.exp(n ? w * quant(a, t) + (1 - w) * g[i] : g[i]);
      out.families[f] = {
        n, raw: n ? Math.exp(quant(a, 0.5)) : null,
        lo: clamp(at(0.25, 0), P.mult_min, P.mult_max), mid: clamp(at(0.5, 1), P.mult_min, P.mult_max), hi: clamp(at(0.75, 2), P.mult_min, P.mult_max),
        peers: own.sort((x, y) => y.mcap_usd - x.mcap_usd).slice(0, 3).map((p) => p.name),
      };
    }
    return out;
  }

  // Implied value = TVL x family multiple x growth x durability x breadth.
  function score(p, asOf, cal) {
    const age = ageDays(asOf, p.listed_at), family = famOf(p.category), m = cal.families[family];
    const g = clamp(p.change_7d === null ? 0 : p.change_7d, P.growth_floor, P.growth_cap);
    const growth = Math.pow(1 + g / 100, P.growth_exp);
    const durability = P.dur_floor + (1 - P.dur_floor) * (1 - Math.exp(-(age === null ? P.unknown_age : age) / P.dur_tau));
    const breadth = 1 + P.breadth_step * Math.min(Math.max(p.chains.length - 1, 0), P.breadth_max);
    const k = p.tvl_usd * growth * durability * breadth;
    return {
      age, family, growth, durability, breadth, multiple: m.mid,
      implied: Math.max(1, Math.round(k * m.mid)), low: Math.max(1, Math.round(k * m.lo)), high: Math.max(1, Math.round(k * m.hi)),
    };
  }

  // Why a pre-token protocol is a wrapper or a product of a traded token, or [] when it is a subject.
  function wrapperReasons(p, tokenLeads) {
    const r = [];
    if (p.category === 'CEX') r.push("CEX category: an exchange's reserves, not a protocol launch");
    else if (HOUSE_CATS.includes(p.category)) r.push(p.category + ' category: a wrapped, staked or bridged product');
    if (WRAP_CATS.includes(p.category)) r.push(p.category + ' category: it holds an asset that already trades');
    if (VERSIONED.test(p.name)) r.push('Name ends in a version marker: a release of another protocol');
    if (WRAP_WORD.test(p.name) || LST_TICKER.test(p.name)) r.push('Name marks a wrapped or staked asset');
    if (EXCHANGE.test(p.name)) r.push("Name begins with an exchange's name");
    const t = lead(p.name) && tokenLeads[lead(p.name)];
    if (t) r.push('Sibling ' + t.name + ' records the ' + (t.symbol || t.gecko_id) + ' token');
    return r;
  }

  const nice = (x) => { const s = x >= 2000 ? 500 : x >= 500 ? 100 : 50; return Math.max(100, Math.round(x / s) * s); };
  const KIND = {
    curator: FAMILY['asset-mgmt'], credit: ['Lending', 'Uncollateralized Lending', 'Collateral Management'], cdp: ['CDP', 'CDP Manager'],
    dex: ['Dexs'], perp: ['Derivatives', 'Options'], predict: ['Prediction Market'], rates: ['Interest Rate Derivatives'],
    yield: ['Yield', 'Basis Trading', 'Stablecoin Wrapper', 'Dual-Token Stablecoin', 'CeDeFi', 'Leveraged Farming', 'Farm'],
    rwa: ['RWA'], stake: ['Staking Pool', 'Restaking', 'Collateral Markets'], chain: ['Chain'], pay: ['Payments', 'Crypto Card Issuer'],
    insure: ['Insurance'], gov: ['Governance Incentives'], otc: ['OTC Marketplace'],
  };
  const kindOf = (cat) => Object.keys(KIND).find((k) => KIND[k].includes(cat)) || 'generic';

  // The category's two moves: the position itself, then the boost that category's points usually reward.
  function moves(r, x) {
    const n = r.name, ch = x.route, c = x.capital, M = money, gas2 = M(2 * x.gas), wk = x.weeks;
    const P2 = (t, c2, d) => ({ t, c: c2, d });
    switch (kindOf(r.category)) {
      case 'curator': return [
        P2(`Deposit ${M(c)} of USDC into ${poss(n)} largest stablecoin vault on ${ch}: sort its vault list by deposits and take the deepest, not the highest APY, since curator vaults with the most TVL carry the least strategy risk.`, `${M(c)} of capital and about ${gas2} of gas (approve and deposit)`, '10 minutes'),
        x.second ? P2(`Move ${M(c * 0.25)} of it into a second ${n} vault on ${x.second}: it allocates on ${r.chains.length} chains, and multi-chain users are a common eligibility filter.`, `about ${M(2 * gasOf(x.second))} of gas`, '10 minutes')
          : P2(`Add ${M(c * 0.25)} to a second ${n} vault holding ETH or BTC, so the wallet shows more than one of its strategies.`, `${M(c * 0.25)} of capital and ${gas2} of gas`, '10 minutes')];
      case 'credit': return r.category === 'Uncollateralized Lending' ? [
        P2(`Supply ${M(c)} of USDC to ${poss(n)} credit pool on ${ch}; unsecured lenders pay more because a borrower default is not backed by collateral, so size this as risk capital.`, `${M(c)} of capital and ${gas2} of gas`, '10 minutes'),
        P2(`Read the pool's borrower list and withdrawal queue before depositing: note the notice period so the exit rule below is realistic.`, 'nothing', '15 minutes')] : [
        P2(`Supply ${M(c)} of USDC to ${n} on ${ch} and enable it as collateral.`, `${M(c)} of capital and ${gas2} of gas`, '10 minutes'),
        P2(`Borrow ${M(c * 0.25)} of a second stablecoin against it (25% loan-to-value keeps the health factor near 3) and supply that back: lending points usually count both supply and borrow.`, `about ${M(c * 0.25 * 0.08 * x.hold / 365)} of interest over ${x.hold} days at 8% APR`, '10 minutes')];
      case 'cdp': return [
        P2(`Lock ${M(c)} of collateral in ${n} on ${ch} and mint ${M(c * 0.4)} of its stablecoin: a 250% collateral ratio leaves a wide margin above liquidation.`, `${M(c)} of collateral, ${gas2} of gas and the mint fee`, '15 minutes'),
        P2(`Deposit the minted ${M(c * 0.4)} in ${poss(n)} stability pool or savings module, where minted supply usually earns its points; top the collateral up if the ratio falls under 200%.`, `about ${M(x.gas)} of gas`, '5 minutes, then a weekly ratio check')];
      case 'dex': return [
        P2(`Provide ${M(c)} of liquidity to ${poss(n)} deepest stablecoin or major pair on ${ch}; if pools are concentrated, set a range of about ±5% so the position stays in range and earns.`, `${M(c)} of capital and about ${M(3 * x.gas)} of gas (two approvals and the deposit)`, '15 minutes'),
        P2(`Swap ${M(Math.max(100, c / 2))} through ${n} once a week, out and back, so the wallet shows trading volume as well as liquidity.`, `about ${M(Math.max(100, c / 2) * 0.006 * wk + 2 * x.gas * wk)} in fees and gas over ${wk} weeks`, '5 minutes a week')];
      case 'perp': return [
        P2(`Deposit ${M(c)} of USDC margin on ${n} (${ch}) and trade with limit (maker) orders, which cost less than market orders and earn most perp points programs' maker credit.`, `${M(c)} of margin and ${gas2} of gas`, '15 minutes'),
        P2(`Trade ${M(c * 5)} of notional a week delta-neutral (a long and a short of the same size, or a hedge elsewhere) to build volume without price risk.`, `about ${M(c * 5 * 0.0008 * wk)} in fees over ${wk} weeks at 0.04% a side`, '10 minutes a week')];
      case 'predict': return [
        P2(`Fund ${n} with ${M(c)} of USDC on ${ch} and spread it over 4 to 5 liquid markets that resolve within ${x.hold} days.`, `${M(c)} of stake and ${gas2} of gas`, '20 minutes'),
        P2(`Rest limit orders on two of those markets instead of taking the spread, and trade at least once a week so the activity shows in more than one snapshot.`, 'the spread you do not pay, plus cents of gas', '10 minutes a week')];
      case 'rates': return [
        P2(`Put ${M(c * 0.8)} in a fixed-rate (PT) position on ${n} on ${ch} and hold it to maturity: the fixed yield covers the plan's gas.`, `${M(c * 0.8)} of capital and ${gas2} of gas`, '10 minutes'),
        P2(`Buy ${M(c * 0.2)} of yield tokens (YT) on ${n}: a YT carries the points of the full underlying for a fraction of its price, so it multiplies points exposure.`, `${M(c * 0.2)}, which decays to zero by maturity`, '5 minutes')];
      case 'yield': return [
        P2(`Mint or deposit ${M(c)} into ${poss(n)} main yield product on ${ch} and, if it offers a staked or savings version, stake it there.`, `${M(c)} of capital and ${gas2} of gas`, '10 minutes'),
        P2(`Read ${poss(n)} withdrawal terms before committing: basis and synthetic-dollar products often hold redemptions for a cooldown, so keep ${M(c * 0.1)} liquid elsewhere for gas and emergencies.`, 'nothing', '10 minutes')];
      case 'rwa': return [
        P2(`Complete ${poss(n)} onboarding (RWA issuers usually ask for KYC and sometimes a minimum ticket) and subscribe ${M(c)} on ${ch}.`, `${M(c)} of capital, ${gas2} of gas, KYC usually free`, '1 to 3 days for KYC, then 10 minutes'),
        P2(`Keep the token in your own wallet, not an exchange, and if a lending market on ${ch} lists it as collateral, supply it there for a second activity record.`, `about ${M(x.gas)} of gas`, '10 minutes')];
      case 'stake': return [
        P2(`Stake ${M(c)} of the native asset through ${n} on ${ch} and keep the receipt token in the same wallet.`, `${M(c)} of capital and ${gas2} of gas`, '10 minutes'),
        P2(`Pick an operator or pool with commission under 10% and over 99% uptime, and check the unbonding period so the exit rule below can be met.`, 'nothing', '15 minutes')];
      case 'chain': return [
        P2(`Bridge ${M(c)} to ${ch} through its official bridge and keep 10% of it as the chain's gas token.`, `${M(c)} of capital and the bridge fee, usually under ${M(Math.max(1, x.gas * 4))}`, '20 minutes'),
        P2(`Use three of ${ch}'s own apps each week (a swap, a lend and a liquidity deposit): chain-level programs count distinct apps and active weeks.`, `about ${M(3 * x.gas * wk)} of gas over ${wk} weeks`, '15 minutes a week')];
      case 'pay': return [
        P2(r.category === 'Payments' ? `Open a ${n} wallet or channel with ${M(c)} of ${x.asset} and route 5 to 10 small payments a month through it.` : `Sign up for ${poss(n)} card (KYC), top it up with ${M(c)} on ${ch} and pay regular expenses with it.`, `${M(c)} held and about ${M(Math.max(1, 5 * x.gas))} in fees a month`, '30 minutes to set up'),
        P2(`Keep the balance steady rather than withdrawing after each use: payment programs tend to weigh both volume and the balance held.`, 'the balance stays parked', 'ongoing')];
      case 'insure': return [
        P2(`Underwrite: deposit ${M(c)} into ${poss(n)} capital pool on ${ch}; you earn premiums and take the loss if a covered event pays out.`, `${M(c)} of capital at risk and ${gas2} of gas`, '10 minutes'),
        P2(`Buy a small cover with ${n} (about ${M(c * 0.02)}) on a position you already hold, so the wallet is on both sides of the market.`, `${M(c * 0.02)} of premium`, '10 minutes')];
      case 'gov': return [
        P2(`Lock ${M(c)} through ${n} on ${ch} and vote in every epoch: governance-incentive programs pay those who vote, not those who only lock.`, `${M(c)} locked and ${gas2} of gas`, '10 minutes'),
        P2(`Claim the vote incentives each week and add them back to the lock, so the position compounds and records an action every epoch.`, `about ${M(2 * x.gas * wk)} of gas over ${wk} weeks`, '5 minutes a week')];
      case 'otc': return [
        P2(`Onboard with ${n} (KYC), fund ${M(c)} and place one buy and one sell order on its most liquid market on ${ch}.`, `${M(c)} of capital and the trading fees`, '1 day for KYC, then 15 minutes'),
        P2(`Repeat a small round trip each week so the account shows recurring volume.`, 'about 0.2% of the volume in fees', '10 minutes a week')];
      default: return [
        P2(`Deposit ${M(c)} of ${x.asset} into ${poss(n)} main product on ${ch} and keep the position open.`, `${M(c)} of capital and ${gas2} of gas`, '10 minutes'),
        P2(`Use one more of ${poss(n)} features each week, a deposit, a swap or a vote, so the wallet records activity in every weekly snapshot.`, `about ${M(x.gas * wk)} of gas over ${wk} weeks`, '5 minutes a week')];
    }
  }

  // A row's farm plan: wallet and route, the two moves, timing, family, hold, value and exit.
  function farmPlan(r, sibs, tokenSib) {
    const n = r.name, tvl = r.tvl_usd, main = r.chains[0] || 'its main chain';
    const age = r.age_days, cap = nice(clamp(500 * Math.sqrt(tvl / 5e7), 100, 5000) * (age !== null && age < 90 ? 0.5 : 1));
    let route = main;
    if (gasOf(main) >= 1 && cap < 2000) {
      const cheap = r.chains.slice(1).sort((a, b) => gasOf(a) - gasOf(b))[0];
      if (cheap && gasOf(cheap) < gasOf(main)) route = cheap;
    }
    const gas = gasOf(route), hold = age === null ? 60 : age < 120 ? 90 : age < 365 ? 60 : 45, weeks = Math.ceil(hold / 7);
    const second = r.chains.find((c) => c !== route && gasOf(c) < 1) || null;
    const asset = route === 'Bitcoin' ? 'BTC' : 'USDC';
    const x = { route, gas, capital: cap, hold, weeks, second, asset };
    const steps = [];
    const others = r.chains.length > 1 ? `; it counts TVL on ${r.chains.length} chains (${r.chains.slice(0, 4).join(', ')}${r.chains.length > 4 ? '…' : ''})` : '';
    steps.push({
      t: `Fund a fresh wallet on ${route} with ${money(cap)} of ${asset} and ${money(Math.max(5, gas * (6 + weeks)))} of gas${others}. ` +
        (route !== main ? `${main} carries most of it, but a transaction there costs about ${money(gasOf(main))}, so a ${money(cap)} position is cheaper to farm on ${route} at about ${money(gas)}.` : `${route} is where most of its TVL sits, at about ${money(gas)} a transaction.`),
      c: `${money(cap)} of capital, sized from its ${money(tvl)} TVL${age !== null && age < 90 ? ' and halved because it is under 90 days old' : ''}`, d: '10 minutes',
    });
    for (const m of moves(r, x)) steps.push(m);
    const c7 = r.change_7d;
    steps.push(c7 === null ? { t: `DefiLlama reports no 7-day change for ${n}: open its TVL chart before depositing and enter only if TVL has held for the last two weeks.`, c: 'nothing', d: '5 minutes' }
      : c7 >= 10 ? { t: `${poss(n)} TVL rose ${Math.abs(c7).toFixed(1)}% in 7 days to ${money(tvl)}: capital is arriving and a fixed points pool is split more ways each week, so deposit the full size now rather than averaging in.`, c: 'no extra cost', d: 'today' }
      : c7 <= -10 ? { t: `${poss(n)} TVL fell ${Math.abs(c7).toFixed(1)}% in 7 days to ${money(tvl)}: stage the entry, half now and half in 7 days only if TVL holds above ${money(tvl * 0.9)}.`, c: `a second deposit's gas, about ${money(2 * gas)}`, d: '7 days to complete the entry' }
      : { t: `${poss(n)} TVL is steady (${pct(c7)} in 7 days at ${money(tvl)}): a single entry is fine, then compare its TVL each week with today's figure.`, c: 'nothing', d: '2 minutes a week' });
    if (tokenSib) steps.push({ t: `Caution: ${tokenSib.name} already records the ${tokenSib.symbol || tokenSib.gecko_id} token. ${n} records none, but its rewards may be paid in that token rather than a new one, so read the value below as an upper bound.`, c: 'nothing', d: '5 minutes' });
    if (sibs.length) {
      const fam = sibs.reduce((s, o) => s + o.tvl_usd, tvl);
      steps.push({ t: `Also open a small position in ${sibs.slice(0, 3).map((o) => o.name).join(' and ')}: products from the same team on this board (${money(fam)} combined), and a single token would most likely cover the family.`, c: `about ${money(cap * 0.25)} more capital`, d: '15 minutes' });
    }
    steps.push({ t: `Hold for at least ${hold} days (${weeks} weekly snapshots). ${n} has ${age === null ? 'run since an unreported date' : 'run ' + age + ' days since ' + r.listed_at} with no token recorded; ${age !== null && age < 120 ? 'a young protocol is usually still early in its first points season, so the longer hold' : 'a protocol that has gone this long without one tends to reward steady, retroactive use, so keep the position open through the whole window rather than in bursts'}.`, c: `${money(cap)} parked`, d: `${hold} days` });
    const per = (r.implied_value_usd / tvl) * P.airdrop_share, ev = cap * per;
    const spend = gas * (6 + weeks);
    steps.push({ t: `Value check: the board implies ${money(r.implied_value_usd)} for ${poss(n)} token (range ${money(r.low_usd)} to ${money(r.high_usd)}). If ${P.airdrop_share * 100}% goes to users pro-rata to TVL, ${money(cap)} earns about ${money(ev)}, ${(per * 100).toFixed(2)}% of the deposit, against about ${money(spend)} of gas; break-even deposit is ${money(spend / per)}.`, c: `about ${money(spend)} of gas over the plan`, d: 'at the token event' });
    steps.push({ t: `Exit rule: withdraw if ${poss(n)} TVL falls under ${money(tvl * 0.7)} (30% below today's) or one week prints worse than -25%; claim only through ${poss(n)} own app, never a link sent to you.`, c: `about ${money(2 * gas)} of gas to withdraw`, d: '10 minutes' });
    return { steps, capital: cap, hold, route, ev_per_1k: 1000 * per, ev };
  }

  const stepText = (s) => {
    let t = `${s.t} Cost: ${s.c}. Time: ${s.d}.`.replace(/\s+/g, ' ').trim();
    if (t.length > 600) t = t.slice(0, 597) + '...';
    return t;
  };

  // The whole radar: every protocol classified, the subjects scored, ranked and given a plan.
  function build(s) {
    const cal = calibrate(s.protocols), wl = new Set(s.watchlist), tokenLeads = {};
    for (const p of s.protocols) if (hasToken(p) || p.symbol !== null) {
      const l = lead(p.name);
      if (l && (!tokenLeads[l] || tokenLeads[l].tvl_usd < p.tvl_usd)) tokenLeads[l] = p;
    }
    const rows = [], aside = [];
    for (const p of s.protocols) {
      const base = { slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, change_7d: p.change_7d, listed_at: p.listed_at };
      if (hasToken(p)) { aside.push(Object.assign(base, { group: 'trades', mcap_usd: p.mcap_usd, symbol: p.symbol, reason: `Token trades: ${p.symbol || p.gecko_id}${p.mcap_usd ? ', market cap ' + money(p.mcap_usd) : ', no market cap reported'}` })); continue; }
      if (p.symbol !== null) { aside.push(Object.assign(base, { group: 'ticker', symbol: p.symbol, reason: `Records the ${p.symbol} ticker: a product of a protocol whose token already trades` })); continue; }
      const why = wrapperReasons(p, tokenLeads);
      if (why.length && !wl.has(p.slug)) { aside.push(Object.assign(base, { group: 'wrapper', reason: why[0] })); continue; }
      const sc = score(p, s.as_of, cal);
      rows.push(Object.assign(base, {
        segment: wl.has(p.slug) ? 'watchlist' : p.tvl_usd >= s.floor_usd ? 'off-list' : 'early',
        flags: why, family: sc.family, age_days: sc.age, implied_value_usd: sc.implied, low_usd: sc.low, high_usd: sc.high,
        factors: { multiple: sc.multiple, growth: sc.growth, durability: sc.durability, breadth: sc.breadth },
        token_sibling: why.length && tokenLeads[lead(p.name)] ? tokenLeads[lead(p.name)].slug : null,
      }));
    }
    rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
    const bySlug = {};
    for (const p of s.protocols) bySlug[p.slug] = p;
    rows.forEach((r, i) => {
      r.rank = i + 1;
      const l = lead(r.name), sibs = l ? rows.filter((o) => o !== r && lead(o.name) === l) : [];
      r.siblings = sibs.map((o) => o.slug);
      const plan = farmPlan(r, sibs, r.token_sibling ? bySlug[r.token_sibling] : null);
      r.farm = plan.steps; r.farm_steps = plan.steps.map(stepText);
      r.capital = plan.capital; r.hold_days = plan.hold; r.route = plan.route; r.ev_per_1k = plan.ev_per_1k;
    });
    return { version: VERSION, params: P, cal, rows, aside, watchlist: s.watchlist, floor_usd: s.floor_usd, as_of: s.as_of, source: s.source };
  }

  const api = { VERSION, PARAMS: P, FAMILY, HOUSE_CATS, WRAP_CATS, calibrate, score, build, stepText, money, pct, ageDays };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RadarModel = api;
})(typeof self !== 'undefined' ? self : this);
