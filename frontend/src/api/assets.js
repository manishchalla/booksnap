const BASE = import.meta.env.VITE_API_BASE;

async function handle(res) {
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) {
    const err = data && data.error ? data : { error: "unknown_error", reason: text || "Unexpected error" };
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function createAsset(bookId, { type, source, file, uri, name }) {
  // Supports either upload (multipart) or link (JSON)
  if (file) {
    const form = new FormData();
    form.append("type", type);
    form.append("source", source || "upload");
    if (name) form.append("name", name);
    form.append("file", file);
    const res = await fetch(`${BASE}/books/${bookId}/assets`, { method: "POST", body: form });
    return handle(res);
  } else {
    const res = await fetch(`${BASE}/books/${bookId}/assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, source: source || "url", uri, name })
    });
    return handle(res);
  }
}

export async function ingestAsset(assetId) {
  const res = await fetch(`${BASE}/assets/${assetId}/ingest`, { method: "POST" });
  return handle(res);
}

export async function listAssets(bookId) {
  const res = await fetch(`${BASE}/books/${bookId}/assets`);
  return handle(res);
}

export async function deleteAsset(assetId) {
  const res = await fetch(`${BASE}/assets/${assetId}`, { method: "DELETE" });
  return handle(res);
}
