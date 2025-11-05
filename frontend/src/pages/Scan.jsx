import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { X, Play, RotateCcw, Camera as CameraIcon, Upload as UploadIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { uploadPhoto } from "../api/upload";

export default function Scan() {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [msg, setMsg] = useState("Initializing camera…");
  const [needsUserPlay, setNeedsUserPlay] = useState(false);
  const [streamError, setStreamError] = useState("");
  const [hasVideoDims, setHasVideoDims] = useState(false);

  // Review state
  const [mode, setMode] = useState("preview"); // "preview" | "review"
  const [capturedUrl, setCapturedUrl] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Inline 422 guidance
  const [uploadErrorCode, setUploadErrorCode] = useState("");
  const [uploadErrorTip, setUploadErrorTip] = useState("");

  useEffect(() => {
    startCamera();
    return stopCamera; // cleanup on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      streamRef.current = stream;

      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        v.setAttribute("playsinline", "true"); // iOS
        v.muted = true;                        // iOS
        v.onloadedmetadata = async () => {
          try {
            await v.play();
            setNeedsUserPlay(false);
            setMsg("Camera ready.");
            setTimeout(() => setHasVideoDims(v.videoWidth > 0 && v.videoHeight > 0), 300);
          } catch {
            setNeedsUserPlay(true); // autoplay blocked
            setMsg("Tap ▶ to start preview.");
          }
        };
      }
    } catch (e) {
      console.error(e);
      setStreamError("Camera permission denied or not available.");
      setMsg("Unable to start camera.");
    }
  }

  function stopCamera() {
    const v = videoRef.current;
    if (v) v.srcObject = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  async function tapToStart() {
    const v = videoRef.current;
    if (!v) return;
    try {
      await v.play();
      setNeedsUserPlay(false);
      setMsg("Camera ready.");
      setTimeout(() => setHasVideoDims(v.videoWidth > 0 && v.videoHeight > 0), 300);
    } catch {
      setMsg("Tap again to start preview.");
    }
  }

  function restartCamera() {
    stopCamera();
    setHasVideoDims(false);
    setNeedsUserPlay(false);
    setStreamError("");
    setMsg("Restarting camera…");
    setMode("preview");
    setCapturedUrl(null);
    clearUploadError();
    setTimeout(startCamera, 120);
  }

  // ---------- Helpers for burst capture ----------
  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function grabSquareFrame(video, canvas) {
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const size = Math.min(w, h);
    const sx = (w - size) / 2;
    const sy = (h - size) / 2;

    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

    const imageData = ctx.getImageData(0, 0, size, size);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    return { dataUrl, imageData };
  }

  function computeSharpness(imageData) {
    const { data, width, height } = imageData;
    let sum = 0;
    let count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 1; x < width; x++) {
        const i = (y * width + x) * 4;
        const j = (y * width + (x - 1)) * 4;
        const g1 = (data[i] + data[i + 1] + data[i + 2]) / 3;
        const g0 = (data[j] + data[j + 1] + data[j + 2]) / 3;
        sum += Math.abs(g1 - g0);
        count++;
      }
    }
    for (let y = 1; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const j = ((y - 1) * width + x) * 4;
        const g1 = (data[i] + data[i + 1] + data[i + 2]) / 3;
        const g0 = (data[j] + data[j + 1] + data[j + 2]) / 3;
        sum += Math.abs(g1 - g0);
        count++;
      }
    }
    return sum / Math.max(1, count);
  }

  async function captureBurst(video, canvas) {
    const frames = [];
    for (let k = 0; k < 3; k++) {
      frames.push(grabSquareFrame(video, canvas));
      await sleep(120);
    }
    const scored = frames.map((f, idx) => ({
      idx,
      score: computeSharpness(f.imageData),
      dataUrl: f.dataUrl,
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored[0];
  }

  // ---------- Capture → Review ----------
  async function captureFrame() {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;

    if (v.paused) {
      try { await v.play(); } catch {}
    }

    const best = await captureBurst(v, c);
    setCapturedUrl(best.dataUrl);
    setMode("review");
    setMsg("Review your capture. Retake if unclear.");
    stopCamera(); // free cam while reviewing
    clearUploadError();
  }

  async function uploadCapture() {
    if (!capturedUrl) return;
    setUploading(true);
    setMsg("Uploading…");
    clearUploadError();

    try {
      const res = await fetch(capturedUrl);
      const blob = await res.blob();
      const result = await uploadPhoto(blob); // POST /api/photo-upload

      setMsg(`Saved: ${result?.title || "Untitled"} (ISBN: ${result?.isbn || "—"})`);
      // navigate(`/book/${result.id}`); // optional
    } catch (e) {
      // Map known 422s into inline guidance
      if (e && e.status === 422) {
        if (e.error === "not_front_cover") {
          setUploadErrorCode("not_front_cover");
          setUploadErrorTip("Please capture the front cover only. Back/inner pages aren’t accepted.");
          setMsg(e.reason || "Not a front cover.");
        } else if (e.error === "image_blurry") {
          setUploadErrorCode("image_blurry");
          setUploadErrorTip("Text looks blurry. Hold steady, fill the frame, and avoid glare. Retake the photo.");
          setMsg(e.reason || "Image is blurry.");
        } else {
          setUploadErrorCode("422");
          setUploadErrorTip(e.reason || "Upload rejected. Please retake and try again.");
          setMsg(e.reason || "Upload rejected.");
        }
      } else {
        setUploadErrorCode("error");
        setUploadErrorTip("Upload failed. Check connection and try again.");
        setMsg((e && e.reason) || "Upload failed.");
      }
    } finally {
      setUploading(false);
    }
  }

  function retake() {
    setCapturedUrl(null);
    setMode("preview");
    setMsg("Camera ready.");
    clearUploadError();
    startCamera(); // reopen
  }

  function clearUploadError() {
    setUploadErrorCode("");
    setUploadErrorTip("");
  }

  // Inline sizing so the square is ALWAYS visible
  const squareStyle = {
    width: "16rem",
    height: "16rem",
    margin: "0 auto",
    position: "relative",
    overflow: "hidden",
    borderRadius: "1rem",
    background: "#000",
  };

  const frameStyle = {
    position: "absolute",
    inset: "0.5rem",
    borderRadius: "0.9rem",
    border: "2px solid rgba(255,255,255,0.7)",
    pointerEvents: "none",
  };

  const overlayCenterStyle = {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#fff",
    background: "rgba(0,0,0,0.5)",
    fontSize: 14,
    fontWeight: 600,
    textAlign: "center",
    padding: "0 0.75rem",
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-xl px-4 py-6">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-foreground">Scan Cover</h1>
          <Button variant="outline" onClick={() => navigate("/")}>
            <X className="w-4 h-4 mr-2" /> Close
          </Button>
        </div>

        <Card className="p-4">
          {/* Preview / Review square */}
          <div style={squareStyle}>
            {mode === "preview" ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
                  aria-label="Camera preview"
                />
                {needsUserPlay && (
                  <button type="button" onClick={tapToStart} style={overlayCenterStyle} title="Tap to start">
                    <Play className="w-5 h-5" style={{ marginRight: 6 }} /> Tap to start
                  </button>
                )}
                {!needsUserPlay && !hasVideoDims && !streamError && (
                  <div style={overlayCenterStyle}>Starting camera…</div>
                )}
              </>
            ) : capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Captured"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : null}

            <div style={frameStyle} />
          </div>

          {/* hidden canvas for capture */}
          <canvas ref={canvasRef} className="hidden" />

          {/* Controls */}
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            {mode === "preview" ? (
              <>
                <Button onClick={captureFrame} disabled={needsUserPlay || !!streamError}>
                  <CameraIcon className="w-4 h-4 mr-2" />
                  {needsUserPlay ? "Tap ▶ first" : "Capture (burst)"}
                </Button>
                <Button variant="outline" onClick={restartCamera}>
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Restart camera
                </Button>
                <Button variant="outline" onClick={() => navigate("/")}>
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={retake}>
                  Retake
                </Button>
                <Button onClick={uploadCapture} disabled={uploading}>
                  <UploadIcon className="w-4 h-4 mr-2" />
                  {uploading ? "Uploading…" : "Upload"}
                </Button>
                <Button variant="outline" onClick={() => navigate("/")}>
                  Cancel
                </Button>
              </>
            )}
          </div>

          {/* Status + 422 guidance */}
          <div className="mt-3 text-center text-sm">
            {uploadErrorCode && (
              <div className="mx-auto mb-2 max-w-md rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-800">
                <strong>
                  {uploadErrorCode === "not_front_cover" && "Front cover required"}
                  {uploadErrorCode === "image_blurry" && "Image is blurry"}
                  {uploadErrorCode !== "not_front_cover" &&
                    uploadErrorCode !== "image_blurry" &&
                    "Upload rejected"}
                </strong>
                <div className="mt-1">{uploadErrorTip}</div>
              </div>
            )}

            <div className="text-foreground">{msg}</div>
            {streamError && <div className="text-red-600 mt-1">{streamError}</div>}
            <div className="text-muted-foreground mt-2">
              {mode === "preview"
                ? "Align the front cover in the square and tap Capture."
                : "If unclear, Retake before uploading."}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
