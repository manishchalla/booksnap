// backend/services/resolve.js
import { gbooksByISBN, gbooksByQuery, olibByISBN, olibByQuery, toISBN13Maybe } from "./catalogs.js";

// Basic text helpers
function norm(s) {
  return (s || "").normalize("NFKC").trim();
}
function lc(s) {
  return norm(s).toLowerCase();
}

function titleScore(a, b) {
  const ta = lc(a).replace(/[:\-–]/g, " ").split(/\s+/);
  const tb = lc(b).replace(/[:\-–]/g, " ").split(/\s+/);
  if (!ta.length || !tb.length) return 0;
  const setA = new Set(ta), setB = new Set(tb);
  const inter = [...setA].filter(t => setB.has(t)).length;
  const union = new Set([...ta, ...tb]).size;
  return inter / Math.max(1, union);
}
function authorScore(aList, bList) {
  const a = (aList || []).map(lc);
  const b = (bList || []).map(lc);
  if (!a.length || !b.length) return 0;
  // last-name exact match bonus
  const lastA = a.map(s => s.split(/\s+/).pop());
  const lastB = new Set(b.map(s => s.split(/\s+/).pop()));
  const hits = lastA.filter(x => lastB.has(x)).length;
  return Math.min(1, hits / Math.max(a.length, b.length));
}

function pickBestByScore(cands, probe) {
  // probe = { title?, authors?, publisherCue? }
  let best = null;
  for (const c of cands) {
    let s = 0;
    if (probe.title && c.title)   s += 0.45 * titleScore(probe.title, c.title);
    if (probe.authors?.length && c.authors?.length) s += 0.40 * authorScore(probe.authors, c.authors);
    if (probe.publisherCue && c.publisher) {
      const hit = lc(c.publisher).includes(lc(probe.publisherCue));
      s += hit ? 0.10 : 0;
    }
    if (c.isbn13 || c.isbn10)     s += 0.05; // ISBN present is good
    if (!best || s > best.score) best = { score: s, cand: c };
  }
  return best || { score: 0, cand: null };
}

export async function resolveByISBN(isbnRaw) {
  const isbn13 = toISBN13Maybe(isbnRaw);
  if (!isbn13) return { resolved: null, confidence: 0, sources: [] };

  const [g, o] = await Promise.all([
    gbooksByISBN(isbn13).catch(() => []),
    olibByISBN(isbn13).catch(() => []),
  ]);
  const all = [...g, ...o];
  if (!all.length) return { resolved: null, confidence: 0, sources: [] };

  // Majority/consensus on fields
  const pick = (arr, key) => {
    const map = new Map();
    for (const r of arr) {
      const v = norm(r[key]);
      if (!v) continue;
      map.set(v, (map.get(v) || 0) + 1);
    }
    let best = null; let n = 0;
    for (const [v, c] of map) if (c > n) { best = v; n = c; }
    return { value: best, votes: n, total: arr.length };
  };

  const titleMajor = pick(all, "title");
  const publisherMajor = pick(all, "publisher");
  const years = all.map(r => r.publishedYear).filter(Boolean);
  const year = years.length ? years.sort().pop() : null;

  // authors: flatten + dedupe by last name
  const authorsFlat = all.flatMap(r => r.authors || []);
  const lastSeen = new Set();
  const authors = [];
  for (const a of authorsFlat) {
    const last = lc(a).split(/\s+/).pop();
    if (last && !lastSeen.has(last)) {
      lastSeen.add(last);
      authors.push(a);
    }
  }

  // confidence heuristic
  const confidence =
    0.5 * (titleMajor.votes / Math.max(1, titleMajor.total)) +
    0.2 * (publisherMajor.votes / Math.max(1, publisherMajor.total)) +
    0.3; // ISBN match prior

  const resolved = {
    title: titleMajor.value || null,
    authors,
    isbn13,
    isbn10: all.find(r => r.isbn10)?.isbn10 || null,
    publisher: publisherMajor.value || null,
    year,
    verified: confidence >= 0.82,
    match_confidence: Number(confidence.toFixed(2)),
    sources_considered: all.map(r => ({ source: r.source, isbn13: r.isbn13 || null })),
  };
  return { resolved, confidence: resolved.match_confidence, sources: all };
}

export async function resolveByTitleAuthor({ title, authors, publisherCue }) {
  const t = norm(title);
  const a = Array.isArray(authors) ? authors.map(norm) : [];

  const [g, o] = await Promise.all([
    gbooksByQuery(t, a[0]).catch(() => []),
    olibByQuery(t, a[0]).catch(() => []),
  ]);
  const all = [...g, ...o];
  if (!all.length) return { resolved: null, confidence: 0, sources: [] };

  const best = pickBestByScore(all, { title: t, authors: a, publisherCue });
  if (!best?.cand) return { resolved: null, confidence: 0, sources: all };

  // If best has ISBN, hop to ISBN path to confirm & enrich
  const hop = best.cand.isbn13 || best.cand.isbn10;
  if (hop) {
    const rs = await resolveByISBN(best.cand.isbn13 || best.cand.isbn10);
    if (rs?.resolved) {
      // lift confidence if initial match was good
      const c = Math.max(rs.confidence, Math.min(0.95, 0.6 + best.score * 0.4));
      rs.resolved.match_confidence = Number(c.toFixed(2));
      rs.resolved.verified = c >= 0.82;
      return { resolved: rs.resolved, confidence: rs.resolved.match_confidence, sources: [...all, ...rs.sources] };
    }
  }

  // Otherwise return the best candidate as-is
  const resolved = {
    title: best.cand.title || null,
    authors: best.cand.authors || [],
    isbn13: best.cand.isbn13 || null,
    isbn10: best.cand.isbn10 || null,
    publisher: best.cand.publisher || null,
    year: best.cand.publishedYear || null,
    verified: best.score >= 0.82,
    match_confidence: Number((0.55 + best.score * 0.4).toFixed(2)), // scale into ~[0.55..0.95]
    sources_considered: all.map(r => ({ source: r.source, isbn13: r.isbn13 || null })),
  };
  return { resolved, confidence: resolved.match_confidence, sources: all };
}
