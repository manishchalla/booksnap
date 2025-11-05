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

export async function recapBook(bookId, body) {
  const res = await fetch(`${BASE}/books/${bookId}/recap`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return handle(res);
}
