import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, Upload, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { uploadPhoto } from "../api/upload";

export default function Home() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [uploadState, setUploadState] = useState({ loading: false, message: "" });

  async function handleUpload(fileOrBlob) {
    if (!fileOrBlob) return;
    try {
      setUploadState({ loading: true, message: "Uploading..." });
      const result = await uploadPhoto(fileOrBlob);
      setUploadState({
        loading: false,
        message: `Saved: ${result?.title || "Untitled"} (ISBN: ${result?.isbn || "—"})`,
      });
      // navigate(`/book/${result.id}`); // optional
    } catch (e) {
      const reason = e?.reason || "Something went wrong. Please try again.";
      setUploadState({ loading: false, message: reason });
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-20">
        <div className="text-center">
          <BookOpen className="w-16 h-16 mx-auto mb-4 text-primary" />
          <h1 className="text-4xl font-bold mb-4 text-foreground">BookSnap</h1>
          <p className="text-xl mb-8 text-muted-foreground">Your Personal Library Assistant</p>

          <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* Camera Scan -> new small page */}
            <Card className="p-8 text-center">
              <Camera className="w-12 h-12 mx-auto mb-4 text-primary" />
              <h3 className="text-xl font-bold mb-4">Camera Scan</h3>
              <p className="text-muted-foreground mb-6">Scan book covers with your camera</p>
              <Button size="lg" className="w-full" onClick={() => navigate("/scan")}>
                <Camera className="w-5 h-5 mr-2" />
                Start Scanning
              </Button>
            </Card>

            {/* Upload Image */}
            <Card className="p-8 text-center">
              <Upload className="w-12 h-12 mx-auto mb-4 text-primary" />
              <h3 className="text-xl font-bold mb-4">Upload Image</h3>
              <p className="text-muted-foreground mb-6">Upload an existing photo</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUpload(f);
                  e.target.value = "";
                }}
              />
              <Button
                size="lg"
                variant="outline"
                className="w-full"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadState.loading}
              >
                <Upload className="w-5 h-5 mr-2" />
                {uploadState.loading ? "Uploading..." : "Choose File"}
              </Button>
              {uploadState.message && (
                <div className="mt-3 text-sm text-foreground">{uploadState.message}</div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
