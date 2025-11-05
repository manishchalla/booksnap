import React, { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, Link as LinkIcon, Trash2, Play } from "lucide-react";

// API clients
import { listAssets, createAsset, ingestAsset, deleteAsset } from "../api/assets";
import { recapBook } from "../api/recap";

const TABS = ["Overview", "Notes", "Recap", "History"];

export default function Book() {
  const { id } = useParams(); // /book/:id
  const [tab, setTab] = useState("Overview");

  // Notes state
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const fileInputRef = useRef(null);
  const [linkForm, setLinkForm] = useState({ uri: "", name: "" });

  // Load assets when switching to Notes or when id changes
  useEffect(() => {
    if (tab !== "Notes") return;
    loadAssets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, id]);

  async function loadAssets() {
    try {
      setLoading(true);
      const data = await listAssets(id);
      setAssets(data);
      setMsg(data.length ? "" : "No notes yet. Attach one below.");
    } catch (e) {
      setMsg(e?.reason || "Failed to load assets.");
    } finally {
      setLoading(false);
    }
  }

  async function onUploadFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setMsg("Uploading note…");
      await createAsset(id, { type: "note", source: "upload", file, name: file.name });
      setMsg("Uploaded. Ingesting is optional (enables Recap/RAG).");
      await loadAssets();
    } catch (err) {
      setMsg(err?.reason || "Upload failed.");
    } finally {
      e.target.value = "";
    }
  }

  async function onAddLink() {
    if (!linkForm.uri) {
      setMsg("Please enter a link URL.");
      return;
    }
    try {
      setMsg("Adding link…");
      await createAsset(id, {
        type: "note",
        source: "url",
        uri: linkForm.uri,
        name: linkForm.name || null,
      });
      setLinkForm({ uri: "", name: "" });
      await loadAssets();
      setMsg("Link added.");
    } catch (err) {
      setMsg(err?.reason || "Add link failed.");
    }
  }

  async function onIngest(assetId) {
    try {
      setMsg("Ingesting…");
      await ingestAsset(assetId);
      await loadAssets();
      setMsg("Ingest complete.");
    } catch (err) {
      setMsg(err?.reason || "Ingest failed.");
    }
  }

  async function onDelete(assetId) {
    try {
      await deleteAsset(assetId);
      setAssets(prev => prev.filter(a => a.id !== assetId));
      setMsg("Deleted.");
    } catch (err) {
      setMsg(err?.reason || "Delete failed.");
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground">
            Book Detail <span className="text-muted-foreground">/ {id}</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Use these tabs to manage assets (Notes Vault) and generate Recaps with citations.
          </p>
        </div>

        {/* Tabs header */}
        <div className="flex gap-2 mb-4">
          {TABS.map((t) => (
            <Button
              key={t}
              variant={tab === t ? "default" : "outline"}
              onClick={() => setTab(t)}
              className="rounded-full"
              size="sm"
            >
              {t}
            </Button>
          ))}
        </div>

        <Card className="p-6">
          {tab === "Overview" && (
            <div>
              <h2 className="text-xl font-semibold mb-2">Overview</h2>
              <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                <li>Core metadata (title, authors, ISBN) will appear here.</li>
                <li>“Enrich” action (requires ISBN) will be added later.</li>
                <li>We’ll show match source & confidence from the upload step.</li>
              </ul>
            </div>
          )}

          {tab === "Notes" && (
            <div className="grid gap-4">
              <h2 className="text-xl font-semibold">Notes Vault</h2>
              {msg && <div className="text-sm text-muted-foreground">{msg}</div>}

              {/* Attach: Upload */}
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.pdf,image/*,audio/*"
                  className="hidden"
                  onChange={onUploadFileChange}
                />
                <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="w-4 h-4 mr-2" />
                  Attach file
                </Button>
              </div>

              {/* Attach: Link */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  className="border rounded px-2 py-2 text-sm md:col-span-2"
                  placeholder="https://example.com/my-note"
                  value={linkForm.uri}
                  onChange={(e) => setLinkForm((s) => ({ ...s, uri: e.target.value }))}
                />
                <input
                  className="border rounded px-2 py-2 text-sm"
                  placeholder="Display name (optional)"
                  value={linkForm.name}
                  onChange={(e) => setLinkForm((s) => ({ ...s, name: e.target.value }))}
                />
                <div>
                  <Button className="mt-2 md:mt-0" onClick={onAddLink}>
                    <LinkIcon className="w-4 h-4 mr-2" />
                    Add link
                  </Button>
                </div>
              </div>

              {/* List */}
              <div className="grid gap-3">
                {loading && <div className="text-muted-foreground text-sm">Loading…</div>}
                {!loading && !assets.length && (
                  <div className="text-muted-foreground text-sm">No notes yet.</div>
                )}
                {assets.map((a) => (
                  <Card key={a.id} className="p-4 flex items-center justify-between">
                    <div className="text-sm">
                      <div className="font-medium">
                        {a.name || `${a.type} (${a.id})`}
                      </div>
                      <div className="text-muted-foreground">
                        type: {a.type} • source: {a.source} • status:{" "}
                        <span className={a.ingest_status === "done" ? "text-green-600" : ""}>
                          {a.ingest_status}
                        </span>
                        {a.uri ? <> • <a className="underline" href={a.uri} target="_blank" rel="noreferrer">open</a></> : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        disabled={a.ingest_status === "done"}
                        onClick={() => onIngest(a.id)}
                        title="Ingest"
                      >
                        <Play className="w-4 h-4 mr-1" />
                        Ingest
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => onDelete(a.id)}
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {tab === "Recap" && (
            <div>
              <h2 className="text-xl font-semibold mb-2">Recap / RAG</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Generate TL;DR, bullets, one-pager, or quiz — with citations pulled from your notes.
              </p>
              <RecapControls bookId={id} />
            </div>
          )}

          {tab === "History" && (
            <div>
              <h2 className="text-xl font-semibold mb-2">History</h2>
              <p className="text-sm text-muted-foreground">
                Previously generated summaries will be listed here with timestamps.
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* -------- RecapControls (local component in the same file) -------- */

function RecapControls({ bookId }) {
  const [style, setStyle] = React.useState("tldr");
  const [audience, setAudience] = React.useState("novice");
  const [length, setLength] = React.useState("short");
  const [query, setQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [msg, setMsg] = React.useState("");
  const [result, setResult] = React.useState(null);

  async function onGenerate() {
    try {
      setLoading(true);
      setMsg("Generating recap…");
      const body = { style, audience, length, query: query || undefined, use_external: false };
      const data = await recapBook(bookId, body);
      setResult(data);
      setMsg(`Done. Cache key: ${data.cache_key}`);
    } catch (e) {
      setMsg(e?.reason || "Recap failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-4">
      {msg && <div className="text-sm text-muted-foreground">{msg}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl">
        <div>
          <label className="block text-sm text-muted-foreground mb-1">Style</label>
          <select className="border rounded px-2 py-1 w-full" value={style} onChange={e => setStyle(e.target.value)}>
            <option value="tldr">tldr</option>
            <option value="bullets">bullets</option>
            <option value="one_pager">one_pager</option>
            <option value="quiz">quiz</option>
          </select>
        </div>
        <div>
          <label className="block text-sm text-muted-foreground mb-1">Audience</label>
          <select className="border rounded px-2 py-1 w-full" value={audience} onChange={e => setAudience(e.target.value)}>
            <option value="novice">novice</option>
            <option value="intermediate">intermediate</option>
            <option value="expert">expert</option>
          </select>
        </div>
        <div>
          <label className="block text-sm text-muted-foreground mb-1">Length</label>
          <select className="border rounded px-2 py-1 w-full" value={length} onChange={e => setLength(e.target.value)}>
            <option value="short">short</option>
            <option value="medium">medium</option>
            <option value="long">long</option>
          </select>
        </div>
        <div>
          <label className="block text-sm text-muted-foreground mb-1">Focus (optional)</label>
          <input
            className="border rounded px-2 py-1 w-full"
            placeholder="e.g., Chapter 3: Transformers"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div>
        <Button onClick={onGenerate} disabled={loading}>
          {loading ? "Generating…" : "Generate"}
        </Button>
      </div>

      {result && (
        <div className="mt-4">
          <div className="prose prose-sm max-w-none">
            <pre className="whitespace-pre-wrap text-sm">{result.content}</pre>
          </div>
          {!!result.citations?.length && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold mb-1">Citations</h3>
              <ul className="text-sm list-disc pl-5 text-muted-foreground">
                {result.citations.map((c, idx) => (
                  <li key={idx}>
                    asset {c.asset_id}, chunk {c.chunk_index}: <em>{c.excerpt}</em>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
