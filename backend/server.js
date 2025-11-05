// backend/server.js
import "dotenv/config";
import express from "express";
import cors from "cors";
import uploadRoutes from "./routes/upload.js";
import booksRoutes from "./routes/books.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.raw({ type: "application/octet-stream", limit: "10mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.use("/api", uploadRoutes);
app.use("/api", booksRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`[Backend] Listening on http://localhost:${PORT}`);
});
