import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Camera, X, Loader2, Check, Volume2, Zap } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface BarcodeScannerProps {
  onScan: (barcode: string) => void;
  continuousMode?: boolean;
}

const BarcodeScanner = ({ onScan, continuousMode = true }: BarcodeScannerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [scannedCount, setScannedCount] = useState(0);
  const [scanHistory, setScanHistory] = useState<{code: string; count: number}[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isScanningRef = useRef(false);
  const scanCooldownRef = useRef(false);
  const lastScanTimeRef = useRef(0);
  const consecutiveSameCodeRef = useRef({ code: "", count: 0 });
  const { toast } = useToast();

  // Keep refs in sync with state
  useEffect(() => {
    isScanningRef.current = isScanning;
  }, [isScanning]);

  // Play a beep sound when scanning
  const playBeep = useCallback(() => {
    try {
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = 1200;
      oscillator.type = "sine";
      gainNode.gain.value = 0.4;
      
      oscillator.start();
      setTimeout(() => {
        oscillator.stop();
        audioContext.close();
      }, 80);
    } catch (e) {
      // Audio not supported, silently fail
    }
  }, []);

  const handleSuccessfulScan = useCallback((barcode: string) => {
    const now = Date.now();
    
    // Prevent too rapid scans (minimum 800ms between scans)
    if (now - lastScanTimeRef.current < 800) {
      return;
    }
    
    // Allow same code to be scanned again after cooldown
    // Only block if scanning the EXACT same code within cooldown period
    if (scanCooldownRef.current && consecutiveSameCodeRef.current.code === barcode) {
      return;
    }
    
    lastScanTimeRef.current = now;
    scanCooldownRef.current = true;
    
    // Track consecutive same codes
    if (consecutiveSameCodeRef.current.code === barcode) {
      consecutiveSameCodeRef.current.count++;
    } else {
      consecutiveSameCodeRef.current = { code: barcode, count: 1 };
    }
    
    // Visual and audio feedback
    playBeep();
    setLastScanned(barcode);
    setScannedCount(prev => prev + 1);
    setScanHistory(prev => {
      const existingIndex = prev.findIndex(item => item.code === barcode);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = { ...updated[existingIndex], count: updated[existingIndex].count + 1 };
        return updated;
      }
      return [...prev, { code: barcode, count: 1 }];
    });
    
    // Call the onScan callback
    onScan(barcode);
    
    // Reset cooldown after 1 second - but keep allowing different codes
    setTimeout(() => {
      scanCooldownRef.current = false;
      setLastScanned(null);
    }, 1000);
  }, [onScan, playBeep]);

  const startScanner = async () => {
    setError(null);
    setIsScanning(true);
    setScannedCount(0);
    setLastScanned(null);
    setScanHistory([]);
    consecutiveSameCodeRef.current = { code: "", count: 0 };

    try {
      // Request higher resolution for better barcode detection
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          frameRate: { ideal: 30, min: 15 },
          // Advanced constraints for better focus
          advanced: [
            { focusMode: "continuous" } as any,
            { exposureMode: "continuous" } as any,
            { whiteBalanceMode: "continuous" } as any,
          ],
        },
      });
      streamRef.current = stream;

      // Try to enable torch/flash for better lighting if available
      const videoTrack = stream.getVideoTracks()[0];
      const capabilities = videoTrack.getCapabilities?.() as any;
      if (capabilities?.torch) {
        try {
          await videoTrack.applyConstraints({
            advanced: [{ torch: true }] as any,
          });
        } catch (e) {
          // Torch not available or failed
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        
        // Small delay to ensure video is ready
        setTimeout(() => {
          scanForBarcode();
        }, 300);
      }
    } catch (err) {
      console.error("Camera error:", err);
      setError("Não foi possível acessar a câmera. Verifique as permissões.");
      setIsScanning(false);
    }
  };

  const stopScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsScanning(false);
  };

  const scanForBarcode = async () => {
    if (!videoRef.current || !isScanningRef.current) return;

    // Check if BarcodeDetector is available (native API)
    if ("BarcodeDetector" in window) {
      try {
        // @ts-ignore - BarcodeDetector is not in TypeScript types yet
        const barcodeDetector = new window.BarcodeDetector({
          formats: [
            "ean_13", 
            "ean_8", 
            "code_128", 
            "code_39", 
            "code_93",
            "codabar",
            "itf",
            "upc_a", 
            "upc_e",
            "qr_code",
            "data_matrix",
          ],
        });

        const detectBarcodes = async () => {
          if (!videoRef.current || !streamRef.current || !isScanningRef.current) return;

          try {
            // Use canvas for better image quality capture
            if (canvasRef.current && videoRef.current.readyState === 4) {
              const canvas = canvasRef.current;
              const ctx = canvas.getContext("2d");
              
              if (ctx) {
                canvas.width = videoRef.current.videoWidth;
                canvas.height = videoRef.current.videoHeight;
                ctx.drawImage(videoRef.current, 0, 0);
                
                // Apply image processing for better detection
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const data = imageData.data;
                
                // Increase contrast
                for (let i = 0; i < data.length; i += 4) {
                  const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
                  const contrast = 1.3;
                  const newVal = Math.min(255, Math.max(0, ((avg - 128) * contrast) + 128));
                  data[i] = newVal;
                  data[i + 1] = newVal;
                  data[i + 2] = newVal;
                }
                ctx.putImageData(imageData, 0, 0);
                
                const barcodes = await barcodeDetector.detect(canvas);
                if (barcodes.length > 0) {
                  // Get the barcode with highest confidence (largest bounding box)
                  const sortedBarcodes = barcodes.sort((a: any, b: any) => {
                    const areaA = a.boundingBox.width * a.boundingBox.height;
                    const areaB = b.boundingBox.width * b.boundingBox.height;
                    return areaB - areaA;
                  });
                  
                  const barcode = sortedBarcodes[0].rawValue;
                  if (barcode && barcode.length >= 4) {
                    handleSuccessfulScan(barcode);
                  }
                }
              }
            } else {
              // Fallback to direct video detection
              const barcodes = await barcodeDetector.detect(videoRef.current);
              if (barcodes.length > 0) {
                const barcode = barcodes[0].rawValue;
                if (barcode && barcode.length >= 4) {
                  handleSuccessfulScan(barcode);
                }
              }
            }
          } catch (err) {
            // Silently continue on detection errors
          }

          // Continue scanning in continuous mode with optimized interval
          if (streamRef.current && isScanningRef.current) {
            requestAnimationFrame(detectBarcodes);
          }
        };

        detectBarcodes();
      } catch (err) {
        console.error("BarcodeDetector error:", err);
        // Fall back to ZXing
        startZXingScan();
      }
    } else {
      // Fallback: use @zxing/browser
      startZXingScan();
    }
  };

  const startZXingScan = async () => {
    const continuousScan = async () => {
      if (!isScanningRef.current || !streamRef.current) return;
      
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const codeReader = new BrowserMultiFormatReader();
        
        // Configure hints for better detection
        const hints = new Map();
        hints.set(2, true); // TRY_HARDER
        
        if (videoRef.current && streamRef.current) {
          const result = await codeReader.decodeOnceFromVideoElement(videoRef.current);
          if (result) {
            const barcode = result.getText();
            if (barcode && barcode.length >= 4) {
              handleSuccessfulScan(barcode);
            }
          }
        }
      } catch (err: any) {
        if (err?.name !== "NotFoundException") {
          // Only log non-NotFound errors
        }
      }
      
      // Keep scanning with shorter interval for better responsiveness
      if (streamRef.current && isScanningRef.current) {
        setTimeout(continuousScan, 150);
      }
    };
    
    continuousScan();
  };

  const handleClose = () => {
    stopScanner();
    setIsOpen(false);
    setError(null);
    setLastScanned(null);
    setScannedCount(0);
    setScanHistory([]);
  };

  const handleOpen = () => {
    setIsOpen(true);
  };

  useEffect(() => {
    if (isOpen) {
      startScanner();
    }
    return () => {
      stopScanner();
    };
  }, [isOpen]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={handleOpen}
        title="Escanear código de barras"
      >
        <Camera className="h-4 w-4" />
      </Button>

      <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Camera className="h-5 w-5" />
                Escanear Códigos
              </span>
              {scannedCount > 0 && (
                <span className="text-sm font-normal bg-primary/10 text-primary px-2 py-1 rounded-full flex items-center gap-1">
                  <Zap className="h-3 w-3" />
                  {scannedCount} {scannedCount === 1 ? "item" : "itens"}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
            {/* Hidden canvas for image processing */}
            <canvas ref={canvasRef} className="hidden" />
            
            {/* Scanning guide */}
            {isScanning && (
              <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                <div className={`w-72 h-28 border-2 rounded-lg transition-all duration-200 ${
                  lastScanned 
                    ? "border-green-500 bg-green-500/30 scale-105" 
                    : "border-primary border-dashed animate-pulse"
                }`}>
                  {/* Corner markers for better visual guidance */}
                  <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-primary rounded-tl" />
                  <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-primary rounded-tr" />
                  <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-primary rounded-bl" />
                  <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-primary rounded-br" />
                </div>
              </div>
            )}

            {/* Success flash overlay */}
            {lastScanned && (
              <div className="absolute inset-0 bg-green-500/30 z-20 pointer-events-none transition-opacity duration-300" />
            )}

            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
              autoPlay
            />

            {!isScanning && !error && (
              <div className="absolute inset-0 flex items-center justify-center bg-muted">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            )}

            {error && (
              <div className="absolute inset-0 flex items-center justify-center bg-muted p-4">
                <p className="text-sm text-destructive text-center">{error}</p>
              </div>
            )}
          </div>

          {/* Last scanned feedback */}
          {lastScanned && (
            <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-lg animate-in fade-in slide-in-from-bottom-2 duration-200">
              <Check className="h-5 w-5 text-green-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-green-700">Produto adicionado!</p>
                <p className="text-xs text-green-600 font-mono truncate">{lastScanned}</p>
              </div>
            </div>
          )}

          {/* Scan history - show last 5 scans with counts */}
          {scanHistory.length > 0 && (
            <div className="text-xs text-muted-foreground">
              <p className="mb-1">Produtos escaneados:</p>
              <div className="flex flex-wrap gap-1">
                {scanHistory.slice(-5).reverse().map((item, idx) => (
                  <span key={idx} className="bg-muted px-2 py-0.5 rounded font-mono flex items-center gap-1">
                    {item.code}
                    {item.count > 1 && (
                      <span className="bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full text-[10px] font-bold">
                        x{item.count}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm text-muted-foreground text-center">
              Posicione o código de barras dentro da área marcada. Pode escanear o mesmo produto várias vezes.
            </p>
            
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Volume2 className="h-3 w-3" />
              <span>Um bip será tocado a cada leitura</span>
            </div>
          </div>

          <Button variant="default" onClick={handleClose} className="w-full">
            <Check className="h-4 w-4 mr-2" />
            Concluir ({scannedCount} {scannedCount === 1 ? "item" : "itens"})
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default BarcodeScanner;
