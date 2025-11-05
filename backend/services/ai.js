// backend/services/ai.js
const AI_URL = process.env.AI_SERVICE_URL || "http://localhost:5001";

/**
 * POST raw image bytes to AI service.
 * Expects JSON like:
 * {
 *   ok: true,
 *   page_kind: "cover_front",
 *   title_candidates: [...],
 *   author_candidates: [...],
 *   isbn: "...",
 *   publisher_cues: ["pearson", "o'reilly"],
 *   image_hash: "<sha256-bytes>",
 *   text_hash: "<sha256-ocr>"
 * }
 */
export async function analyzeBytes(buffer) {
  const res = await fetch(`${AI_URL}/analyze-bytes`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: buffer,
  });

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* keep raw text */ }

  if (!res.ok) {
    const err = new Error("ai_service_error");
    err.status = res.status;
    err.payload = data || text || "AI service failed";
    throw err;
  }
  return data;
}
