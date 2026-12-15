import { useState, useRef, useCallback, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { Camera, X, ImagePlus, Pencil, UserCircle, Package, User, Clock, ImageIcon, FileSignature, MessageSquare, CheckCircle2, AlertCircle, ClipboardCheck, Car, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface PickupAuthorizationPrefill {
  recebedor_nome?: string | null;
  recebedor_cpf?: string | null;
  recebedor_rg?: string | null;
  veiculo_placa?: string | null;
  veiculo_modelo?: string | null;
  veiculo_cor?: string | null;
  termo_url?: string | null;
}

export interface DispatchConfirmationData {
  retirado_por: string;
  retirado_cpf: string;
  produto_nome: string;
  quantidade: number;
  data_hora_retirada: string;
  foto_url: string | null;
  assinatura_url: string | null;
  selfie_url: string | null;
  observacao: string;
}

interface DispatchConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (data: DispatchConfirmationData) => void;
  isDark: boolean;
  loading?: boolean;
  orderProducts?: { name: string; quantity: number }[];
  pickupAuthorization?: PickupAuthorizationPrefill | null;
}

const DispatchConfirmationDialog = ({
  open,
  onOpenChange,
  onConfirm,
  isDark,
  loading,
  orderProducts,
  pickupAuthorization,
}: DispatchConfirmationDialogProps) => {
  const hasPickupAuth = !!(pickupAuthorization && (pickupAuthorization.recebedor_nome || pickupAuthorization.recebedor_cpf));
  const [retiradoPor, setRetiradoPor] = useState("");
  const [cpf, setCpf] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<Set<number>>(new Set());
  const [quantidade, setQuantidade] = useState(1);
  const [dataHora, setDataHora] = useState(() => new Date().toISOString().slice(0, 16));
  const [observacao, setObservacao] = useState("");
  const [fotos, setFotos] = useState<{ file: File; preview: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [showWebcam, setShowWebcam] = useState(false);
  const [webcamMode, setWebcamMode] = useState<"product" | "selfie">("product");

  // Selfie
  const [selfie, setSelfie] = useState<{ file: File; preview: string } | null>(null);
  const [showSelfieWebcam, setShowSelfieWebcam] = useState(false);
  const selfieVideoRef = useRef<HTMLVideoElement>(null);
  const selfieCaptureCanvasRef = useRef<HTMLCanvasElement>(null);
  const selfieStreamRef = useRef<MediaStream | null>(null);

  // Signature
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const signatureCanvasRef = useRef<HTMLCanvasElement>(null);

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

  // Prefill recebedor data from "Termo de Autorização de Retirada" when dialog opens
  useEffect(() => {
    if (open) {
      if (hasPickupAuth && pickupAuthorization) {
        if (pickupAuthorization.recebedor_nome) {
          setRetiradoPor(pickupAuthorization.recebedor_nome.slice(0, 120));
        }
        if (pickupAuthorization.recebedor_cpf) {
          setCpf(formatCpf(pickupAuthorization.recebedor_cpf));
        }
      } else {
        // Clear if no auth, to ensure fresh start
        setRetiradoPor("");
        setCpf("");
      }
    }
  }, [open, hasPickupAuth, pickupAuthorization]);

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
      setWebcamMode("product");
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

  // Selfie camera (front-facing)
  const stopSelfieCamera = useCallback(() => {
    if (selfieStreamRef.current) {
      selfieStreamRef.current.getTracks().forEach(track => track.stop());
      selfieStreamRef.current = null;
    }
    setShowSelfieWebcam(false);
  }, []);

  const startSelfieCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      selfieStreamRef.current = stream;
      setShowSelfieWebcam(true);
      setTimeout(() => {
        if (selfieVideoRef.current) {
          selfieVideoRef.current.srcObject = stream;
          selfieVideoRef.current.play();
        }
      }, 100);
    } catch {
      toast.error("Não foi possível acessar a câmera frontal. Verifique as permissões.");
    }
  }, []);

  const captureSelfie = useCallback(() => {
    const video = selfieVideoRef.current;
    const canvas = selfieCaptureCanvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Mirror the selfie
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) {
        if (selfie) URL.revokeObjectURL(selfie.preview);
        const file = new File([blob], `selfie-${Date.now()}.jpg`, { type: "image/jpeg" });
        setSelfie({ file, preview: URL.createObjectURL(file) });
        stopSelfieCamera();
      }
    }, "image/jpeg", 0.85);
  }, [stopSelfieCamera, selfie]);

  const removeSelfie = () => {
    if (selfie) {
      URL.revokeObjectURL(selfie.preview);
      setSelfie(null);
    }
  };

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

  const handleSubmit = async () => {
    if (orderProducts && orderProducts.length > 1 && selectedProducts.size === 0) {
      toast.error("Selecione pelo menos um produto que está sendo retirado");
      return;
    }
    if (!retiradoPor.trim()) {
      toast.error("Informe quem retirou a mercadoria");
      return;
    }
    if (fotos.length === 0) {
      toast.error("Pelo menos uma foto da mercadoria é obrigatória");
      return;
    }
    if (!selfie) {
      toast.error("A selfie de quem está retirando é obrigatória para comprovação biométrica");
      return;
    }
    if (!hasSignature) {
      toast.error("A assinatura de quem retirou é obrigatória");
      return;
    }

    setUploading(true);
    try {
      const ts = Date.now();

      // Upload photos
      const urls: string[] = [];
      for (const foto of fotos) {
        const ext = foto.file.name.split(".").pop();
        const url = await uploadFile(foto.file, `despacho/${ts}-${Math.random().toString(36).slice(2, 6)}.${ext}`);
        urls.push(url);
      }

      // Upload selfie
      let selfieUrl: string | null = null;
      if (selfie) {
        selfieUrl = await uploadFile(selfie.file, `despacho/${ts}-selfie.jpg`);
      }

      // Upload signature
      let assinaturaUrl: string | null = null;
      if (hasSignature && signatureCanvasRef.current) {
        const signatureBlob = await new Promise<Blob>((resolve) => {
          signatureCanvasRef.current!.toBlob((blob) => resolve(blob!), "image/png");
        });
        assinaturaUrl = await uploadFile(signatureBlob, `despacho/${ts}-assinatura.png`);
      }

      let produtoNome: string;
      let totalQuantidade: number;

      if (orderProducts && orderProducts.length > 1) {
        const selected = orderProducts.filter((_, i) => selectedProducts.has(i));
        produtoNome = selected.map(p => p.name).join(", ");
        totalQuantidade = selected.reduce((sum, p) => sum + p.quantity, 0);
      } else if (orderProducts && orderProducts.length === 1) {
        produtoNome = orderProducts[0].name;
        totalQuantidade = orderProducts[0].quantity;
      } else {
        produtoNome = "Produto";
        totalQuantidade = quantidade;
      }

      onConfirm({
        retirado_por: retiradoPor.trim(),
        retirado_cpf: cpf.replace(/\D/g, ""),
        produto_nome: produtoNome,
        quantidade: totalQuantidade,
        data_hora_retirada: new Date(dataHora).toISOString(),
        foto_url: urls.length === 1 ? urls[0] : JSON.stringify(urls),
        assinatura_url: assinaturaUrl,
        selfie_url: selfieUrl,
        observacao: observacao.trim(),
      });

      // Reset
      setRetiradoPor("");
      setCpf("");
      setSelectedProducts(new Set());
      setQuantidade(1);
      setDataHora(new Date().toISOString().slice(0, 16));
      setObservacao("");
      fotos.forEach(f => URL.revokeObjectURL(f.preview));
      setFotos([]);
      if (selfie) URL.revokeObjectURL(selfie.preview);
      setSelfie(null);
      clearSignature();
    } catch (err: any) {
      toast.error("Erro ao enviar: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const stopAllCameras = () => {
    stopCamera();
    stopSelfieCamera();
  };

  const isProcessing = uploading || loading;

  const btnCls = cn(
    "flex flex-col items-center justify-center h-20 w-20 border-2 border-dashed rounded-lg cursor-pointer transition-colors shrink-0",
    isDark ? "border-white/20 hover:border-white/40" : "border-muted-foreground/30 hover:border-muted-foreground/50"
  );
  const iconCls = cn("h-5 w-5 mb-0.5", isDark ? "text-slate-400" : "text-muted-foreground");
  const txtCls = cn("text-[10px] text-center leading-tight", isDark ? "text-slate-400" : "text-muted-foreground");

  // Validation status for each section (for visual feedback)
  const sectionStatus = {
    products: orderProducts && orderProducts.length > 1 ? selectedProducts.size > 0 : true,
    person: retiradoPor.trim().length > 0,
    photos: fotos.length > 0,
    selfie: !!selfie,
    signature: hasSignature,
  };
  const completedCount = Object.values(sectionStatus).filter(Boolean).length;
  const totalSections = Object.keys(sectionStatus).length;

  const sectionCardCls = cn(
    "rounded-xl border p-4 space-y-3 transition-colors",
    isDark ? "bg-[#0f1d36]/60 border-white/10" : "bg-card border-border"
  );

  const SectionHeader = ({ icon: Icon, title, required, done }: { icon: any; title: string; required?: boolean; done?: boolean }) => (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <div className={cn("h-7 w-7 rounded-lg flex items-center justify-center shrink-0",
          done ? "bg-emerald-500/15 text-emerald-500" : (isDark ? "bg-white/10 text-slate-300" : "bg-muted text-muted-foreground"))}>
          {done ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
        </div>
        <span className={cn("text-sm font-semibold", isDark ? "text-white" : "text-foreground")}>
          {title}
          {required && <span className="text-destructive ml-1">*</span>}
        </span>
      </div>
      {done && (
        <Badge variant="outline" className="text-[10px] gap-1 border-emerald-500/30 text-emerald-500 bg-emerald-500/10">
          <CheckCircle2 className="h-3 w-3" /> OK
        </Badge>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!isProcessing) { stopAllCameras(); onOpenChange(v); } }}>
      <DialogContent className={cn("max-w-6xl w-[95vw] max-h-[92vh] overflow-y-auto p-0 gap-0", isDark ? "bg-[#0a1428] border-white/10" : "")}>
        {/* Sticky Header with Progress */}
        <DialogHeader className={cn("sticky top-0 z-10 px-5 py-4 border-b backdrop-blur",
          isDark ? "bg-[#0a1428]/95 border-white/10" : "bg-background/95 border-border")}>
          <DialogTitle className={cn("flex items-center gap-2 text-lg", isDark ? "text-white" : "")}>
            <Package className="h-5 w-5 text-primary" />
            Confirmar Saída de Mercadoria
          </DialogTitle>
          <div className="flex items-center justify-between mt-2">
            <p className={cn("text-xs", isDark ? "text-slate-400" : "text-muted-foreground")}>
              Preencha as etapas para registrar o despacho
            </p>
            <Badge variant="outline" className={cn("text-[11px] font-mono",
              completedCount === totalSections ? "border-emerald-500/40 text-emerald-500 bg-emerald-500/10" : "")}>
              {completedCount}/{totalSections} etapas
            </Badge>
          </div>
          {/* Progress bar */}
          <div className={cn("mt-2 h-1 w-full rounded-full overflow-hidden", isDark ? "bg-white/10" : "bg-muted")}>
            <div
              className={cn("h-full transition-all duration-300", completedCount === totalSections ? "bg-emerald-500" : "bg-primary")}
              style={{ width: `${(completedCount / totalSections) * 100}%` }}
            />
          </div>
        </DialogHeader>

        <div className="space-y-3 p-5">

          {/* SECTION 1: Produtos */}
          <div className={sectionCardCls}>
            <SectionHeader icon={Package} title="Produtos" required done={sectionStatus.products} />
            {orderProducts && orderProducts.length > 1 ? (
              <div className={cn("space-y-1.5 rounded-lg p-2", isDark ? "bg-white/5" : "bg-muted/50")}>
                {orderProducts.map((p, i) => {
                  const isChecked = selectedProducts.has(i);
                  return (
                    <label key={i} className={cn("flex items-center gap-3 cursor-pointer rounded-md p-2 transition-colors", isChecked ? (isDark ? "bg-[#1e3a5f]/50" : "bg-primary/5") : "")}>
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={(checked) => {
                          setSelectedProducts(prev => {
                            const next = new Set(prev);
                            if (checked) next.add(i); else next.delete(i);
                            return next;
                          });
                        }}
                      />
                      <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                        <span className={cn("text-sm font-medium truncate", isDark ? "text-white" : "")}>{p.name}</span>
                        <Badge variant="outline" className="text-[10px] shrink-0">Qtd: {p.quantity}</Badge>
                      </div>
                    </label>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    if (selectedProducts.size === orderProducts.length) {
                      setSelectedProducts(new Set());
                    } else {
                      setSelectedProducts(new Set(orderProducts.map((_, i) => i)));
                    }
                  }}
                  className={cn("text-xs underline ml-2", isDark ? "text-[#5b9bd5]" : "text-primary")}
                >
                  {selectedProducts.size === orderProducts.length ? "Desmarcar todos" : "Selecionar todos"}
                </button>
              </div>
            ) : orderProducts && orderProducts.length === 1 ? (
              <div className={cn("rounded-lg p-3 text-sm flex items-center justify-between gap-2", isDark ? "bg-white/5" : "bg-muted/50")}>
                <span className={cn("font-medium truncate", isDark ? "text-white" : "")}>{orderProducts[0].name}</span>
                <Badge variant="outline" className="text-[10px] shrink-0">Qtd: {orderProducts[0].quantity}</Badge>
              </div>
            ) : (
              <div>
                <Label className={labelCls}>Quantidade *</Label>
                <Input type="number" min={1} max={9999} value={quantidade}
                  onChange={(e) => setQuantidade(Math.max(1, Math.min(9999, Number(e.target.value) || 1)))} className={inputCls} />
              </div>
            )}
          </div>

          {/* SECTION 2: Identificação */}
          <div className={sectionCardCls}>
            <SectionHeader icon={User} title="Identificação" required done={sectionStatus.person} />

            {hasPickupAuth && pickupAuthorization && (
              <div className={cn(
                "rounded-lg border px-3 py-2.5 space-y-2",
                isDark ? "bg-emerald-500/5 border-emerald-500/25" : "bg-emerald-50 border-emerald-200"
              )}>
                <div className="flex items-start gap-2">
                  <ClipboardCheck className={cn("h-4 w-4 mt-0.5 shrink-0", isDark ? "text-emerald-400" : "text-emerald-600")} />
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-xs font-semibold", isDark ? "text-emerald-300" : "text-emerald-700")}>
                      Dados do Termo de Autorização de Retirada
                    </p>
                    <p className={cn("text-[10px] mt-0.5", isDark ? "text-emerald-200/70" : "text-emerald-700/80")}>
                      Os campos abaixo foram preenchidos automaticamente. Os dados devem coincidir com o termo assinado.
                    </p>
                  </div>
                  {pickupAuthorization.termo_url && (
                    <a
                      href={pickupAuthorization.termo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn("text-[10px] underline shrink-0", isDark ? "text-emerald-300" : "text-emerald-700")}
                    >
                      Ver termo
                    </a>
                  )}
                </div>
                {(pickupAuthorization.veiculo_placa || pickupAuthorization.veiculo_modelo || pickupAuthorization.veiculo_cor) && (
                  <div className={cn("flex flex-wrap items-center gap-1.5 text-[10px] pl-6", isDark ? "text-emerald-200/80" : "text-emerald-800/80")}>
                    <Car className="h-3 w-3" />
                    {pickupAuthorization.veiculo_placa && <Badge variant="outline" className="text-[10px] h-5 border-emerald-500/30">Placa: {pickupAuthorization.veiculo_placa}</Badge>}
                    {pickupAuthorization.veiculo_modelo && <Badge variant="outline" className="text-[10px] h-5 border-emerald-500/30">{pickupAuthorization.veiculo_modelo}</Badge>}
                    {pickupAuthorization.veiculo_cor && <Badge variant="outline" className="text-[10px] h-5 border-emerald-500/30">{pickupAuthorization.veiculo_cor}</Badge>}
                  </div>
                )}
                {pickupAuthorization.recebedor_rg && (
                  <div className={cn("text-[10px] pl-6", isDark ? "text-emerald-200/80" : "text-emerald-800/80")}>
                    RG no termo: <span className="font-mono font-semibold">{pickupAuthorization.recebedor_rg}</span>
                  </div>
                )}
              </div>
            )}

            <div>
              <Label className={cn(labelCls, "flex items-center gap-1")}>
                Retirado por *
                {hasPickupAuth && <Lock className={cn("h-3 w-3", isDark ? "text-emerald-400" : "text-emerald-600")} />}
              </Label>
              <Input
                value={retiradoPor}
                onChange={(e) => setRetiradoPor(e.target.value.slice(0, 120))}
                maxLength={120}
                placeholder="Nome de quem retirou"
                className={cn(inputCls, hasPickupAuth && (isDark ? "border-emerald-500/30" : "border-emerald-300"))}
              />
              {hasPickupAuth && (
                <p className={cn("text-[10px] mt-1", isDark ? "text-emerald-300/70" : "text-emerald-700/70")}>
                  Pré-preenchido a partir do termo. Edite apenas se houver divergência justificada.
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className={cn(labelCls, "flex items-center gap-1")}>
                  CPF
                  {hasPickupAuth && pickupAuthorization?.recebedor_cpf && <Lock className={cn("h-3 w-3", isDark ? "text-emerald-400" : "text-emerald-600")} />}
                </Label>
                <Input
                  value={cpf}
                  onChange={(e) => setCpf(formatCpf(e.target.value))}
                  placeholder="000.000.000-00"
                  inputMode="numeric"
                  maxLength={14}
                  className={cn(inputCls, hasPickupAuth && pickupAuthorization?.recebedor_cpf && (isDark ? "border-emerald-500/30" : "border-emerald-300"))}
                />
              </div>
              <div>
                <Label className={cn(labelCls, "flex items-center gap-1")}><Clock className="h-3 w-3" /> Data e hora *</Label>
                <Input type="datetime-local" value={dataHora}
                  onChange={(e) => setDataHora(e.target.value)} className={inputCls} />
              </div>
            </div>
          </div>

          {/* SECTION 3: Fotos da mercadoria */}
          <div className={sectionCardCls}>
            <SectionHeader icon={ImageIcon} title={`Fotos da mercadoria (${fotos.length})`} required done={sectionStatus.photos} />
            <div className="space-y-2">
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
                      <Camera className={iconCls} /><span className={txtCls}>Tirar foto</span>
                    </button>
                    <button type="button" onClick={() => galleryInputRef.current?.click()} className={btnCls}>
                      <ImagePlus className={iconCls} /><span className={txtCls}>Galeria</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 4: Selfie biométrica */}
          <div className={sectionCardCls}>
            <SectionHeader icon={UserCircle} title="Selfie biométrica" required done={sectionStatus.selfie} />
            <p className={cn("text-[11px] -mt-1", isDark ? "text-slate-400" : "text-muted-foreground")}>
              Comprovação de quem está retirando a mercadoria
            </p>
            <div className="space-y-2">
              {showSelfieWebcam && (
                <div className="space-y-2">
                  <div className="relative rounded-lg overflow-hidden border-2 border-blue-500/50">
                    <video
                      ref={selfieVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-48 object-cover bg-black"
                      style={{ transform: "scaleX(-1)" }}
                    />
                    <div className={cn(
                      "absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[10px] font-medium",
                      "bg-blue-600/80 text-white"
                    )}>
                      <UserCircle className="h-3 w-3 inline mr-1" />
                      Câmera frontal — Posicione o rosto
                    </div>
                  </div>
                  <canvas ref={selfieCaptureCanvasRef} className="hidden" />
                  <div className="flex gap-2">
                    <Button type="button" onClick={captureSelfie}
                      className={cn("flex-1", "bg-blue-600 hover:bg-blue-700 text-white")}>
                      <Camera className="h-4 w-4 mr-2" /> Tirar Selfie
                    </Button>
                    <Button type="button" variant="outline" onClick={stopSelfieCamera}
                      className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
              {!showSelfieWebcam && (
                <div className="flex gap-2 items-start">
                  {selfie ? (
                    <div className="relative">
                      <img src={selfie.preview} alt="Selfie" className="w-24 h-24 object-cover rounded-full border-2 border-blue-500/50" />
                      <button type="button" onClick={removeSelfie}
                        className="absolute -top-1 -right-1 bg-destructive text-white rounded-full p-0.5">
                        <X className="h-3 w-3" />
                      </button>
                      <div className={cn("text-[10px] text-center mt-1", isDark ? "text-green-400" : "text-green-600")}>
                        ✓ Selfie capturada
                      </div>
                    </div>
                  ) : (
                    <button type="button" onClick={startSelfieCamera} className={cn(btnCls, "border-blue-500/30 hover:border-blue-500/50")}>
                      <UserCircle className={cn(iconCls, "text-blue-500")} />
                      <span className={cn(txtCls, "text-blue-500")}>Tirar selfie</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* SECTION 5: Assinatura */}
          <div className={sectionCardCls}>
            <div className="flex items-center justify-between">
              <SectionHeader icon={FileSignature} title="Assinatura" required done={sectionStatus.signature} />
              {hasSignature && (
                <button type="button" onClick={clearSignature}
                  className={cn("text-xs flex items-center gap-1", isDark ? "text-slate-400 hover:text-white" : "text-muted-foreground hover:text-foreground")}>
                  <X className="h-3 w-3" /> Limpar
                </button>
              )}
            </div>
            <div className={cn("rounded-lg border-2 overflow-hidden",
              isDark ? "border-white/15 bg-white/5" : "border-muted-foreground/20 bg-white")}>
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
              <p className={cn("text-[11px] flex items-center gap-1", isDark ? "text-slate-400" : "text-muted-foreground")}>
                <Pencil className="h-2.5 w-2.5" /> Desenhe a assinatura no quadro acima
              </p>
            )}
          </div>

          {/* SECTION 6: Observação */}
          <div className={sectionCardCls}>
            <SectionHeader icon={MessageSquare} title="Observação (opcional)" />
            <Textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value.slice(0, 500))}
              maxLength={500}
              placeholder="Algum detalhe relevante sobre o despacho..."
              className={cn("min-h-[70px]", isDark ? "bg-white/5 border-white/10 text-white" : "")}
            />
            <p className={cn("text-[10px] text-right", isDark ? "text-slate-500" : "text-muted-foreground")}>
              {observacao.length}/500
            </p>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className={cn("sticky bottom-0 z-10 px-5 py-3 border-t backdrop-blur space-y-2",
          isDark ? "bg-[#0a1428]/95 border-white/10" : "bg-background/95 border-border")}>
          {completedCount < totalSections && (
            <div className={cn("flex items-center gap-2 text-[11px] rounded-lg px-3 py-2",
              isDark ? "bg-amber-500/10 text-amber-400" : "bg-amber-50 text-amber-700")}>
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Faltam {totalSections - completedCount} {totalSections - completedCount === 1 ? "etapa" : "etapas"} obrigatórias</span>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { stopAllCameras(); onOpenChange(false); }}
              disabled={isProcessing}
              className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
              Cancelar
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isProcessing || completedCount < totalSections}
              size="lg"
              className={cn("min-w-[180px] gap-2",
                completedCount === totalSections
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : (isDark ? "bg-[#1e3a5f] hover:bg-[#264d7a] text-white" : ""))}
            >
              {isProcessing ? "Enviando..." : (<><CheckCircle2 className="h-4 w-4" /> Confirmar Despacho</>)}
            </Button>
          </div>
        </div>

      </DialogContent>
    </Dialog>
  );
};

export default DispatchConfirmationDialog;
