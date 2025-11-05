import React, { useRef, useEffect, useState } from 'react';
import { Camera, RotateCcw, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';

const CameraOverlay = ({ onCapture, onClose, isOpen }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [isReady, setIsReady] = useState(false);
  const [qualityScore, setQualityScore] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [isAutoCapturing, setIsAutoCapturing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => stopCamera();
  }, [isOpen]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });
      
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          setIsReady(true);
          startQualityMonitoring();
        };
      }
    } catch (error) {
      console.error('Camera access error:', error);
      toast({
        title: "Camera Access Required",
        description: "Please allow camera access to scan books",
        variant: "destructive"
      });
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsReady(false);
  };

  const startQualityMonitoring = () => {
    const checkQuality = () => {
      if (!videoRef.current || !canvasRef.current) return;
      
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const video = videoRef.current;
      
      canvas.width = 320;
      canvas.height = 240;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const quality = calculateQuality(imageData);
      
      setQualityScore(quality.score);
      setFeedback(quality.feedback);
      
      // Auto-capture when quality is excellent
      if (quality.score >= 85 && !isAutoCapturing) {
        setIsAutoCapturing(true);
        setTimeout(() => {
          handleCapture();
          setIsAutoCapturing(false);
        }, 1000);
      }
    };

    const interval = setInterval(checkQuality, 500);
    return () => clearInterval(interval);
  };

  const calculateQuality = (imageData) => {
    const data = imageData.data;
    let sharpness = 0;
    let brightness = 0;
    let contrast = 0;
    
    // Simple sharpness calculation (Laplacian variance)
    for (let i = 0; i < data.length; i += 4) {
      const gray = (data[i] + data[i + 1] + data[i + 2]) / 3;
      brightness += gray;
      
      if (i > imageData.width * 4 && i < data.length - imageData.width * 4) {
        const diff = Math.abs(gray - (data[i - imageData.width * 4] + data[i - imageData.width * 4 + 1] + data[i - imageData.width * 4 + 2]) / 3);
        sharpness += diff;
      }
    }
    
    brightness = brightness / (data.length / 4);
    sharpness = sharpness / (data.length / 4);
    contrast = sharpness / brightness;
    
    let score = 0;
    let feedback = '';
    
    if (brightness < 50) {
      feedback = 'Too dark - find better lighting';
      score = 20;
    } else if (brightness > 200) {
      feedback = 'Too bright - avoid glare';
      score = 30;
    } else if (sharpness < 10) {
      feedback = 'Hold steady - image is blurry';
      score = 40;
    } else if (contrast < 0.3) {
      feedback = 'Move closer to the book';
      score = 60;
    } else {
      feedback = 'Perfect! Auto-capturing...';
      score = 90;
    }
    
    return { score, feedback };
  };

  const handleCapture = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const video = videoRef.current;
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);
    
    canvas.toBlob((blob) => {
      if (blob) {
        onCapture(blob);
        onClose();
      }
    }, 'image/jpeg', 0.9);
  };

  if (!isOpen) return null;

  return (
  !isOpen ? null : (
    <div className="fixed inset-0 z-[1000] bg-black/90"> {/* dim backdrop */}
      <div className="relative h-full w-full">

        {/* 1) LIVE VIDEO (lowest layer) */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover z-0"
          aria-label="Camera preview"
        />

        {/* 2) OVERLAY LAYER (non-blocking UI) */}
        <div className="absolute inset-0 z-10 pointer-events-none">
          {/* frame + tips (your existing markup) */}
          <div className="absolute inset-8 border-2 border-white/70 rounded-xl">
            <div className="absolute -top-6 left-0 right-0 text-center">
              <span className="bg-black/50 text-white px-3 py-1 rounded-full text-sm font-medium">
                Align book cover within frame
              </span>
            </div>

            {/* corners */}
            <div className="absolute -top-1 -left-1 w-8 h-8 border-l-4 border-t-4 border-accent rounded-tl-lg"></div>
            <div className="absolute -top-1 -right-1 w-8 h-8 border-r-4 border-t-4 border-accent rounded-tr-lg"></div>
            <div className="absolute -bottom-1 -left-1 w-8 h-8 border-l-4 border-b-4 border-accent rounded-bl-lg"></div>
            <div className="absolute -bottom-1 -right-1 w-8 h-8 border-r-4 border-b-4 border-accent rounded-br-lg"></div>

            {/* center crosshair */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="w-6 h-6 border-2 border-accent rounded-full bg-accent/20"></div>
            </div>
          </div>

          {/* quality HUD */}
          <div className="absolute top-8 left-8 right-8 z-20">
            <div className="bg-black/70 backdrop-blur-sm rounded-lg p-4 text-white">
              <div className="flex items-center gap-3 mb-2">
                {qualityScore >= 80 ? (
                  <CheckCircle className="w-5 h-5 text-green-500" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-yellow-400" />
                )}
                <span className="font-medium">Quality: {qualityScore}%</span>
              </div>
              <div className="w-full bg-white/20 rounded-full h-2 mb-2">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    qualityScore >= 80 ? 'bg-green-500' :
                    qualityScore >= 60 ? 'bg-yellow-400' : 'bg-red-500'
                  }`}
                  style={{ width: `${qualityScore}%` }}
                />
              </div>
              <p className="text-sm opacity-90">{feedback}</p>
            </div>
          </div>

          {/* tips */}
          <div className="absolute bottom-32 left-8 right-8 z-20">
            <div className="bg-black/70 backdrop-blur-sm rounded-lg p-4 text-white">
              <h3 className="font-semibold mb-2">📸 Scanning Tips</h3>
              <ul className="text-sm space-y-1 opacity-90">
                <li>• Fill the frame with the book cover</li>
                <li>• Avoid glare and shadows</li>
                <li>• Hold steady for best results</li>
                <li>• Auto-capture when quality is perfect</li>
              </ul>
            </div>
          </div>
        </div>

        {/* 3) CONTROLS (highest, clickable) */}
        <div className="absolute top-4 right-4 z-30 pointer-events-auto">
          <Button variant="outline" onClick={onClose} className="text-white border-white/30 hover:bg-white/20">
            Close
          </Button>
        </div>

        <div className="absolute bottom-8 left-0 right-0 z-30 pointer-events-auto">
          <div className="flex justify-center items-center gap-6">
            <Button
              variant="outline"
              size="lg"
              onClick={onClose}
              className="text-white border-white/30 hover:bg-white/20"
            >
              Cancel
            </Button>

            <Button
              size="lg"
              onClick={handleCapture}
              disabled={!isReady}
              className={`w-20 h-20 rounded-full transition-all duration-300 ${
                isAutoCapturing ? 'bg-green-500 scale-110' : 'bg-blue-500 hover:bg-blue-600'
              }`}
              title="Capture"
            >
              <Camera className="w-8 h-8 text-white" />
            </Button>

            <Button
              variant="outline"
              size="lg"
              onClick={() => { stopCamera(); setTimeout(startCamera, 120); }}
              className="text-white border-white/30 hover:bg-white/20"
              title="Restart camera"
            >
              <RotateCcw className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* hidden canvas for analysis/capture */}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  )
);
};

export default CameraOverlay;