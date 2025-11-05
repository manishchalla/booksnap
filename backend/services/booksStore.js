// Simple in-memory store until we wire Postgres
const books = new Map(); // id -> book
let seq = 1;

function indexKey(ai) {
  return {
    isbn: ai?.isbn || null,
    image_hash: ai?.image_hash || null,
    text_hash: ai?.text_hash || null,
  };
}

function findByKey({ isbn, image_hash, text_hash }) {
  if (isbn) {
    for (const b of books.values()) if (b.isbn === isbn) return b;
  }
  if (image_hash) {
    for (const b of books.values()) if (b.image_hash === image_hash) return b;
  }
  if (text_hash) {
    for (const b of books.values()) if (b.text_hash === text_hash) return b;
  }
  return null;
}

export function listBooks() {
  return Array.from(books.values()).sort((a, b) => b.created_at - a.created_at);
}

export function getBook(id) {
  return books.get(String(id)) || null;
}

export function createFromAI(ai) {
  const k = indexKey(ai);
  const existing = findByKey(k);
  if (existing) return { book: existing, dedup: true };

  const id = String(seq++);
  const book = {
    id,
    title: ai.title_candidates?.[0] || null,
    authors: ai.author_candidates?.join(", ") || null,
    isbn: ai.isbn || null,
    publisher_cues: ai.publisher_cues || [],
    match_source: ai.isbn ? "isbn" : (ai.image_hash ? "image_hash" : (ai.text_hash ? "text_hash" : "none")),
    image_hash: ai.image_hash || null,
    text_hash: ai.text_hash || null,
    verified: false,
    created_at: Date.now(),
    updated_at: Date.now(),
  };
  books.set(id, book);
  return { book, dedup: false };
}

export function patchBook(id, payload) {
  const b = books.get(String(id));
  if (!b) return null;
  // Only allow a few fields for now
  const allowed = ["title", "authors", "isbn", "verified"];
  for (const key of allowed) {
    if (key in payload) b[key] = payload[key];
  }
  b.updated_at = Date.now();
  return b;
}

export function deleteBook(id) {
  return books.delete(String(id));
}
