import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2, BookOpen } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { listBooks, deleteBook } from "../api/books";

export default function Library() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const navigate = useNavigate();

  async function load() {
    try {
      setLoading(true);
      const data = await listBooks();
      setBooks(data);
      setMsg(data.length ? "" : "No books yet. Try uploading a cover from Home.");
    } catch (e) {
      setMsg(e?.reason || "Failed to load books.");
    } finally {
      setLoading(false);
    }
  }

  async function onDelete(id) {
    try {
      await deleteBook(id);
      setBooks(prev => prev.filter(b => b.id !== id));
      setMsg("Deleted.");
    } catch (e) {
      setMsg(e?.reason || "Delete failed.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-bold text-foreground">Library</h1>
          <Button variant="outline" onClick={load} disabled={loading}>
            Refresh
          </Button>
        </div>

        {loading && <div className="text-muted-foreground">Loading…</div>}
        {!loading && msg && <div className="text-sm text-muted-foreground mb-4">{msg}</div>}

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {books.map(b => (
            <Card key={b.id} className="p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <BookOpen className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-semibold text-foreground">
                    {b.title || "Untitled"}
                  </h2>
                </div>
                <div className="text-sm text-muted-foreground">
                  <div><span className="font-medium">Authors:</span> {b.authors || "—"}</div>
                  <div><span className="font-medium">ISBN:</span> {b.isbn || "—"}</div>
                  <div><span className="font-medium">Match:</span> {b.match_source}</div>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <Button
                  variant="default"
                  className="flex-1"
                  onClick={() => navigate(`/book/${b.id}`)}
                >
                  Open
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => onDelete(b.id)}
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
