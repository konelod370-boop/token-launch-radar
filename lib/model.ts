// The radar's typed shell around dashboard/model.js. The model itself lives in that one plain script so
// the page runs the very code that wrote board.json; this file parses the snapshot, shapes the board's
// rows, checks them against the gate and writes the page's data.

import { createRequire } from 'node:module';

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** One ranked row as the shared model builds it (the fields the board and checks read). */
export interface RadarRow {
  rank: number;
  rankLo: number;
  rankHi: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl: number;
  change_7d: number | null;
  listed_at: string | null;
  age: number | null;
  segment: 'watchlist' | 'offlist' | 'early';
  family: string;
  kind: string;
  route: string;
  flags: string[];
  value: number;
  odds: number;
  implied: number;
  band: [number, number, number, number];
  econ: { P: number; W: number; s: number; capture: number; gas: number; friction: number; carry: number; net: number; hours: number; perHour: number; verdict: string; breakEven: number };
  steps: string[];
}

export interface Radar {
  rows: RadarRow[];
  L: { bucket: string }[];
  vb: number[];
  ob: number[];
  V: { terms: string[] };
  O: { terms: string[] };
  ev: Record<string, unknown>;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  implied_value_usd: number;
  token_status: 'pre-token';
  segment: RadarRow['segment'];
  rank_range_90: [number, number];
  launch_value_usd: number;
  launch_odds: number;
  implied_band_usd: { p10: number; p25: number; p75: number; p90: number };
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  flags: string[];
  farm: { position_usd: number; weeks: number; capture_usd: number; net_usd: number; hours: number; net_per_hour_usd: number; verdict: string };
  farm_steps: string[];
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

interface Model {
  build(s: Snapshot): Radar;
  checksum(rows: { slug: string; rank: number; implied: number }[]): string;
}

const model = createRequire(import.meta.url)('../dashboard/model.js') as Model;

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i): SnapshotProtocol => {
    const p = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || num(p.tvl_usd) === null) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    return {
      slug: p.slug,
      name: p.name,
      category: str(p.category),
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd as number,
      change_7d: num(p.change_7d),
      mcap_usd: num(p.mcap_usd),
      listed_at: str(p.listed_at),
      gecko_id: str(p.gecko_id),
      symbol: str(p.symbol),
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** The radar and the board.json rows it ranks. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: Radar } {
  const radar = model.build(snapshot);
  const board = radar.rows.map((r): BoardRow => ({
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    implied_value_usd: r.implied,
    token_status: 'pre-token',
    segment: r.segment,
    rank_range_90: [r.rankLo, r.rankHi],
    launch_value_usd: Math.round(r.value),
    launch_odds: Math.round(r.odds * 1e4) / 1e4,
    implied_band_usd: { p10: r.band[0], p25: r.band[1], p75: r.band[2], p90: r.band[3] },
    category: r.category,
    chains: r.chains,
    tvl_usd: r.tvl,
    change_7d: r.change_7d,
    listed_at: r.listed_at,
    flags: r.flags,
    farm: { position_usd: r.econ.P, weeks: r.econ.W, capture_usd: r2(r.econ.capture), net_usd: r2(r.econ.net), hours: r2(r.econ.hours), net_per_hour_usd: r2(r.econ.perHour), verdict: r.econ.verdict },
    farm_steps: r.steps,
  }));
  return { board, radar };
}

/** Why a board is not one the gate takes, or null: every row of the gate's board_file, sorted_by_value, coverage and farm_steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, not 100 to 4,000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const r of board) {
    if (!/^\S{1,128}$/.test(r.slug) || !known.has(r.slug)) return `${r.slug} is not one of the snapshot's slugs`;
    if (seen.has(r.slug)) return `${r.slug} appears twice`;
    seen.add(r.slug);
    if (r.name.trim() === '') return `${r.slug} has no name`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
  }
  const missing = snapshot.watchlist.filter((s) => !seen.has(s));
  if (missing.length > 0) return `the board misses watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return `rank ${i + 1} outvalues rank ${i}`;
  if (new Set(board.map((r) => r.implied_value_usd)).size === 1) return 'every row shares one implied value';
  return null;
}

/** The page's data: the snapshot it refits from, and what Node computed, for the page's self-checks. */
export function dataScript(snapshot: Snapshot, board: BoardRow[], radar: Radar): string {
  const node = {
    checksum: model.checksum(board.map((r) => ({ slug: r.slug, rank: r.rank, implied: r.implied_value_usd }))),
    rows: board.length,
    value_terms: radar.V.terms,
    value_coef: radar.vb,
    odds_terms: radar.O.terms,
    odds_coef: radar.ob,
  };
  return `window.SNAPSHOT=${JSON.stringify(snapshot)};\nwindow.NODE=${JSON.stringify(node)};\n`;
}
