// backend/routes/books.js
import express from "express";
import { mem } from "../db/mem.js";

const router = express.Router();

// GET /api/books
router.get("/books", (_req, res) => {
  res.json(Array.from(mem.books.values()));
});

// GET /api/books/:id
router.get("/books/:id", (req, res) => {
  const book = mem.books.get(String(req.params.id));
  if (!book) return res.status(404).json({ error: "not_found", reason: "Book not found." });
  res.json(book);
});

// PATCH /api/books/:id (minimal)
router.patch("/books/:id", (req, res) => {
  const id = String(req.params.id);
  const book = mem.books.get(id);
  if (!book) return res.status(404).json({ error: "not_found", reason: "Book not found." });

  const updates = {};
  ["title", "authors", "isbn", "verified"].forEach((k) => {
    if (req.body?.[k] !== undefined) updates[k] = req.body[k];
  });

  const updated = { ...book, ...updates, updated_at: Date.now() };
  mem.books.set(id, updated);
  res.json(updated);
});

// DELETE /api/books/:id
router.delete("/books/:id", (req, res) => {
  const id = String(req.params.id);
  if (!mem.books.has(id)) return res.status(404).json({ error: "not_found", reason: "Book not found." });
  mem.books.delete(id);
  res.status(204).end();
});

export default router;
