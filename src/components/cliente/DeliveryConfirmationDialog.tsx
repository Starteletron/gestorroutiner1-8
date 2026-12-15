import { useState, useRef, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { Camera, X, Pencil, ImagePlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface DeliveryConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (data: DeliveryConfirmationData) => void;
  isDark: boolean;
  loading?: boolean;
  orderProducts?: { name: string; quantity: number; id?: string }[];
}

export interface DeliveryConfirmationData {
  recebedor_nome: string;
  recebedor_cpf: string;
  quantidade: number;
  foto_url: string;
  assinatura_url: string;
  data_hora: string;
  observacao: string;
  garantia_inicio: string;
  garantia_prazo_meses: number;
  garantia_fim: string;
  garantia_origem: string;
  produto_nome: string;
}

const DeliveryConfirmationDialog = ({
  open,
  onOpenChange,
  onConfirm,
  isDark,
  loading,
  orderProducts,
}: DeliveryConfirmationDialogProps) => {
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [observacao, setObservacao] = useState("");
  const [fotos, setFotos] = useState<{ file: File; preview: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState("");
  const [showWebcam, setShowWebcam] = useState(false);
  const [dataHoraEntrega, setDataHoraEntrega] = useState(() => new Date().toISOString().slice(0, 16));

  // Warranty fields
  const [garantiaOrigem, setGarantiaOrigem] = useState("entrega");
  const [garantiaInicio, setGarantiaInicio] = useState("");
  const [garantiaPrazo, setGarantiaPrazo] = useState(12);

  // Signature canvas
  const signatureCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);

  // Camera refs
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const inputCls = cn("mt-1", isDark ? "bg-[#111111] border-white/10 text-white" : "");
  const labelCls = cn("text-sm font-medium", isDark ? "text-slate-300" : "text-foreground");

  const formatCpf = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  };

  const addPhoto = (file: File) => {
    setFotos(prev => [...prev, { file, preview: URL.createObjectURL(file) }]);
  };

  const removePhoto = (index: number) => {
    setFotos(prev => {
      const updated = [...prev];
      URL.revokeObjectURL(updated[index].preview);
      updated.splice(index, 1);
      return updated;
    });
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) addPhoto(file);
    if (e.target) e.target.value = "";
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setShowWebcam(false);
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setShowWebcam(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 100);
    } catch {
      toast.error("Não foi possível acessar a câmera. Verifique as permissões do navegador.");
    }
  }, []);

  const capturePhoto = useCallback(() => {
    const video = videoRef.current;
    const canvas = captureCanvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" });
        addPhoto(file);
        stopCamera();
      }
    }, "image/jpeg", 0.85);
  }, [stopCamera]);

  // Signature drawing
  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      return { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const ctx = signatureCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    setIsDrawing(true);
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawing) return;
    const ctx = signatureCanvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pos = getPos(e);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = isDark ? "#fff" : "#000";
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setHasSignature(true);
  };

  const stopDraw = () => setIsDrawing(false);

  const clearSignature = () => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const uploadFile = async (file: File | Blob, path: string) => {
    const { data, error } = await supabase.storage.from("damage-photos").upload(path, file, { upsert: true });
    if (error) throw error;
    const { data: urlData } = supabase.storage.from("damage-photos").getPublicUrl(data.path);
    return urlData.publicUrl;
  };

  const calcGarantiaFim = (inicio: string, meses: number) => {
    if (!inicio) return "";
    const d = new Date(inicio);
    d.setMonth(d.getMonth() + meses);
    return d.toISOString().split("T")[0];
  };

  const handleSubmit = async () => {
    if (!nome.trim()) { toast.error("Informe o nome de quem recebeu"); return; }
    if (!selectedProduct && orderProducts && orderProducts.length > 1) { toast.error("Selecione o produto entregue"); return; }
    if (fotos.length === 0) { toast.error("Pelo menos uma foto do produto é obrigatória"); return; }
    if (!hasSignature) { toast.error("A assinatura de quem recebeu é obrigatória"); return; }
    
    const cpfClean = cpf.replace(/\D/g, "");
    if (!cpfClean && !observacao.trim()) {
      toast.error("Se o CPF não for informado, o campo observação é obrigatório");
      return;
    }

    const inicioDate = garantiaOrigem === "entrega" ? new Date().toISOString().split("T")[0] : garantiaInicio;
    if (garantiaOrigem === "fabrica" && !garantiaInicio) {
      toast.error("Informe a data de início da garantia definida pela fábrica");
      return;
    }

    setUploading(true);
    try {
      const ts = Date.now();

      // Upload all photos
      const urls: string[] = [];
      for (const foto of fotos) {
        const ext = foto.file.name.split(".").pop();
        const url = await uploadFile(foto.file, `entrega/${ts}-${Math.random().toString(36).slice(2, 6)}.${ext}`);
        urls.push(url);
      }
      const fotoUrl = urls.length === 1 ? urls[0] : JSON.stringify(urls);

      const canvas = signatureCanvasRef.current!;
      const signatureBlob = await new Promise<Blob>((resolve) => {
        canvas.toBlob((blob) => resolve(blob!), "image/png");
      });
      const assinaturaUrl = await uploadFile(signatureBlob, `entrega/${ts}-assinatura.png`);

      const produtoNome = orderProducts && orderProducts.length === 1
        ? orderProducts[0].name
        : selectedProduct || "Produto";

      onConfirm({
        recebedor_nome: nome.trim(),
        recebedor_cpf: cpfClean || "",
        quantidade,
        foto_url: fotoUrl,
        assinatura_url: assinaturaUrl,
        data_hora: new Date(dataHoraEntrega).toISOString(),
        observacao: observacao.trim(),
        garantia_inicio: inicioDate,
        garantia_prazo_meses: garantiaPrazo,
        garantia_fim: calcGarantiaFim(inicioDate, garantiaPrazo),
        garantia_origem: garantiaOrigem,
        produto_nome: produtoNome,
      });

      // Reset form
      setNome(""); setCpf(""); setQuantidade(1); setObservacao("");
      fotos.forEach(f => URL.revokeObjectURL(f.preview));
      setFotos([]); setSelectedProduct("");
      setDataHoraEntrega(new Date().toISOString().slice(0, 16));
      setGarantiaOrigem("entrega"); setGarantiaInicio(""); setGarantiaPrazo(12);
      clearSignature();
    } catch (err: any) {
      toast.error("Erro ao enviar: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const isProcessing = uploading || loading;

  const btnCls = cn(
    "flex flex-col items-center justify-center h-20 w-20 border-2 border-dashed rounded-lg cursor-pointer transition-colors shrink-0",
    isDark ? "border-white/20 hover:border-white/40" : "border-muted-foreground/30 hover:border-muted-foreground/50"
  );
  const iconCls = cn("h-5 w-5 mb-0.5", isDark ? "text-slate-400" : "text-muted-foreground");
  const txtCls = cn("text-[10px] text-center leading-tight", isDark ? "text-slate-400" : "text-muted-foreground");

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!isProcessing) { stopCamera(); onOpenChange(v); } }}>
      <DialogContent className={cn("max-w-md max-h-[90vh] overflow-y-auto", isDark ? "bg-[#0d1a2d] border-white/10" : "")}>
        <DialogHeader>
          <DialogTitle className={isDark ? "text-white" : ""}>Confirmar Entrega</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          {/* Produto */}
          {orderProducts && orderProducts.length > 1 ? (
            <div>
              <Label className={labelCls}>Produto *</Label>
              <Select value={selectedProduct} onValueChange={setSelectedProduct}>
                <SelectTrigger className={cn("mt-1", isDark ? "bg-[#111111] border-white/10 text-white" : "")}>
                  <SelectValue placeholder="Selecione o produto" />
                </SelectTrigger>
                <SelectContent className={isDark ? "bg-[#0d1a2d] border-white/10" : ""}>
                  {orderProducts.map((p, i) => (
                    <SelectItem key={i} value={p.name}>
                      {p.name} (Qtd: {p.quantity})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : orderProducts && orderProducts.length === 1 ? (
            <div className={cn("rounded-lg p-3 text-sm", isDark ? "bg-[#111111]" : "bg-muted")}>
              <span className={cn("font-medium", isDark ? "text-white" : "")}>Produto: </span>
              <span className={isDark ? "text-slate-300" : "text-muted-foreground"}>
                {orderProducts[0].name} — Qtd: {orderProducts[0].quantity}
              </span>
            </div>
          ) : null}

          {/* Quantidade entregue */}
          <div>
            <Label className={labelCls}>Quantidade entregue *</Label>
            <Input
              type="number"
              min={1}
              value={quantidade}
              onChange={(e) => setQuantidade(Number(e.target.value))}
              className={inputCls}
            />
          </div>

          {/* Data e hora da entrega */}
          <div>
            <Label className={labelCls}>Data e hora da entrega *</Label>
            <Input
              type="datetime-local"
              value={dataHoraEntrega}
              onChange={(e) => setDataHoraEntrega(e.target.value)}
              className={inputCls}
            />
          </div>

          {/* Nome recebedor */}
          <div>
            <Label className={labelCls}>Nome de quem recebeu *</Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo" className={inputCls} />
          </div>

          {/* CPF */}
          <div>
            <Label className={labelCls}>CPF</Label>
            <Input
              value={cpf}
              onChange={(e) => setCpf(formatCpf(e.target.value))}
              placeholder="000.000.000-00"
              className={inputCls}
            />
            <p className={cn("text-[10px] mt-0.5", isDark ? "text-slate-400" : "text-muted-foreground")}>
              Se não informado, o campo observação será obrigatório
            </p>
          </div>

          {/* Observação */}
          <div>
            <Label className={labelCls}>
              Observação {!cpf.replace(/\D/g, "") ? "*" : ""}
            </Label>
            <Textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder={!cpf.replace(/\D/g, "") ? "Ex: Cliente não quis informar CPF" : "Observações adicionais"}
              className={cn("mt-1 min-h-[60px]", isDark ? "bg-[#111111] border-white/10 text-white" : "")}
            />
          </div>

          {/* Fotos do produto */}
          <div>
            <Label className={labelCls}>Fotos do produto entregue * ({fotos.length})</Label>
            <div className="mt-1 space-y-2">
              {showWebcam && (
                <div className="space-y-2">
                  <div className="relative rounded-lg overflow-hidden border border-border">
                    <video ref={videoRef} autoPlay playsInline muted className="w-full h-48 object-cover bg-black" />
                  </div>
                  <canvas ref={captureCanvasRef} className="hidden" />
                  <div className="flex gap-2">
                    <Button type="button" onClick={capturePhoto}
                      className={cn("flex-1", isDark ? "bg-green-700 hover:bg-green-600 text-white" : "bg-green-600 hover:bg-green-700 text-white")}>
                      <Camera className="h-4 w-4 mr-2" /> Capturar
                    </Button>
                    <Button type="button" variant="outline" onClick={stopCamera}
                      className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex gap-2 flex-wrap">
                {fotos.map((foto, idx) => (
                  <div key={idx} className="relative">
                    <img src={foto.preview} alt={`Foto ${idx + 1}`} className="w-20 h-20 object-cover rounded-lg border" />
                    <button type="button" onClick={() => removePhoto(idx)}
                      className="absolute -top-2 -right-2 bg-destructive text-white rounded-full p-0.5">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {!showWebcam && (
                  <>
                    <input ref={galleryInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
                    <button type="button" onClick={startCamera} className={btnCls}>
                      <Camera className={iconCls} />
                      <span className={txtCls}>Tirar foto</span>
                    </button>
                    <button type="button" onClick={() => galleryInputRef.current?.click()} className={btnCls}>
                      <ImagePlus className={iconCls} />
                      <span className={txtCls}>Galeria</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Assinatura */}
          <div>
            <div className="flex items-center justify-between">
              <Label className={labelCls}>Assinatura de quem recebeu *</Label>
              {hasSignature && (
                <button type="button" onClick={clearSignature} className={cn("text-xs flex items-center gap-1", isDark ? "text-slate-400" : "text-muted-foreground")}>
                  <X className="h-3 w-3" /> Limpar
                </button>
              )}
            </div>
            <div className={cn("mt-1 rounded-lg border-2 overflow-hidden", isDark ? "border-white/20 bg-[#111111]" : "border-muted-foreground/30 bg-white")}>
              <canvas
                ref={signatureCanvasRef}
                width={340}
                height={120}
                className="w-full touch-none cursor-crosshair"
                onMouseDown={startDraw}
                onMouseMove={draw}
                onMouseUp={stopDraw}
                onMouseLeave={stopDraw}
                onTouchStart={startDraw}
                onTouchMove={draw}
                onTouchEnd={stopDraw}
              />
            </div>
            {!hasSignature && (
              <p className={cn("text-[10px] mt-0.5 flex items-center gap-1", isDark ? "text-slate-400" : "text-muted-foreground")}>
                <Pencil className="h-2.5 w-2.5" /> Desenhe a assinatura acima
              </p>
            )}
          </div>

          {/* Garantia */}
          <div className={cn("rounded-lg p-3 space-y-3 border", isDark ? "bg-[#111111] border-white/10" : "bg-muted/50 border-border")}>
            <p className={cn("font-semibold text-sm", isDark ? "text-white" : "")}>Controle de Garantia</p>

            <div>
              <Label className={labelCls}>A garantia começa em *</Label>
              <Select value={garantiaOrigem} onValueChange={setGarantiaOrigem}>
                <SelectTrigger className={cn("mt-1", isDark ? "bg-[#0d1a2d] border-white/10 text-white" : "")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={isDark ? "bg-[#0d1a2d] border-white/10" : ""}>
                  <SelectItem value="entrega">Na entrega ao cliente</SelectItem>
                  <SelectItem value="fabrica">Na data definida pela fábrica</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {garantiaOrigem === "fabrica" && (
              <div>
                <Label className={labelCls}>Data de início da garantia *</Label>
                <Input
                  type="date"
                  value={garantiaInicio}
                  onChange={(e) => setGarantiaInicio(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}

            <div>
              <Label className={labelCls}>Prazo da garantia (meses) *</Label>
              <Input
                type="number"
                min={1}
                value={garantiaPrazo}
                onChange={(e) => setGarantiaPrazo(Number(e.target.value))}
                className={inputCls}
              />
            </div>

            <div className={cn("text-xs p-2 rounded", isDark ? "bg-[#0d1a2d] text-slate-300" : "bg-background text-muted-foreground")}>
              <span className="font-medium">Data final da garantia: </span>
              {(() => {
                const inicio = garantiaOrigem === "entrega" ? new Date().toISOString().split("T")[0] : garantiaInicio;
                if (!inicio) return "—";
                const d = new Date(inicio);
                d.setMonth(d.getMonth() + garantiaPrazo);
                return d.toLocaleDateString("pt-BR");
              })()}
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => { stopCamera(); onOpenChange(false); }}
              disabled={isProcessing}
              className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isProcessing}
              className={cn(isDark ? "bg-[#1e3a5f] hover:bg-[#264d7a] text-white" : "")}
            >
              {isProcessing ? "Enviando..." : "Confirmar Entrega"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DeliveryConfirmationDialog;
