// In-memory store for assets (Phase 2 scaffolding)
const assets = new Map(); // assetId -> asset
let assetSeq = 1;

export function createAsset(bookId, { type, source, name, uri, mime_type }) {
  const id = String(assetSeq++);
  const asset = {
    id,
    book_id: String(bookId),
    type,                 // note|pdf|image|audio|link
    source: source || "upload", // upload|scan|url
    name: name || null,
    uri: uri || null,     // local path or URL (for upload we won't persist bytes now)
    mime_type: mime_type || null,
    ingest_status: "pending",
    created_at: Date.now(),
  };
  assets.set(id, asset);
  return asset;
}

export function getAsset(id) {
  return assets.get(String(id)) || null;
}

export function listAssets(bookId) {
  const out = [];
  for (const a of assets.values()) {
    if (a.book_id === String(bookId)) out.push(a);
  }
  // newest first
  return out.sort((a, b) => b.created_at - a.created_at);
}

export function deleteAsset(assetId) {
  return assets.delete(String(assetId));
}

export function ingestAsset(assetId) {
  // Mock ingestion: set status to done and return dummy counts
  const a = assets.get(String(assetId));
  if (!a) return null;
  a.ingest_status = "done";
  // Later: create note_chunks + embeddings; for now just return counts.
  return { chunks: 1, embedded: 1 };
}
