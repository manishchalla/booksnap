// ai-service/server.js
import "dotenv/config";
import express from "express";
import multer from "multer";
import crypto from "crypto";

const app = express();
const upload = multer();

const PORT = process.env.PORT || 5001;
const AZ_KEY = process.env.AZURE_COMPUTER_VISION_KEY;
const AZ_EP  = process.env.AZURE_COMPUTER_VISION_ENDPOINT?.replace(/\/$/, "");

// 1) IMPORTANT: parse raw octet-stream bodies so req.body is a Buffer
app.use(express.raw({ type: "application/octet-stream", limit: "20mb" }));

app.get("/health", (_req, res) => res.json({ ok: true }));

function sha256(bufOrStr) {
  const buf = Buffer.isBuffer(bufOrStr) ? bufOrStr : Buffer.from(String(bufOrStr));
  return crypto.createHash("sha256").update(buf).digest("hex");
}

// ---- Optional Azure OCR; falls back to stub if not configured or fails ----
async function azureReadOCR(buffer) {
  if (!AZ_KEY || !AZ_EP) throw new Error("azure_not_configured");
  const submit = await fetch(`${AZ_EP}/vision/v3.2/read/analyze`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": AZ_KEY,
      "Content-Type": "application/octet-stream",
    },
    body: buffer,
  });
  if (submit.status !== 202) {
    const txt = await submit.text();
    const err = new Error("azure_submit_failed");
    err.details = txt;
    throw err;
  }
  const opLoc = submit.headers.get("operation-location");
  if (!opLoc) throw new Error("azure_no_operation_location");
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 700));
    const poll = await fetch(opLoc, {
      headers: { "Ocp-Apim-Subscription-Key": AZ_KEY },
    });
    const data = await poll.json();
    const status = data.status?.toLowerCase();
    if (status === "succeeded") {
      const lines =
        data.analyzeResult?.readResults?.flatMap(p => p.lines?.map(l => l.text) || []) ||
        data.analyzeResult?.pages?.flatMap(p => p.lines?.map(l => l.content) || []) ||
        [];
      return lines;
    }
    if (status === "failed") {
      const err = new Error("azure_ocr_failed");
      err.details = data;
      throw err;
    }
  }
  throw new Error("azure_poll_timeout");
}

function extractCandidates(lines) {
  const uniq = Array.from(
    new Set(
      lines.map(s => (s || "").trim()).filter(Boolean).map(s => s.replace(/\s+/g, " "))
    )
  );
  const title_candidates = uniq.slice(0, 5);
  const author_candidates = uniq
    .filter(s => /\bby\b/i.test(s) || /[A-Z][a-z]+ [A-Z][a-z]+/.test(s))
    .slice(0, 5);
  const isbnMatch = uniq.join(" ").match(/\b97[89][-\s]?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?\d\b/);
  const isbn = isbnMatch ? isbnMatch[0].replace(/[-\s]/g, "") : null;
  return { title_candidates, author_candidates, isbn };
}

// Accept BOTH: multipart (photo) and octet-stream
app.post("/analyze-bytes", upload.single("photo"), async (req, res) => {
  try {
    const ct = (req.headers["content-type"] || "").toLowerCase();
    const isOctet = ct.startsWith("application/octet-stream");
    const buffer = isOctet ? req.body : req.file?.buffer;

    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      console.warn("[AI] Missing image bytes. ct=", ct);
      return res.status(400).json({ error: "missing_image_bytes" });
    }

    let lines = [];
    try {
      lines = await azureReadOCR(buffer);
    } catch (e) {
      // fall back to a local stub so backend never sees “mock title”
      console.warn("[AI] Azure OCR unavailable, using stub:", e.message);
      lines = [];
    }

    const { title_candidates, author_candidates, isbn } = extractCandidates(lines);
    const page_kind = lines.length >= 3 ? "cover_front" : "cover_front"; // be permissive for now

    const payload = {
      ok: true,
      page_kind,
      title_candidates,
      author_candidates,
      isbn,
      publisher_cues: [],
      image_hash: sha256(buffer),
      text_hash: sha256((lines.join(" ") || "no-ocr").toLowerCase()),
    };

    // debug log (short hashes)
    console.log("[AI] ok:", {
      lines: lines.length,
      title0: payload.title_candidates[0],
      author0: payload.author_candidates[0],
      img: payload.image_hash.slice(0, 8),
      txt: payload.text_hash.slice(0, 8),
    });

    res.json(payload);
  } catch (e) {
    console.error("[AI] /analyze-bytes error", e);
    res.status(500).json({ error: "ai_error", reason: "Failed to analyze image" });
  }
});

app.listen(PORT, () => {
  console.log(`[AI Service] Listening on http://localhost:${PORT}`);
});
