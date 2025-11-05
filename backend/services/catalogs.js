// backend/services/catalogs.js
import crypto from "crypto";

const GBOOKS_KEY = process.env.GOOGLE_BOOKS_API_KEY || "";
const GBOOKS_BASE = "https://www.googleapis.com/books/v1/volumes";
const OLIB_BASE   = "https://openlibrary.org";

function timeout(ms) {
  return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
}

async function safeFetchJson(url, opts = {}, ms = 2500) {
  const res = await Promise.race([fetch(url, opts), timeout(ms)]);
  const text = await res.text();
  try {
    const data = text ? JSON.parse(text) : null;
    return { ok: res.ok, status: res.status, data, raw: text };
  } catch {
    return { ok: res.ok, status: res.status, data: null, raw: text };
  }
}

export async function gbooksByISBN(isbn) {
  const key = GBOOKS_KEY ? `&key=${encodeURIComponent(GBOOKS_KEY)}` : "";
  const url = `${GBOOKS_BASE}?q=isbn:${encodeURIComponent(isbn)}${key}&maxResults=5`;
  const { ok, data } = await safeFetchJson(url);
  if (!ok || !data?.items?.length) return [];
  return data.items.map(normalizeGBooks);
}

export async function gbooksByQuery(title, author) {
  const key = GBOOKS_KEY ? `&key=${encodeURIComponent(GBOOKS_KEY)}` : "";
  const qParts = [];
  if (title)  qParts.push(`intitle:${JSON.stringify(title)}`);
  if (author) qParts.push(`inauthor:${JSON.stringify(author)}`);
  if (!qParts.length) return [];
  const url = `${GBOOKS_BASE}?q=${encodeURIComponent(qParts.join(" "))}${key}&maxResults=5`;
  const { ok, data } = await safeFetchJson(url);
  if (!ok || !data?.items?.length) return [];
  return data.items.map(normalizeGBooks);
}

export async function olibByISBN(isbn) {
  const url = `${OLIB_BASE}/isbn/${encodeURIComponent(isbn)}.json`;
  const { ok, data } = await safeFetchJson(url);
  if (!ok || !data) return [];
  return [normalizeOpenLibrary(data)];
}

export async function olibByQuery(title, author) {
  const params = new URLSearchParams();
  if (title) params.set("title", title);
  if (author) params.set("author", author);
  params.set("limit", "5");
  const url = `${OLIB_BASE}/search.json?${params.toString()}`;
  const { ok, data } = await safeFetchJson(url);
  if (!ok || !data?.docs?.length) return [];
  return data.docs.slice(0, 5).map(normalizeOpenLibraryDoc);
}

// ---------- Normalizers ----------
function normalizeGBooks(item) {
  const v = item.volumeInfo || {};
  const id13 = (v.industryIdentifiers || []).find(i => /ISBN_13/i.test(i.type))?.identifier || null;
  const id10 = (v.industryIdentifiers || []).find(i => /ISBN_10/i.test(i.type))?.identifier || null;
  return {
    source: "google_books",
    title: v.title || null,
    subtitle: v.subtitle || null,
    authors: Array.isArray(v.authors) ? v.authors : [],
    publisher: v.publisher || null,
    publishedYear: v.publishedDate ? String(v.publishedDate).slice(0,4) : null,
    isbn13: id13,
    isbn10: id10,
    cover: v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || null,
    raw: item,
  };
}

function normalizeOpenLibrary(rec) {
  // /isbn/<isbn>.json shape
  const title = rec.title || null;
  const authors = Array.isArray(rec.authors) ? rec.authors.map(a => a?.name || a?.key || "").filter(Boolean) : [];
  const publishers = Array.isArray(rec.publishers) ? rec.publishers.map(p => (typeof p === "string" ? p : p?.name)).filter(Boolean) : [];
  const publish_date = rec.publish_date || null;
  const year = publish_date ? String(publish_date).match(/\d{4}/)?.[0] || null : null;
  const isbn13 = Array.isArray(rec.isbn_13) ? rec.isbn_13[0] : null;
  const isbn10 = Array.isArray(rec.isbn_10) ? rec.isbn_10[0] : null;
  return {
    source: "open_library",
    title,
    subtitle: rec.subtitle || null,
    authors,
    publisher: publishers[0] || null,
    publishedYear: year,
    isbn13,
    isbn10,
    cover: rec.covers?.length ? `https://covers.openlibrary.org/b/id/${rec.covers[0]}-M.jpg` : null,
    raw: rec,
  };
}

function normalizeOpenLibraryDoc(doc) {
  const year = doc.first_publish_year ? String(doc.first_publish_year) : null;
  const isbn13 = Array.isArray(doc.isbn) ? doc.isbn.find(x => x?.length === 13) || null : null;
  return {
    source: "open_library",
    title: doc.title || null,
    subtitle: null,
    authors: Array.isArray(doc.author_name) ? doc.author_name : [],
    publisher: Array.isArray(doc.publisher) ? doc.publisher[0] : null,
    publishedYear: year,
    isbn13,
    isbn10: null,
    cover: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
    raw: doc,
  };
}

// Small helper
export function toISBN13Maybe(isbn) {
  const digits = (isbn || "").replace(/[^\dXx]/g, "");
  if (digits.length === 13) return digits;
  if (digits.length === 10) {
    // Convert 10 -> 13
    const core = "978" + digits.slice(0, 9);
    const sum = core.split("").map(Number).reduce((acc, d, i) => acc + d * (i % 2 ? 3 : 1), 0);
    const check = (10 - (sum % 10)) % 10;
    return core + String(check);
  }
  return null;
}
