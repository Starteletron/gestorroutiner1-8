import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Camera, ScanLine } from "lucide-react";
import { BrowserMultiFormatReader } from "@zxing/browser";

interface ScannerInputProps {
  placeholder?: string;
  onScan: (code: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
}

/**
 * Campo de bipagem: leitor USB (que digita e envia Enter) + leitura por câmera.
 */
export default function ScannerInput({ placeholder, onScan, autoFocus = true, disabled }: ScannerInputProps) {
  const [value, setValue] = useState("");
  const [camOpen, setCamOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    if (autoFocus && !disabled) inputRef.current?.focus();
  }, [autoFocus, disabled]);

  useEffect(() => {
    if (!camOpen) {
      controlsRef.current?.stop?.();
      controlsRef.current = null;
      return;
    }
    let cancelled = false;
    const reader = new BrowserMultiFormatReader();
    reader
      .decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
        if (cancelled || !result) return;
        const text = result.getText();
        if (!text) return;
        cancelled = true;
        controlsRef.current?.stop?.();
        setCamOpen(false);
        onScan(text.trim());
      })
      .then((controls) => {
        controlsRef.current = controls;
        if (cancelled) controls.stop();
      })
      .catch(() => setCamOpen(false));

    return () => {
      cancelled = true;
      controlsRef.current?.stop?.();
      controlsRef.current = null;
    };
  }, [camOpen, onScan]);

  const submit = () => {
    const code = value.trim();
    if (!code) return;
    setValue("");
    onScan(code);
    inputRef.current?.focus();
  };

  return (
    <>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <ScanLine className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={value}
            disabled={disabled}
            placeholder={placeholder || "Bipe ou digite o código"}
            className="pl-9 font-mono"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            onBlur={() => {
              if (!autoFocus || camOpen || disabled) return;
              setTimeout(() => {
                const active = document.activeElement;
                if (!active || active === document.body) inputRef.current?.focus();
              }, 150);
            }}
          />
        </div>
        <Button type="button" variant="outline" disabled={disabled} onClick={() => setCamOpen(true)}>
          <Camera className="h-4 w-4" />
        </Button>
        <Button type="button" disabled={disabled} onClick={submit}>
          Confirmar
        </Button>
      </div>

      <Dialog open={camOpen} onOpenChange={setCamOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Leitura pela câmera</DialogTitle>
          </DialogHeader>
          <div className="overflow-hidden rounded-lg border bg-black">
            <video ref={videoRef} className="h-64 w-full object-cover" muted playsInline />
          </div>
          <p className="text-xs text-muted-foreground">Aponte a câmera para o código de barras da etiqueta.</p>
        </DialogContent>
      </Dialog>
    </>
  );
}
