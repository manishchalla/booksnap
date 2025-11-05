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

export async function listBooks() {
  const res = await fetch(`${BASE}/books`);
  return handle(res);
}

export async function getBook(id) {
  const res = await fetch(`${BASE}/books/${id}`);
  return handle(res);
}

export async function patchBook(id, payload) {
  const res = await fetch(`${BASE}/books/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  return handle(res);
}

export async function enrichBook(id) {
  const res = await fetch(`${BASE}/books/${id}/enrich`, { method: "POST" });
  return handle(res);
}

export async function deleteBook(id) {
  const res = await fetch(`${BASE}/books/${id}`, { method: "DELETE" });
  if (res.status === 204) return true;
  return handle(res);
}
