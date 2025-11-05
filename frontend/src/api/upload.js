const BASE = import.meta.env.VITE_API_BASE;

// src/api/upload.js
export async function uploadPhoto(fileOrBlob) {
  const base = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

  const isFile =
    typeof File !== "undefined" && fileOrBlob instanceof File;

  let res;
  if (isFile) {
    const fd = new FormData();
    fd.append("photo", fileOrBlob);
    res = await fetch(`${base}/photo-upload`, { method: "POST", body: fd });
  } else {
    res = await fetch(`${base}/photo-upload`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: fileOrBlob,
    });
  }

  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { /* keep text */ }

  if (!res.ok) {
    // Normalize error shape so callers can branch on status + error code
    const err = {
      status: res.status,
      ...(data && typeof data === "object" ? data : { reason: text || "Upload failed." }),
    };
    throw err;
  }
  return data;
}

