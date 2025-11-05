// backend/routes/upload.js
import express from "express";
import multer from "multer";
import crypto from "crypto";

import { analyzeBytes } from "../services/ai.js";
import { mem, genId } from "../db/mem.js";
import { resolveByISBN, resolveByTitleAuthor } from "../services/resolve.js";

const router = express.Router();
const upload = multer();

// ----------------- helpers -----------------
function sha256(bufOrStr) {
  const buf = Buffer.isBuffer(bufOrStr) ? bufOrStr : Buffer.from(String(bufOrStr));
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function normalizeText(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function enforceQuality(aiMeta, opts = {}) {
  if (opts.force === "not_front_cover") {
    const err = new Error("not_front_cover");
    err.status = 422;
    err.payload = {
      error: "not_front_cover",
      reason: "Please capture the **front cover**. Back/inner pages are not accepted.",
    };
    throw err;
  }
  if (opts.force === "blurry") {
    const err = new Error("image_blurry");
    err.status = 422;
    err.payload = {
      error: "image_blurry",
      reason: "Text looks blurry. Hold steady and fill the frame; avoid glare.",
    };
    throw err;
  }

  if (aiMeta.page_kind && aiMeta.page_kind !== "cover_front") {
    const err = new Error("not_front_cover");
    err.status = 422;
    err.payload = {
      error: "not_front_cover",
      reason: "Please capture the **front cover**. Back/inner pages are not accepted.",
    };
    throw err;
  }

  // minimum OCR proxy (we're using text_hash presence/length as a simple floor)
  const ocrHash = aiMeta.text_hash || "";
  if (!ocrHash || ocrHash.length < 12) {
    const err = new Error("image_blurry");
    err.status = 422;
    err.payload = {
      error: "image_blurry",
      reason: "Text looks blurry. Hold steady and fill the frame; avoid glare.",
    };
    throw err;
  }
}

// ----------------- route -----------------

// POST /api/photo-upload
router.post("/photo-upload", upload.single("photo"), async (req, res) => {
  try {
    const force = req.query.force;
    const isOctet = (req.headers["content-type"] || "").toLowerCase().startsWith("application/octet-stream");
    const buf =
      req.file?.buffer ||
      (isOctet && req.body ? Buffer.from(req.body) : null);

    if (!buf || !Buffer.isBuffer(buf) || buf.length === 0) {
      return res.status(400).json({
        error: "missing_image_bytes",
        reason:
          "Provide image bytes as application/octet-stream or multipart 'photo' file.",
      });
    }

    // ---- Call AI service (strict; no silent mock) ----
    let aiMeta;
    try {
      aiMeta = await analyzeBytes(buf);
      console.log("[Backend] AI meta:", {
        page_kind: aiMeta.page_kind,
        isbn: aiMeta.isbn,
        title0: aiMeta.title_candidates?.[0],
        author0: aiMeta.author_candidates?.[0],
        imgHash: (aiMeta.image_hash || "").slice(0, 8),
        txtHash: (aiMeta.text_hash || "").slice(0, 8),
      });
    } catch (e) {
      const allowFallback = process.env.ALLOW_AI_FALLBACK === "true";
      console.warn("[Backend] AI service error:", e.status || "", e.payload || e.message);

      if (!allowFallback) {
        return res.status(502).json({
          error: "ai_service_unavailable",
          reason: "AI service call failed. Check AI_SERVICE_URL and AI service logs.",
          detail: e.payload || e.message || "unknown_error",
        });
      }

      // dev-only fallback (only if ALLOW_AI_FALLBACK=true)
      aiMeta = {
        ok: true,
        page_kind: "cover_front",
        title_candidates: ["Mock Title"],
        author_candidates: ["Mock Author"],
        isbn: "9780000000000",
        publisher_cues: ["pearson", "o'reilly"],
        image_hash: sha256(buf),
        text_hash: sha256(normalizeText("mock ocr text")),
      };
    }

    // ---- Enforce quality gates ----
    enforceQuality(aiMeta, { force });

    // ---- Hashes & dedupe ----
    const image_hash = aiMeta.image_hash || sha256(buf);
    const text_hash = aiMeta.text_hash || sha256(normalizeText("fallback"));
    const isbn = aiMeta.isbn || null;

    // dedupe order: isbn -> image_hash -> text_hash
    let existing = null;
    if (isbn) existing = [...mem.books.values()].find((b) => b.isbn === isbn);
    if (!existing) existing = [...mem.books.values()].find((b) => b.image_hash === image_hash);
    if (!existing) existing = [...mem.books.values()].find((b) => b.text_hash === text_hash);
    if (existing) return res.status(200).json(existing);

    // ---- Resolver: fill canonical fields via catalogs ----
    const publisherCue = Array.isArray(aiMeta.publisher_cues) ? aiMeta.publisher_cues[0] : null;

    let resolved = null;
    if (isbn) {
      const r = await resolveByISBN(isbn).catch(() => null);
      resolved = r?.resolved || null;
    }
    if (!resolved) {
      const title0 = aiMeta.title_candidates?.[0] || null;
      const author0 = aiMeta.author_candidates?.[0] || null;
      if (title0 || author0) {
        const r = await resolveByTitleAuthor({
          title: title0,
          authors: author0 ? [author0] : [],
          publisherCue,
        }).catch(() => null);
        resolved = r?.resolved || null;
      }
    }

    // ---- Build record (fallback to AI candidates if still unresolved) ----
    const title =
      resolved?.title || aiMeta.title_candidates?.[0] || "Unknown Title";
    const authorsStr = resolved?.authors?.length
      ? resolved.authors.join(", ")
      : (aiMeta.author_candidates?.[0] || "Unknown Author");

    const match_source = isbn
      ? "isbn"
      : aiMeta.image_hash
      ? "image_hash"
      : aiMeta.text_hash
      ? "text_hash"
      : "none";

    const match_confidence = resolved?.match_confidence || (isbn ? 0.9 : 0.6);
    const verified = !!resolved?.verified;

    const now = Date.now();
    const id = genId();
    const record = {
      id,
      title,
      authors: authorsStr,
      isbn: resolved?.isbn13 || isbn || null,
      publisher_cues: aiMeta.publisher_cues || [],
      publisher: resolved?.publisher || null,
      year: resolved?.year || null,
      match_source,
      match_confidence,
      image_hash,
      text_hash,
      verified,
      created_at: now,
      updated_at: now,
      // meta can be added later for provenance
    };

    mem.books.set(id, record);
    return res.status(201).json(record);
  } catch (e) {
    if (e.status && e.payload) {
      return res.status(e.status).json(e.payload);
    }
    console.error("[Backend] /photo-upload error", e);
    return res.status(500).json({ error: "server_error", reason: "Unexpected error." });
  }
});

export default router;
