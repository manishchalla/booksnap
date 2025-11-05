import express from "express";
import crypto from "crypto";
import { getBook } from "../services/booksStore.js";

const router = express.Router();

/** POST /api/books/:id/recap */
router.post("/books/:id/recap", (req, res) => {
  const book = getBook(req.params.id);
  if (!book) return res.status(404).json({ error: "not_found", reason: "Book not found." });

  const {
    style = "tldr",
    audience = "novice",
    length = "short",
    query = null,
    use_external = false
  } = req.body || {};

  const cache_key = crypto
    .createHash("sha256")
    .update(JSON.stringify({ book_id: book.id, style, audience, length, query, use_external }))
    .digest("hex")
    .slice(0, 16);

  const content = [
    `# Recap: ${book.title || "Untitled"}`,
    `**Audience:** ${audience}  •  **Style:** ${style}  •  **Length:** ${length}`,
    query ? `**Focus:** ${query}` : null,
    "",
    "- This is a mocked recap. Once ingestion is wired to chunks/embeddings, this will cite real snippets.",
    "- For now, citations are placeholders to prove the UX path."
  ].filter(Boolean).join("\n");

  const citations = [
    { asset_id: "1", chunk_index: 0, excerpt: "Placeholder excerpt from your first note…" },
    { asset_id: "2", chunk_index: 3, excerpt: "Another excerpt demonstrating citations…" }
  ];

  return res.status(200).json({ content, citations, cache_key });
});

export default router;
