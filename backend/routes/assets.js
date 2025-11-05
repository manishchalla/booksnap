import express from "express";
import multer from "multer";
import { getBook } from "../services/booksStore.js";
import { createAsset, listAssets, deleteAsset, ingestAsset, getAsset } from "../services/assetsStore.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

const TYPES = new Set(["note", "pdf", "image", "audio", "link"]);
const SOURCES = new Set(["upload", "scan", "url"]);

// POST /api/books/:id/assets
// Accepts multipart (file) or JSON link (uri)
router.post("/books/:id/assets", upload.single("file"), (req, res) => {
  const bookId = req.params.id;
  const book = getBook(bookId);
  if (!book) return res.status(404).json({ error: "not_found", reason: "Book not found." });

  const isMultipart = !!req.file;
  let { type, source, name, uri } = isMultipart ? req.body : (req.body || {});
  type = type?.toLowerCase();
  source = source?.toLowerCase();

  if (!type || !TYPES.has(type)) {
    return res.status(400).json({ error: "bad_request", reason: "Missing or invalid 'type' (note|pdf|image|audio|link)." });
  }
  if (isMultipart) {
    source = source || "upload";
    if (!SOURCES.has(source)) source = "upload";
    // We are not persisting the file to disk in this scaffolding;
    // store MIME and a display name, set uri to null for now.
    const mime = req.file.mimetype || null;
    const displayName = name || req.file.originalname || `${type}-${Date.now()}`;
    const asset = createAsset(bookId, { type, source, name: displayName, uri: null, mime_type: mime });
    return res.status(201).json({ asset_id: asset.id, asset });
  } else {
    // JSON mode for links
    if (!uri) {
      return res.status(400).json({ error: "bad_request", reason: "For non-upload assets, provide 'uri'." });
    }
    source = source || "url";
    if (!SOURCES.has(source)) source = "url";
    const asset = createAsset(bookId, { type, source, name: name || null, uri, mime_type: null });
    return res.status(201).json({ asset_id: asset.id, asset });
  }
});

// GET /api/books/:id/assets
router.get("/books/:id/assets", (req, res) => {
  const bookId = req.params.id;
  const book = getBook(bookId);
  if (!book) return res.status(404).json({ error: "not_found", reason: "Book not found." });
  return res.status(200).json(listAssets(bookId));
});

// POST /api/assets/:asset_id/ingest
router.post("/assets/:asset_id/ingest", (req, res) => {
  const assetId = req.params.asset_id;
  const a = getAsset(assetId);
  if (!a) return res.status(404).json({ error: "not_found", reason: "Asset not found." });

  const result = ingestAsset(assetId);
  if (!result) return res.status(500).json({ error: "ingest_failed", reason: "Could not ingest asset." });
  return res.status(200).json({ ...result, ingest_status: "done" });
});

// DELETE /api/assets/:asset_id
router.delete("/assets/:asset_id", (req, res) => {
  const ok = deleteAsset(req.params.asset_id);
  if (!ok) return res.status(404).json({ error: "not_found", reason: "Asset not found." });
  return res.status(204).send();
});

export default router;
