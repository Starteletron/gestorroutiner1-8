import LavaJatoStartDialog from "@/components/lavajato/LavaJatoStartDialog";
import LavaJatoOrderOperations from "@/components/lavajato/LavaJatoOrderOperations";
import { expectedPaymentCode, contractServicePrice, contractDiscount, contractServices, ContractForOrder } from "@/lib/lavajato-rules";
import { toDbPaymentMethod } from "@/lib/payment-methods";
import LavaJatoContractCard from "@/components/lavajato/LavaJatoContractCard";
import { useLavaJatoCustomerContracts } from "@/hooks/useLavaJatoContracts";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  Loader2, Camera, Droplets, ListChecks, LogIn, ArrowLeft, Check, Play, Pause, Square,
  CheckCheck, Search, Plus, CreditCard, Clock, User, Phone, Sparkles, Timer, Paperclip, XCircle, Sun, Moon, Building2,
  ChevronDown, Pencil, RefreshCw, ChevronsUpDown, Home, PlusCircle, ClipboardList, Users, CheckCircle2, Wrench, Car, ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { useLavaJatoAppBySlug, readPlateFromImage, useLavaJatoPaymentMethods } from "@/hooks/useLavaJatoApp";
import {
  useLavaJatoVehicles, useLavaJatoServices, useLavaJatoAddons, useLavaJatoDrivers,
  useLavaJatoOrders, useCreateOrder, useOrderActions, normalizePlaca, formatPlaca,
  formatOrderNumber, LAVAJATO_STATUS, LavaJatoOrder, useLavaJatoCustomers,
  elapsedSeconds, formatDuration,
} from "@/hooks/useLavaJato";
import { useQueryClient } from "@tanstack/react-query";
import LavaJatoPaymentForm from "@/components/lavajato/LavaJatoPaymentForm";
import LavaJatoOrderAddonsDialog from "@/components/lavajato/LavaJatoOrderAddonsDialog";
import { useClient } from "@/contexts/ClientContext";
import { z } from "zod";
import LavaJatoVehicleImage from "@/components/lavajato/LavaJatoVehicleImage";
import { VEHICLE_TYPES, ITEM_LABEL, vehicleTypeKey, washKind, washKindLabel } from "@/lib/lavajato-vehicle-types";
import headerImage from "@/assets/lavajato/header.webp.asset.json";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Seletor de serviço com busca (usado no "Serviço padrão") */
function ServiceCombobox({ services, value, onChange, triggerClassName, showPrice = true }: {
  services: any[];
  value: string;
  onChange: (serviceId: string, service: any | null) => void;
  triggerClassName?: string;
  showPrice?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = services.find((s: any) => s.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} className={cn("w-full h-auto min-h-12 items-center justify-between py-2 font-normal", triggerClassName)}>
          <span className="line-clamp-2 min-w-0 flex-1 whitespace-normal break-words text-left leading-snug">
            {selected ? `${selected.nome}${showPrice ? ` · ${brl(Number(selected.preco || 0))}` : ""}` : "Selecione um serviço"}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[280px] max-w-[92vw] p-0" align="start">
        <Command>
          <CommandInput placeholder="Pesquisar serviço..." />
          <CommandList>
            <CommandEmpty>Nenhum serviço encontrado.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="none sem serviço padrão"
                onSelect={() => { onChange("", null); setOpen(false); }}
              >
                <Check className={cn("mr-2 h-4 w-4", !value ? "opacity-100" : "opacity-0")} />
                Sem serviço padrão
              </CommandItem>
              {services.filter((s: any) => s.ativo).map((s: any) => (
                <CommandItem
                  key={s.id}
                  value={`${s.nome} ${brl(Number(s.preco || 0))}`}
                  className="items-start py-2"
                  onSelect={() => { onChange(s.id, s); setOpen(false); }}
                >
                  <Check className={cn("mr-2 mt-0.5 h-4 w-4 shrink-0", value === s.id ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-normal break-words leading-snug">{s.nome}</span>
                    {showPrice && <span className="mt-0.5 block text-xs opacity-60">{brl(Number(s.preco || 0))}</span>}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );

}


type Step = "placa" | "novo" | "item" | "identificacao" | "servicos" | "fila";

const onlyDigits = (value: string) => value.replace(/\D/g, "");
const isValidCpf = (value: string) => {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  const digit = (length: number) => {
    const sum = cpf.slice(0, length).split("").reduce((total, n, index) => total + Number(n) * (length + 1 - index), 0);
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
};
const isValidCnpj = (value: string) => {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1+$/.test(cnpj)) return false;
  const digit = (base: string, weights: number[]) => {
    const sum = base.split("").reduce((total, n, index) => total + Number(n) * weights[index], 0);
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const first = digit(cnpj.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = digit(`${cnpj.slice(0, 12)}${first}`, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return first === Number(cnpj[12]) && second === Number(cnpj[13]);
};

const cadastroSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome do cliente").max(255),
  telefone: z.string().trim().min(8, "Informe um celular válido").max(20),
  cpf_cnpj: z.string().trim().max(20).refine((value) => !value || isValidCpf(value) || isValidCnpj(value), "CPF/CNPJ inválido"),
  email: z.string().trim().email("E-mail inválido").max(255).or(z.literal("")),
  endereco_cep: z.string().trim().max(10).optional().default(""),
  endereco_rua: z.string().trim().max(255),
  endereco_numero: z.string().trim().max(20),
  endereco_complemento: z.string().trim().max(120),
  endereco_bairro: z.string().trim().max(100),
  endereco_cidade: z.string().trim().max(100),
  endereco_uf: z.string().trim().max(2),
  marca: z.string().trim().max(80),
  modelo: z.string().trim().min(1, "Informe o modelo do veículo").max(100),
  cor: z.string().trim().max(50),
  ano: z.string().refine((v) => !v || (/^\d{4}$/.test(v) && Number(v) >= 1900 && Number(v) <= new Date().getFullYear() + 1), "Ano inválido"),
  tipo: z.string().min(1),
  default_service_id: z.string(),
  default_value: z.string().refine((v) => !v || (!Number.isNaN(Number(v.replace(",", "."))) && Number(v.replace(",", ".")) >= 0), "Valor inválido"),
  customer_is_driver: z.boolean(),
  default_driver_name: z.string().trim().max(255),
  default_driver_phone: z.string().trim().max(20),
  observacoes: z.string().trim().max(1000),
  internal_notes: z.string().trim().max(1000),
});

const emptyRegistration = {
  nome: "", telefone: "", cpf_cnpj: "", email: "", endereco_cep: "", endereco_rua: "",
  endereco_numero: "", endereco_complemento: "", endereco_bairro: "", endereco_cidade: "", endereco_uf: "",
  marca: "", modelo: "", cor: "", ano: "", tipo: "carro", default_service_id: "", default_value: "",
  customer_is_driver: true, default_driver_name: "", default_driver_phone: "", observacoes: "", internal_notes: "",
};

/* ---------------------------- UI primitives ----------------------------- */

const Panel = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <div
    className={cn(
      "rounded-2xl border border-border bg-card/75 p-4 text-card-foreground shadow-sm backdrop-blur-sm",
      className,
    )}
  >
    {children}
  </div>
);

const Chip = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/70 px-2.5 py-1 text-[11px] font-medium text-foreground", className)}>
    {children}
  </span>
);

const appInput = "border-border bg-muted/65 text-foreground placeholder:text-muted-foreground focus-visible:ring-primary/50";

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} className={appInput} />
    </div>
  );
}

const Center = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-screen items-center justify-center bg-background text-foreground">{children}</div>
);

/* --------------------------------- Shell --------------------------------- */

export default function LavaJatoApp() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, sessionLoading } = useAuth() as any;
  const { data: app, isLoading, isError } = useLavaJatoAppBySlug(slug);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    return localStorage.getItem("lavajato-theme-v2") === "dark" ? "dark" : "light";
  });
  const isDark = theme === "dark";

  useEffect(() => {
    localStorage.setItem("lavajato-theme-v2", theme);
    // O app tem tema próprio: mantém a classe do documento mesmo que o tema da área do cliente a altere.
    const root = document.documentElement;
    const apply = () => {
      if (root.classList.contains("dark") !== isDark) root.classList.toggle("dark", isDark);
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      root.classList.toggle("dark", (localStorage.getItem("client-theme") || "dark") === "dark");
    };
  }, [isDark, theme]);

  // Manifest dinâmico (instalável na tela inicial)
  useEffect(() => {
    if (!app || !slug) return;
    const manifest = {
      name: app.app_nome || "Lava-Jato",
      short_name: app.app_nome?.slice(0, 12) || "Lava-Jato",
      start_url: `/lj/${slug}`,
      scope: `/lj/${slug}`,
      display: "standalone",
      background_color: "#0b1220",
      theme_color: app.cor_tema || "#0ea5e9",
      icons: [
        { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
        { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
      ],
    };
    const blob = new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = href;
    document.head.appendChild(link);
    const prevTitle = document.title;
    document.title = `${app.app_nome || "Lava-Jato"} — App`;
    return () => {
      document.head.removeChild(link);
      URL.revokeObjectURL(href);
      document.title = prevTitle;
    };
  }, [app, slug]);

  // O login público não depende da consulta do slug: renderize-o assim que a sessão responder.
  if (sessionLoading || (!!user && isLoading)) {
    return <Center><Loader2 className="h-8 w-8 animate-spin text-sky-400" /></Center>;
  }

  if (!user && !isError && (isLoading || app)) {
    return (
      <Center>
        <div className="text-center space-y-5 px-6 w-full max-w-xs">
          <div className="h-20 w-20 mx-auto rounded-3xl bg-sky-500/15 border border-sky-400/20 flex items-center justify-center">
            <Droplets className="h-10 w-10 text-sky-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">{app?.app_nome || "Lava-Jato"}</h1>
            <p className="text-sm text-muted-foreground mt-1">Entre com sua conta de operador para continuar.</p>
          </div>
          <Button
            size="lg"
            className="w-full active:scale-[0.98] transition-transform"
            onClick={() => {
              sessionStorage.setItem("redirectPath", location.pathname);
              navigate("/auth");
            }}
          >
            <LogIn className="h-4 w-4 mr-2" /> Entrar
          </Button>
        </div>
      </Center>
    );
  }

  if (isError || !app) {
    return (
      <Center>
        <div className="text-center space-y-2 px-6">
          <Droplets className="h-10 w-10 mx-auto text-sky-400" />
          <h1 className="text-lg font-bold text-foreground">App não encontrado</h1>
          <p className="text-sm text-muted-foreground">Verifique o endereço informado pelo lava-jato.</p>
        </div>
      </Center>
    );
  }

  return (
    <OperatorApp
      companyId={app.company_id}
      appNome={app.app_nome || "Lava-Jato"}
      isDark={isDark}
      onToggleTheme={() => setTheme((current) => current === "dark" ? "light" : "dark")}
    />
  );
}

/* ------------------------------ Operator app ----------------------------- */

function OperatorApp({ companyId, appNome, isDark, onToggleTheme }: { companyId: string; appNome: string; isDark: boolean; onToggleTheme: () => void }) {
  const navigate = useNavigate();
  const { companies, setSelectedCompany } = useClient();
  const [step, setStep] = useState<Step>("placa");
  const [placa, setPlaca] = useState("");
  const [vehicle, setVehicle] = useState<any>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [contract, setContract] = useState<ContractForOrder | null>(null);
  const [presetTipo, setPresetTipo] = useState("");
  const [itemNote, setItemNote] = useState("");

  const { data: vehicles = [], isError: vehiclesError } = useLavaJatoVehicles(companyId);
  const { data: customers = [] } = useLavaJatoCustomers(companyId);
  const { data: orders = [] } = useLavaJatoOrders(companyId);

  if (vehiclesError) {
    return (
      <Center>
        <div className="text-center px-6 space-y-2">
          <h1 className="text-lg font-bold text-foreground">Acesso negado</h1>
          <p className="text-sm text-muted-foreground">Sua conta não tem permissão para operar este lava-jato.</p>
        </div>
      </Center>
    );
  }

  const hoje = new Date().toISOString().slice(0, 10);
  const abertas = orders.filter((o) => !["finalizada", "cancelada"].includes(o.status));
  const emLavagem = orders.filter((o) => o.status === "em_lavagem").length;
  const finalizadasHoje = orders.filter(
    (o) => o.status === "finalizada" && String(o.entrada_at || "").slice(0, 10) === hoje,
  ).length;

  const stepIndex = step === "placa" || step === "item" ? 0 : step === "identificacao" ? 1 : step === "servicos" ? 2 : -1;
  const itemFlow = step === "item" || (stepIndex > 0 && !placa);
  const reset = () => {
    setContract(null);
    setPlaca("");
    setVehicle(null);
    setCustomer(null);
    setPresetTipo("");
    setItemNote("");
  };
  const startItem = () => {
    reset();
    setStep("item");
  };
  const openClientArea = () => {
    const company = companies.find((item) => item.id === companyId);
    if (company) setSelectedCompany(company);
    navigate("/cliente");
  };
  const headerButton = "h-10 w-10 shrink-0 rounded-full text-inherit hover:bg-primary-foreground/10 hover:text-inherit";

  return (
    <div className="lavajato-app-theme min-h-screen bg-background pb-28 text-foreground">
      <header className="lavajato-hero" style={{ backgroundImage: `url(${headerImage.url})` }}>
        <div className="relative px-4 pb-12 pt-6">
          <div className="flex items-center gap-3">
            <div className="lavajato-brand-mark flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
              <Droplets className="h-7 w-7" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-2xl font-extrabold leading-tight">{appNome}</p>
              <p className="text-sm opacity-80">Lavagem Automotiva</p>
            </div>
            <Button variant="ghost" size="icon" className={headerButton} onClick={onToggleTheme} aria-label={isDark ? "Usar tema claro" : "Usar tema escuro"}>
              {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <Button variant="ghost" size="icon" className={headerButton} onClick={() => window.location.reload()} aria-label="Atualizar fila" title="Atualizar fila">
              <RefreshCw className="h-5 w-5" />
            </Button>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <Stat label="Na fila" value={abertas.length} icon={Users} />
            <Stat label="Em lavagem" value={emLavagem} icon={Droplets} />
            <Stat label="Hoje" value={finalizadasHoje} icon={CheckCircle2} done />
          </div>
        </div>
      </header>

      <main className="lavajato-sheet">
        <div className={cn("space-y-4", step === "fila" ? "pt-5" : "p-4")}>
        {stepIndex >= 0 && <Steps index={stepIndex} item={itemFlow} />}

        <div key={step} className="animate-fade-in space-y-4">
          {step === "placa" && (
            <PlacaScreen
              vehicles={vehicles}
              customers={customers}
              presetTipo={presetTipo}
              onItem={startItem}
              onFound={(p: string, v: any) => {
                setPlaca(p);
                setVehicle(v);
                setCustomer(v?.customer || null);
                setStep("identificacao");
              }}
              onCustomerSelected={(c: any, v: any) => {
                setCustomer(c);
                setVehicle(v);
                setPlaca(v?.placa ? normalizePlaca(v.placa) : "");
                setStep("identificacao");
              }}
            />
          )}
          {step === "novo" && (
            <NovoScreen
              onVehicle={(tipo: string) => {
                reset();
                setPresetTipo(tipo);
                setStep("placa");
              }}
              onItem={startItem}
            />
          )}
          {step === "item" && (
            <ItemScreen
              companyId={companyId}
              customers={customers}
              onBack={() => setStep("placa")}
              onReady={(c: any, note: string) => {
                setCustomer(c);
                setVehicle(null);
                setPlaca("");
                setItemNote(note);
                setStep("identificacao");
              }}
            />
          )}
          {step === "identificacao" && (
            <IdentificacaoScreen
              companyId={companyId}
              placa={placa}
              vehicle={vehicle}
              customer={customer}
              customers={customers}
              orders={orders}
              presetTipo={presetTipo}
              onBack={() => setStep(placa || vehicle ? "placa" : "item")}
              onReady={(v: any, c: ContractForOrder | null = null) => {
                setVehicle(v);
                setContract(c);
                setStep("servicos");
              }}
            />
          )}
          {step === "servicos" && (
            <ServicosScreen
              companyId={companyId}
              placa={placa}
              vehicle={vehicle}
              customer={customer}
              contract={contract}
              initialObs={itemNote}
              onBack={() => setStep("identificacao")}
              onCreated={() => {
                reset();
                setStep("fila");
              }}
            />
          )}
          {step === "fila" && <FilaScreen companyId={companyId} orders={orders} vehicles={vehicles} isDark={isDark} />}
        </div>
        </div>
      </main>

      <nav className="lavajato-nav fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 gap-1 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <TabButton active={step === "placa"} onClick={() => { reset(); setStep("placa"); }} icon={Home} label="Início" />
        <TabButton active={["novo", "item", "identificacao", "servicos"].includes(step)} onClick={() => { reset(); setStep("novo"); }} icon={PlusCircle} label="Nova lavagem" />
        <TabButton active={step === "fila"} onClick={() => setStep("fila")} icon={ClipboardList} label="Lavagens" badge={abertas.length} />
        <TabButton active={false} onClick={openClientArea} icon={Users} label="Área do cliente" />
      </nav>
    </div>
  );
}

function Stat({ label, value, icon: Icon, done }: { label: string; value: number; icon: any; done?: boolean }) {
  return (
    <div className={cn("lavajato-stat-card flex items-center gap-2 rounded-2xl px-2.5 py-3", done && "lavajato-stat-done")}>
      <span className="lavajato-stat-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-bold leading-none">{value}</span>
        <span className="mt-1 block text-xs leading-tight opacity-85">{label}</span>
      </span>
    </div>
  );
}

function Steps({ index, item }: { index: number; item?: boolean }) {
  const steps = [
    { label: item ? "Item" : "Placa", icon: item ? Sparkles : Car },
    { label: "Cliente", icon: User },
    { label: "Serviços", icon: Wrench },
  ];
  return (
    <div className="lavajato-steps grid grid-cols-3 rounded-full p-1">
      {steps.map(({ label, icon: Icon }, i) => (
        <div
          key={label}
          aria-current={i === index ? "step" : undefined}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-full px-2 py-2.5 text-sm font-semibold transition-colors",
            i === index ? "lavajato-step-active" : i < index ? "text-primary" : "text-muted-foreground",
          )}
        >
          <Icon className="h-4 w-4 shrink-0" /> {label}
        </div>
      ))}
    </div>
  );
}

function TabButton({ active, onClick, icon: Icon, label, badge }: any) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-medium leading-tight transition-colors active:scale-[0.97]",
        active && "lavajato-nav-active font-bold",
      )}
    >
      <span className="relative">
        <Icon className="h-6 w-6" />
        {badge > 0 && (
          <span className="lavajato-nav-badge absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold">
            {badge}
          </span>
        )}
      </span>
      {label}
    </button>
  );
}

/* ------------------------- Nova lavagem: o que lavar ------------------------- */

function NovoScreen({ onVehicle, onItem }: { onVehicle: (tipo: string) => void; onItem: () => void }) {
  const tile = "flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition hover:border-primary/40 active:scale-[0.98]";
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-foreground">O que vai lavar?</h2>
        <p className="text-sm text-muted-foreground">Escolha o tipo para abrir a lavagem.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {VEHICLE_TYPES.map((t) => (
          <button key={t.key} type="button" className={tile} onClick={() => onVehicle(t.key)}>
            <LavaJatoVehicleImage kind={t.key} decorative className="h-24 w-full" />
            <span className="font-semibold text-foreground">{t.label}</span>
          </button>
        ))}
        <button type="button" className={cn(tile, "col-span-2 sm:col-span-3 flex-row text-left")} onClick={onItem}>
          <LavaJatoVehicleImage kind="item" decorative className="h-20 w-20" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-foreground">{ITEM_LABEL}</span>
            <span className="block text-sm text-muted-foreground">Lavagem sem veículo: tapete, carpete e outros.</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </button>
      </div>
    </div>
  );
}

/* --------------------- Lavagem sem veículo (tapete etc.) --------------------- */

function ItemScreen({ companyId, customers, onBack, onReady }: any) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [saving, setSaving] = useState(false);

  const norm = (v: string) => (v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const results = useMemo(() => {
    const q = norm(query.trim());
    if (q.length < 2) return [];
    const digits = onlyDigits(q);
    return (customers as any[])
      .filter((c) => norm(c.nome || "").includes(q) || (!!digits && onlyDigits(c.telefone || "").includes(digits)))
      .slice(0, 8);
  }, [customers, query]);

  const create = async () => {
    if (nome.trim().length < 2) return toast.error("Informe o nome do cliente");
    const phone = onlyDigits(telefone);
    if (phone.length < 8) return toast.error("Informe um celular válido");
    const existing = (customers as any[]).find((c) => onlyDigits(c.telefone || "") === phone);
    if (existing) {
      setPicked(existing);
      setCreating(false);
      return toast.info(`Já existe o cadastro de ${existing.nome} com este celular.`);
    }
    setSaving(true);
    try {
      const { data, error } = await (supabase as any)
        .from("pdv_customers")
        .insert({ company_id: companyId, nome: nome.trim(), telefone: telefone.trim() })
        .select("id, nome, telefone, cpf_cnpj, email")
        .single();
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["lavajato-customers", companyId] });
      setPicked(data);
      setCreating(false);
      toast.success("Cliente cadastrado!");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao cadastrar o cliente");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="text-foreground/80 hover:text-foreground hover:bg-muted/60 -ml-2">
        <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
      </Button>

      <Panel className="space-y-4 p-5">
        <div className="flex items-center gap-3">
          <LavaJatoVehicleImage kind="item" className="h-16 w-16" />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-foreground">Lavagem sem veículo</h2>
            <p className="text-sm text-muted-foreground">Tapete, carpete e outros itens, sem placa.</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lj-item-nota" className="text-sm font-semibold text-foreground">O que será lavado?</Label>
          <Input id="lj-item-nota" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Ex.: tapete de sala 2x3" className={cn(appInput, "h-12")} />
        </div>

        {picked ? (
          <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase text-primary">Cliente</p>
              <p className="truncate font-semibold text-foreground">{picked.nome}</p>
              {picked.telefone && <p className="text-xs text-muted-foreground">{picked.telefone}</p>}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setPicked(null)}>Trocar</Button>
          </div>
        ) : creating ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-foreground">Cliente novo</p>
            <Field label="Nome do cliente *" value={nome} onChange={setNome} />
            <Field label="Celular *" value={telefone} onChange={setTelefone} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-12" onClick={() => setCreating(false)} disabled={saving}>Cancelar</Button>
              <Button className="h-12" onClick={create} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />} Cadastrar
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="lj-item-cliente" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <User className="h-4 w-4" /> Cliente
            </Label>
            <div className="relative">
              <Input id="lj-item-cliente" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome ou telefone do cliente" className={cn(appInput, "h-12 pr-11")} />
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            </div>
            {results.map((c: any) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPicked(c)}
                className="flex w-full flex-col rounded-xl border border-border bg-card px-3 py-2.5 text-left shadow-sm transition hover:border-primary/40 active:bg-muted"
              >
                <span className="truncate font-medium text-foreground">{c.nome}</span>
                <span className="text-xs text-muted-foreground">{c.telefone || "Sem telefone"}</span>
              </button>
            ))}
            {query.trim().length >= 2 && results.length === 0 && (
              <p className="py-1 text-center text-xs text-muted-foreground">Nenhum cliente encontrado.</p>
            )}
            <Button variant="outline" className="h-12 w-full" onClick={() => { setNome(query.trim()); setCreating(true); }}>
              <Plus className="h-4 w-4 mr-2" /> Cadastrar cliente novo
            </Button>
          </div>
        )}
      </Panel>

      <Button size="lg" className="h-14 w-full text-base active:scale-[0.98] transition-transform" disabled={!picked} onClick={() => onReady(picked, note.trim())}>
        <Check className="h-5 w-5 mr-2" /> Continuar
      </Button>
    </div>
  );
}

/* ------------------------------ 1. Placa ------------------------------ */

function PlacaScreen({ vehicles, customers, onFound, onCustomerSelected, onItem, presetTipo }: any) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [customerQuery, setCustomerQuery] = useState("");
  const [pickedCustomer, setPickedCustomer] = useState<any>(null);

  const norm = (s: string) =>
    (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  const customerResults = useMemo(() => {
    const q = norm(customerQuery.trim());
    if (q.length < 2) return [];
    return (customers as any[])
      .filter((c) => norm(c.nome || "").includes(q) || (c.telefone || "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || " "))
      .slice(0, 8);
  }, [customers, customerQuery]);

  const pickedVehicles = useMemo(
    () => (pickedCustomer ? vehicles.filter((v: any) => v.customer_id === pickedCustomer.id) : []),
    [pickedCustomer, vehicles],
  );

  const resolve = (raw: string) => {
    const p = normalizePlaca(raw);
    if (p.length < 6) return toast.error("Placa inválida");
    const v = vehicles.find((x: any) => normalizePlaca(x.placa) === p) || null;
    onFound(p, v);
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      const result = await readPlateFromImage(dataUrl);
      if (result?.placa) {
        toast.success(`Placa lida: ${formatPlaca(result.placa)}`);
        if (result.valida) resolve(result.placa);
        else setManual(formatPlaca(result.placa));
      } else {
        toast.error("Não foi possível ler a placa. Digite manualmente.");
      }
    } catch (e: any) {
      toast.error(e?.message || "Falha na leitura da placa");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      <Panel className="space-y-5 p-5">
        {presetTipo && (
          <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-2.5">
            <LavaJatoVehicleImage kind={vehicleTypeKey(presetTipo)} className="h-12 w-12" />
            <p className="text-sm text-muted-foreground">
              Nova lavagem de <span className="font-semibold text-foreground">{washKindLabel(vehicleTypeKey(presetTipo))}</span>
            </p>
          </div>
        )}

        <div className="flex flex-col items-center gap-2 text-center">
          <span className="relative flex h-20 w-20 items-center justify-center text-primary">
            <span className="absolute left-0 top-0 h-4 w-4 rounded-tl-lg border-l-2 border-t-2 border-current" />
            <span className="absolute right-0 top-0 h-4 w-4 rounded-tr-lg border-r-2 border-t-2 border-current" />
            <span className="absolute bottom-0 left-0 h-4 w-4 rounded-bl-lg border-b-2 border-l-2 border-current" />
            <span className="absolute bottom-0 right-0 h-4 w-4 rounded-br-lg border-b-2 border-r-2 border-current" />
            <Camera className="h-10 w-10" />
          </span>
          <p className="text-xl font-bold text-foreground">Fotografar placa</p>
          <p className="text-sm text-muted-foreground">Aproxime a câmera da placa e mantenha firme.</p>
          <Button size="lg" className="mt-2 h-12 w-full max-w-xs rounded-full text-base font-semibold active:scale-[0.98] transition-transform" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Camera className="mr-2 h-5 w-5" />}
            {busy ? "Lendo a placa..." : "Abrir câmera"}
          </Button>
        </div>

        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="rounded-full border border-border px-3 py-0.5 text-xs text-muted-foreground">ou</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="lj-placa" className="text-sm font-semibold text-foreground">Digite a placa</Label>
          <div className="flex gap-2.5">
            <Input
              id="lj-placa"
              value={manual}
              onChange={(e) => setManual(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && resolve(manual)}
              placeholder="Ex: ABC1D23"
              className={cn(appInput, "h-12 font-mono text-lg tracking-[0.2em] uppercase")}
            />
            <Button size="lg" aria-label="Buscar placa" className="h-12 w-12 shrink-0 rounded-xl p-0 active:scale-[0.97] transition-transform" onClick={() => resolve(manual)}>
              <Search className="h-5 w-5" />
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="lj-cliente" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <User className="h-4 w-4" /> Ou busque pelo cliente
          </Label>
          <div className="relative">
            <Input
              id="lj-cliente"
              value={customerQuery}
              onChange={(e) => { setCustomerQuery(e.target.value); setPickedCustomer(null); }}
              placeholder="Nome ou telefone do cliente"
              className={cn(appInput, "h-12 pr-11")}
            />
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        {!pickedCustomer && customerResults.length > 0 && (
          <div className="space-y-2 animate-fade-in">
            <p className="px-1 text-[11px] font-medium text-muted-foreground">{customerResults.length} cliente(s) encontrado(s)</p>
            {customerResults.map((c: any) => {
              const count = vehicles.filter((v: any) => v.customer_id === c.id).length;
              return (
                <button
                  key={c.id}
                  onClick={() => setPickedCustomer(c)}
                  className="w-full flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left shadow-sm hover:border-primary/40 active:bg-muted transition"
                >
                  <span className="h-9 w-9 shrink-0 rounded-full bg-sky-500/20 border border-sky-400/25 flex items-center justify-center text-sky-700 dark:text-sky-200 font-bold text-sm">
                    {(c.nome || "?").trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground truncate">{c.nome}</span>
                    <span className="block text-xs text-muted-foreground truncate">
                      {c.telefone || "Sem telefone"} · {count} veículo(s)
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {!pickedCustomer && customerQuery.trim().length >= 2 && customerResults.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-1">Nenhum cliente encontrado.</p>
        )}

        {pickedCustomer && (
          <div className="space-y-2 animate-fade-in">
            <div className="flex items-center gap-3 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-3">
              <span className="h-10 w-10 shrink-0 rounded-full bg-sky-500/25 border border-sky-400/30 flex items-center justify-center text-sky-700 dark:text-sky-200 font-bold">
                {(pickedCustomer.nome || "?").trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground truncate">{pickedCustomer.nome}</p>
                {pickedCustomer.telefone && <p className="text-xs text-muted-foreground">{pickedCustomer.telefone}</p>}
              </div>
              <Button variant="ghost" size="sm" className="text-foreground/80 hover:text-foreground" onClick={() => setPickedCustomer(null)}>
                Trocar
              </Button>
            </div>

            {pickedVehicles.map((v: any) => (
              <button
                key={v.id}
                onClick={() => onCustomerSelected(pickedCustomer, v)}
                className="w-full flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 px-4 py-3 text-left hover:border-sky-400/40 active:scale-[0.99] transition"
              >
                <span className="min-w-0">
                  <span className="block font-mono font-bold tracking-widest text-foreground">{formatPlaca(v.placa)}</span>
                  <span className="block text-xs text-muted-foreground truncate">
                    {[v.marca, v.modelo].filter(Boolean).join(" ") || "Veículo"}{v.cor ? ` · ${v.cor}` : ""}
                  </span>
                </span>
                <Check className="h-4 w-4 text-sky-400 shrink-0" />
              </button>
            ))}

            <Button
              size="lg"
              variant="outline"
              className="w-full h-12 border-border text-foreground hover:bg-muted active:scale-[0.98] transition-transform"
              onClick={() => onCustomerSelected(pickedCustomer, null)}
            >
              Lavagem sem veículo (tapete e outros)
            </Button>
          </div>
        )}
      </Panel>

      <button
        type="button"
        onClick={onItem}
        className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left shadow-sm transition hover:border-primary/40 active:scale-[0.99]"
      >
        <LavaJatoVehicleImage kind="item" decorative />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-foreground">Lavagem sem veículo</span>
          <span className="block text-sm text-muted-foreground">Tapete, carpete e outros itens</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </button>
    </div>
  );
}

/* --------------------------- 2. Identificação --------------------------- */

function IdentificacaoScreen({ companyId, placa, vehicle, customer, customers, orders, presetTipo, onBack, onReady }: any) {
  const qc = useQueryClient();
  const { data: services = [] } = useLavaJatoServices(companyId);
  const [form, setForm] = useState(emptyRegistration);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(!vehicle);
  const [confirmedCustomerId, setConfirmedCustomerId] = useState<string | null>(null);
  const linkedCustomer = customer || vehicle?.customer || null;
  const { data: formas = [] } = useLavaJatoPaymentMethods(companyId);
  // Contrato só vale com a forma A Prazo ativa: é nela que a cobrança guarda o vínculo.
  const hasFiado = formas.some((f) => toDbPaymentMethod(f.value) === "fiado");
  const { data: contracts = [], isLoading: contractsLoading } = useLavaJatoCustomerContracts(companyId, hasFiado ? vehicle?.customer_id || linkedCustomer?.id || null : null);

  useEffect(() => {
    setEditing(!vehicle);
    setForm({
      ...emptyRegistration,
      nome: linkedCustomer?.nome || vehicle?.responsavel || "",
      telefone: linkedCustomer?.telefone || vehicle?.telefone || "",
      cpf_cnpj: linkedCustomer?.cpf_cnpj || "",
      email: linkedCustomer?.email || "",
      endereco_cep: linkedCustomer?.endereco_cep || "",
      endereco_rua: linkedCustomer?.endereco_rua || "",
      endereco_numero: linkedCustomer?.endereco_numero || "",
      endereco_complemento: linkedCustomer?.endereco_complemento || "",
      endereco_bairro: linkedCustomer?.endereco_bairro || "",
      endereco_cidade: linkedCustomer?.endereco_cidade || "",
      endereco_uf: linkedCustomer?.endereco_uf || "",
      marca: vehicle?.marca || "", modelo: vehicle?.modelo || "", cor: vehicle?.cor || "",
      ano: vehicle?.ano ? String(vehicle.ano) : "", tipo: vehicle?.tipo || presetTipo || "carro",
      default_service_id: vehicle?.default_service_id || "",
      default_value: vehicle?.default_value != null ? String(vehicle.default_value) : "",
      customer_is_driver: vehicle?.customer_is_driver ?? true,
      default_driver_name: vehicle?.default_driver_name || "",
      default_driver_phone: vehicle?.default_driver_phone || "",
      observacoes: vehicle?.observacoes || "", internal_notes: vehicle?.internal_notes || "",
    });
  }, [vehicle, linkedCustomer]);

  const historico = useMemo(
    () => (vehicle ? orders.filter((o: any) => o.vehicle_id === vehicle.id) : []),
    [orders, vehicle],
  );
  const media = historico.length
    ? historico.reduce((s: number, o: any) => s + Number(o.total || 0), 0) / historico.length
    : 0;

  const clienteNome = vehicle?.customer?.nome || customer?.nome || vehicle?.cliente_nome || vehicle?.responsavel || "";
  const clienteTelefone = vehicle?.customer?.telefone || customer?.telefone || vehicle?.telefone || "";
  const semPlaca = !placa;
  const duplicateCustomer = useMemo(() => {
    if (linkedCustomer?.id || vehicle?.customer_id) return null;
    const document = onlyDigits(form.cpf_cnpj);
    const phone = onlyDigits(form.telefone);
    return (customers as any[]).find((item) =>
      (document && onlyDigits(item.cpf_cnpj || "") === document) ||
      (phone.length >= 8 && onlyDigits(item.telefone || "") === phone),
    ) || null;
  }, [customers, form.cpf_cnpj, form.telefone, linkedCustomer?.id, vehicle?.customer_id]);

  const cadastrar = async () => {
    const parsed = cadastroSchema.safeParse(form);
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message || "Revise os dados informados");
    if (!placa) return toast.error("Informe a placa do veículo");
    setSaving(true);
    try {
      const values = parsed.data;
      let customerId: string | null = linkedCustomer?.id || vehicle?.customer_id || confirmedCustomerId || null;
      if (duplicateCustomer && !customerId) return toast.error("Confirme o vínculo com o cliente já cadastrado");
      const customerPayload = {
        company_id: companyId, nome: values.nome, telefone: values.telefone, cpf_cnpj: values.cpf_cnpj || null,
        email: values.email || null, endereco_cep: values.endereco_cep || null, endereco_rua: values.endereco_rua || null,
        endereco_numero: values.endereco_numero || null, endereco_complemento: values.endereco_complemento || null,
        endereco_bairro: values.endereco_bairro || null, endereco_cidade: values.endereco_cidade || null,
        endereco_uf: values.endereco_uf.toUpperCase() || null,
      };
      if (customerId) {
        const { error } = await (supabase as any).from("pdv_customers").update(customerPayload).eq("id", customerId).eq("company_id", companyId);
        if (error) throw error;
      } else {
        const { data, error } = await (supabase as any)
          .from("pdv_customers")
          .insert(customerPayload)
          .select("id")
          .single();
        if (error) throw error;
        customerId = data.id;
      }
      const vehiclePayload = {
          company_id: companyId,
          placa: formatPlaca(placa),
          marca: values.marca || null, modelo: values.modelo, cor: values.cor || null,
          ano: values.ano ? Number(values.ano) : null, tipo: values.tipo,
          customer_id: customerId,
          responsavel: values.nome, telefone: values.telefone,
          default_service_id: values.default_service_id || null,
          default_value: values.default_value ? Number(values.default_value.replace(",", ".")) : null,
          customer_is_driver: values.customer_is_driver,
          default_driver_name: values.customer_is_driver ? null : values.default_driver_name || null,
          default_driver_phone: values.customer_is_driver ? null : values.default_driver_phone || null,
          observacoes: values.observacoes || null, internal_notes: values.internal_notes || null,
      };
      const request = vehicle?.id
        ? (supabase as any).from("lavajato_vehicles").update(vehiclePayload).eq("id", vehicle.id).eq("company_id", companyId)
        : (supabase as any).from("lavajato_vehicles").insert(vehiclePayload);
      const { data: v, error: vErr } = await request
        .select("*")
        .single();
      if (vErr) throw vErr;
      qc.invalidateQueries({ queryKey: ["lavajato-vehicles", companyId] });
      qc.invalidateQueries({ queryKey: ["lavajato-customers", companyId] });
      toast.success(vehicle?.id ? "Cadastro atualizado!" : "Cliente e veículo cadastrados!");
      setEditing(false);
      onReady({ ...v, customer: { ...linkedCustomer, ...customerPayload, id: customerId } });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao cadastrar");
    } finally {
      setSaving(false);
    }
  };

  const salvarPreferencias = async () => {
    if (!vehicle?.id) return;
    const value = form.default_value.trim() ? Number(form.default_value.replace(",", ".")) : null;
    if (value != null && (Number.isNaN(value) || value < 0)) return toast.error("Informe um valor válido");
    if (!form.customer_is_driver && !form.default_driver_name.trim()) return toast.error("Informe o nome do condutor");
    setSaving(true);
    try {
      const { data, error } = await (supabase as any)
        .from("lavajato_vehicles")
        .update({
          default_service_id: form.default_service_id || null,
          default_value: value,
          customer_is_driver: form.customer_is_driver,
          default_driver_name: form.customer_is_driver ? null : form.default_driver_name.trim() || null,
          default_driver_phone: form.customer_is_driver ? null : form.default_driver_phone.trim() || null,
          observacoes: form.observacoes.trim() || null,
          internal_notes: form.internal_notes.trim() || null,
        })
        .eq("id", vehicle.id)
        .eq("company_id", companyId)
        .select("*")
        .single();
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["lavajato-vehicles", companyId] });
      toast.success("Preferências atualizadas!");
      setEditing(false);
      onReady({ ...vehicle, ...data });
    } catch (error: any) {
      toast.error(error?.message || "Erro ao atualizar preferências");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="text-foreground/80 hover:text-foreground hover:bg-muted/60 -ml-2">
        <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
      </Button>

      <Panel className="text-center bg-gradient-to-b from-card to-muted/40">
        {semPlaca ? (
          <>
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Cliente</p>
            <p className="text-2xl font-bold text-foreground mt-1 truncate">{clienteNome}</p>
            {clienteTelefone && <p className="text-sm text-muted-foreground mt-0.5">{clienteTelefone}</p>}
          </>
        ) : (
          <>
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Placa identificada</p>
            <p className="text-4xl font-mono font-bold tracking-[0.18em] text-foreground mt-1">{formatPlaca(placa)}</p>
          </>
        )}
      </Panel>

      {vehicle && !editing ? (
        <>
          <div className={cn("grid gap-4", contracts.length > 0 && "lg:grid-cols-2")}>
          <Panel className="space-y-3">
            <div className="flex items-center gap-3">
              <LavaJatoVehicleImage kind={vehicleTypeKey(vehicle.tipo)} />
              <div className="min-w-0">
                <p className="font-semibold text-foreground truncate">{clienteNome || "Cliente não informado"}</p>
                <p className="text-sm text-muted-foreground truncate">
                  {[vehicle.marca, vehicle.modelo].filter(Boolean).join(" ") || "Veículo cadastrado"}
                  {vehicle.cor ? ` · ${vehicle.cor}` : ""}
                </p>
              </div>
            </div>
            {clienteTelefone && (
              <p className="flex items-center gap-1.5 text-sm text-foreground/80"><Phone className="h-3.5 w-3.5" /> {clienteTelefone}</p>
            )}
            <div className="flex gap-2 flex-wrap">
              <Chip><Sparkles className="h-3 w-3" /> {historico.length} lavagem(ns)</Chip>
              {media > 0 && <Chip><CreditCard className="h-3 w-3" /> Ticket médio {brl(media)}</Chip>}
            </div>
            {vehicle.default_service_id && (
              <p className="text-xs text-sky-700 dark:text-sky-300">Serviço sugerido: {services.find((s: any) => s.id === vehicle.default_service_id)?.nome || "Serviço cadastrado"}</p>
            )}
            {vehicle.observacoes && <p className="text-xs text-foreground/80">Observações: {vehicle.observacoes}</p>}
          </Panel>
          {contracts.length > 0 && <LavaJatoContractCard contracts={contracts} onPick={(c) => onReady(vehicle, c)} />}
          </div>
          <div className={cn("grid gap-2", contracts.length === 0 && "grid-cols-2")}>
            <Button size="lg" variant="outline" className="h-14 border-border text-foreground hover:bg-muted" onClick={() => setEditing(true)}>Ajustar atendimento</Button>
            {contracts.length === 0 && <Button size="lg" className="h-14 text-base active:scale-[0.98] transition-transform" disabled={contractsLoading} onClick={() => onReady(vehicle)}><Check className="h-5 w-5 mr-2" /> Continuar</Button>}
          </div>
        </>
      ) : vehicle && editing ? (
        <Panel className="space-y-4">
          <div>
            <p className="font-semibold text-foreground">Preferências do atendimento</p>
            <p className="text-xs text-muted-foreground mt-0.5">Ajuste somente o necessário para esta placa.</p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-foreground/80 text-xs">Serviço padrão</Label>
            <ServiceCombobox
              services={services}
              value={form.default_service_id}
              triggerClassName={cn(appInput, "h-12")}
              onChange={(serviceId, selectedService) => {
                if (!serviceId) {
                  setForm((current) => ({ ...current, default_service_id: "", default_value: "" }));
                  return;
                }
                setForm((current) => ({
                  ...current,
                  default_service_id: serviceId,
                  default_value: selectedService?.preco != null ? String(selectedService.preco) : current.default_value,
                }));
              }}
            />
          </div>
          <Field label="Valor padrão (R$)" value={form.default_value} onChange={(v) => setForm({ ...form, default_value: v })} />
          <label className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-muted/60 px-3 py-2 text-sm">
            <Checkbox checked={form.customer_is_driver} onCheckedChange={(checked) => setForm({ ...form, customer_is_driver: checked === true })} />
            O cliente é o condutor padrão
          </label>
          {!form.customer_is_driver && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome do condutor" value={form.default_driver_name} onChange={(v) => setForm({ ...form, default_driver_name: v })} />
              <Field label="Celular do condutor" value={form.default_driver_phone} onChange={(v) => setForm({ ...form, default_driver_phone: v })} />
            </div>
          )}
          <div className="space-y-1.5"><Label className="text-foreground/80 text-xs">Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} className={appInput} rows={3} /></div>
          <div className="space-y-1.5"><Label className="text-foreground/80 text-xs">Observações internas</Label><Textarea value={form.internal_notes} onChange={(e) => setForm({ ...form, internal_notes: e.target.value })} className={appInput} rows={3} /></div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button variant="outline" className="h-12" onClick={() => setEditing(false)} disabled={saving}>Cancelar</Button>
            <Button className="h-12" onClick={salvarPreferencias} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />} Salvar
            </Button>
          </div>
        </Panel>
      ) : semPlaca ? (
        <>
          <Panel className="flex items-center gap-3">
            <LavaJatoVehicleImage kind="item" />
            <div className="min-w-0">
              <p className="text-sm text-foreground/80">
                Lavagem sem veículo para <span className="font-semibold text-foreground">{clienteNome}</span>.
              </p>
              <p className="text-xs text-muted-foreground">Para tapete, carpete e outros itens. Se for um veículo, volte e pesquise pela placa.</p>
            </div>
          </Panel>
          {contracts.length > 0 ? <LavaJatoContractCard contracts={contracts} onPick={(c) => onReady(null, c)} /> : (
          <Button size="lg" className="w-full h-14 text-base active:scale-[0.98] transition-transform" disabled={contractsLoading} onClick={() => onReady(null)}>
            <Check className="h-5 w-5 mr-2" /> Continuar para os serviços
          </Button>)}
        </>
      ) : (
        <Panel className="space-y-3">
          <p className="flex items-center gap-2 font-semibold text-amber-300">
            <User className="h-4 w-4" /> {vehicle ? "Editar cliente e veículo" : "Veículo novo — cadastro completo"}
          </p>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Cliente</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2"><Field label="Nome do cliente *" value={form.nome} onChange={(v) => setForm({ ...form, nome: v })} /></div>
            <Field label="Celular *" value={form.telefone} onChange={(v) => setForm({ ...form, telefone: v })} />
            <Field label="CPF/CNPJ" value={form.cpf_cnpj} onChange={(v) => setForm({ ...form, cpf_cnpj: v })} />
            <div className="col-span-2"><Field label="E-mail" value={form.email} onChange={(v) => setForm({ ...form, email: v })} /></div>
          </div>
          {duplicateCustomer && !confirmedCustomerId && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 space-y-2">
              <p className="text-sm text-amber-200">Encontramos um cadastro de {duplicateCustomer.nome} com o mesmo documento ou celular.</p>
              <Button type="button" variant="outline" className="w-full border-amber-400/30 text-foreground hover:bg-amber-500/15" onClick={() => {
                setConfirmedCustomerId(duplicateCustomer.id);
                setForm((current) => ({
                  ...current, nome: duplicateCustomer.nome || current.nome, telefone: duplicateCustomer.telefone || current.telefone,
                  cpf_cnpj: duplicateCustomer.cpf_cnpj || current.cpf_cnpj, email: duplicateCustomer.email || current.email,
                  endereco_cep: duplicateCustomer.endereco_cep || current.endereco_cep, endereco_rua: duplicateCustomer.endereco_rua || current.endereco_rua,
                  endereco_numero: duplicateCustomer.endereco_numero || current.endereco_numero, endereco_complemento: duplicateCustomer.endereco_complemento || current.endereco_complemento,
                  endereco_bairro: duplicateCustomer.endereco_bairro || current.endereco_bairro, endereco_cidade: duplicateCustomer.endereco_cidade || current.endereco_cidade,
                  endereco_uf: duplicateCustomer.endereco_uf || current.endereco_uf,
                }));
              }}>Usar cadastro existente</Button>
            </div>
          )}
          {confirmedCustomerId && <p className="text-xs text-emerald-700 dark:text-emerald-300">Cliente existente vinculado. Os dados informados serão atualizados.</p>}
          <p className="text-xs uppercase tracking-wide text-muted-foreground pt-2">Endereço</p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="CEP (opcional)" value={form.endereco_cep} onChange={(v) => setForm({ ...form, endereco_cep: v })} />
            <Field label="Estado" value={form.endereco_uf} onChange={(v) => setForm({ ...form, endereco_uf: v.toUpperCase() })} />
            <div className="col-span-2"><Field label="Rua" value={form.endereco_rua} onChange={(v) => setForm({ ...form, endereco_rua: v })} /></div>
            <Field label="Número" value={form.endereco_numero} onChange={(v) => setForm({ ...form, endereco_numero: v })} />
            <Field label="Bairro" value={form.endereco_bairro} onChange={(v) => setForm({ ...form, endereco_bairro: v })} />
            <Field label="Cidade" value={form.endereco_cidade} onChange={(v) => setForm({ ...form, endereco_cidade: v })} />
            <Field label="Complemento" value={form.endereco_complemento} onChange={(v) => setForm({ ...form, endereco_complemento: v })} />
          </div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground pt-2">Veículo</p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Marca" value={form.marca} onChange={(v) => setForm({ ...form, marca: v })} />
            <Field label="Modelo *" value={form.modelo} onChange={(v) => setForm({ ...form, modelo: v })} />
            <Field label="Cor" value={form.cor} onChange={(v) => setForm({ ...form, cor: v })} />
            <Field label="Ano" value={form.ano} onChange={(v) => setForm({ ...form, ano: v.replace(/\D/g, "").slice(0, 4) })} />
            <div className="col-span-2 space-y-1.5">
              <Label className="text-foreground/80 text-xs">Tipo</Label>
              <div className="grid grid-cols-3 gap-2">
                {VEHICLE_TYPES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={vehicleTypeKey(form.tipo) === t.key}
                    onClick={() => setForm({ ...form, tipo: t.key })}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border p-2 text-xs font-medium transition",
                      vehicleTypeKey(form.tipo) === t.key ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary" : "border-border bg-card text-muted-foreground",
                    )}
                  >
                    <LavaJatoVehicleImage kind={t.key} decorative className="h-14 w-full" />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground pt-2">Preferências</p>
          <div className="space-y-1.5">
            <Label className="text-foreground/80 text-xs">Serviço padrão</Label>
            <ServiceCombobox
              services={services}
              value={form.default_service_id}
              triggerClassName={appInput}
              showPrice={false}
              onChange={(serviceId, selectedService) => {
                if (!serviceId) {
                  setForm((current) => ({ ...current, default_service_id: "", default_value: "" }));
                  return;
                }
                setForm((current) => ({
                  ...current,
                  default_service_id: serviceId,
                  default_value: selectedService?.preco != null ? String(selectedService.preco) : "",
                }));
              }}
            />
          </div>
          <Field label="Valor padrão (R$)" value={form.default_value} onChange={(v) => setForm({ ...form, default_value: v })} />
          <label className="flex items-center gap-3 rounded-xl border border-border bg-muted/60 p-3 text-sm">
            <Checkbox checked={form.customer_is_driver} onCheckedChange={(checked) => setForm({ ...form, customer_is_driver: checked === true })} />
            O cliente é o condutor padrão
          </label>
          {!form.customer_is_driver && <div className="grid grid-cols-2 gap-2"><Field label="Nome do condutor" value={form.default_driver_name} onChange={(v) => setForm({ ...form, default_driver_name: v })} /><Field label="Celular do condutor" value={form.default_driver_phone} onChange={(v) => setForm({ ...form, default_driver_phone: v })} /></div>}
          <div className="space-y-1.5"><Label className="text-foreground/80 text-xs">Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} className={appInput} rows={2} /></div>
          <div className="space-y-1.5"><Label className="text-foreground/80 text-xs">Observações internas</Label><Textarea value={form.internal_notes} onChange={(e) => setForm({ ...form, internal_notes: e.target.value })} className={appInput} rows={2} /></div>
          <Button size="lg" className="w-full h-13 active:scale-[0.98] transition-transform" onClick={cadastrar} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
            {vehicle ? "Salvar e continuar" : "Cadastrar e continuar"}
          </Button>
        </Panel>
      )}
    </div>
  );
}

/* ----------------------------- 3. Serviços ----------------------------- */

function ServicosScreen({ companyId, placa, vehicle, customer, contract, initialObs, onBack, onCreated }: any) {
  const { data: services = [] } = useLavaJatoServices(companyId);
  const { data: addons = [] } = useLavaJatoAddons(companyId);
  const { data: drivers = [] } = useLavaJatoDrivers(companyId);
  const createOrder = useCreateOrder(companyId);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  const { data: formas = [] } = useLavaJatoPaymentMethods(companyId);
  const [chosenMethod, setExpectedMethod] = useState("");
  const fiadoOption = formas.find((f) => toDbPaymentMethod(f.value) === "fiado");
  // Lavagem por contrato é sempre A Prazo.
  const expectedMethod = contract ? fiadoOption?.value || "" : chosenMethod;
  const fromContract = useMemo(() => contractServices(contract, services), [contract, services]);
  // Com contrato, só entram os serviços previstos nele (quando o contrato lista serviços).
  const restrict = fromContract.length > 0;
  const allowed = (s: any) => !restrict || fromContract.some((x: any) => x.id === s.id);
  const customerId = vehicle?.customer_id || customer?.id || null;
  const [serviceIds, setServiceIds] = useState<string[]>(() => vehicle?.default_service_id ? [vehicle.default_service_id] : []);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [driverId, setDriverId] = useState("");
  const [desconto, setDesconto] = useState("");
  const [obs, setObs] = useState(initialObs || "");
  const [serviceQuery, setServiceQuery] = useState("");
  const [suggestionApplied, setSuggestionApplied] = useState(!!vehicle?.default_service_id);
  const [suggestedValue, setSuggestedValue] = useState(vehicle?.default_value != null ? String(vehicle.default_value) : "");

  const defaultService = services.find((s: any) => s.id === vehicle?.default_service_id && s.ativo && allowed(s));
  const visibleServices = useMemo(() => {
    const query = serviceQuery.trim().toLocaleLowerCase("pt-BR");
    if (query.length < 2) return [];
    return services
      .filter((service: any) => service.ativo && service.nome?.toLocaleLowerCase("pt-BR").includes(query) && !serviceIds.includes(service.id))
      .slice(0, 8);
  }, [serviceIds, serviceQuery, services]);

  const selServices = services.filter((s: any) => serviceIds.includes(s.id) && allowed(s));
  const selAddons = addons.filter((a: any) => addonIds.includes(a.id));
  // O valor digitado para o serviço principal prevalece; depois o valor do contrato; por fim o preço normal.
  const priceOf = (s: any) =>
    suggestionApplied && s.id === defaultService?.id && suggestedValue !== ""
      ? Number(suggestedValue.replace(",", "."))
      : contractServicePrice(contract, s.service_catalog_id, Number(s.preco || 0));
  const subtotal =
    selServices.reduce((s: number, x: any) => s + priceOf(x), 0) +
    selAddons.reduce((s: number, x: any) => s + Number(x.preco || 0), 0);
  const descNum = Number(String(desconto).replace(",", ".")) || 0;
  const contractDisc = contractDiscount(contract, subtotal);
  const descTotal = Math.round((descNum + contractDisc) * 100) / 100;
  const total = Math.max(0, subtotal - descTotal);

  const toggle = (arr: string[], set: (v: string[]) => void, id: string) =>
    set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const criar = () => {
    if (!selServices.length) return toast.error("Selecione ao menos um serviço");
    const expected = formas.find((f) => f.value === expectedMethod);
    if (!expected) {
      const field = document.getElementById("expected-payment-app");
      field?.scrollIntoView({ block: "center" });
      field?.focus({ preventScroll: true });
      return toast.error("Informe a forma de pagamento prevista.");
    }
    createOrder.mutate(
      {
        vehicle_id: vehicle?.id || null,
        customer_id: customerId,
        contract_id: contract?.id || null,
        cliente_nome: vehicle?.customer?.nome || customer?.nome || vehicle?.cliente_nome || vehicle?.responsavel || null,
        placa: placa ? formatPlaca(placa) : null,
        driver_id: driverId || null,
        forma_pagamento_prevista: expectedPaymentCode(expected.value),
        forma_pagamento_prevista_label: expected.label,
        revenue_generating: expected.gera_receita !== false,
        quilometragem: null,
        combustivel: null,
        observacoes: obs || null,
        desconto_tipo: "valor",
        desconto_valor: descTotal,
        subtotal,
        total,
        items: [
          ...selServices.map((s: any) => ({
            tipo: "servico", service_id: s.id, nome: s.nome, quantidade: 1,
            preco_unitario: priceOf(s), total: priceOf(s),
          })),
          ...selAddons.map((a: any) => ({
            tipo: "adicional", addon_id: a.id, nome: a.nome, quantidade: 1,
            preco_unitario: Number(a.preco || 0), total: Number(a.preco || 0),
          })),
        ],
      } as any,
      { onSuccess: () => onCreated() },
    );
  };

  return (
    <div className="space-y-4 pb-24">
      <Button variant="ghost" size="sm" onClick={onBack} className="text-foreground/80 hover:text-foreground hover:bg-muted/60 -ml-2">
        <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
      </Button>

      <div className="flex items-center justify-between gap-3">
        <LavaJatoVehicleImage kind={washKind({ placa, vehicle_id: vehicle?.id }, vehicle?.tipo)} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Serviços para</p>
          {placa ? (
            <p className="text-xl font-mono font-bold tracking-widest text-foreground">{formatPlaca(placa)}</p>
          ) : (
            <p className="text-xl font-bold text-foreground truncate">{vehicle?.customer?.nome || customer?.nome || "Cliente"}</p>
          )}
        </div>
        <Chip>{selServices.length + addonIds.length} selecionado(s)</Chip>
      </div>

      {contract && (
        <Panel className="flex items-center gap-3 border-primary/30 bg-primary/5 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase text-primary">Contrato</p>
            <p className="truncate font-semibold text-foreground">{contract.title}</p>
            <p className="text-xs text-muted-foreground">{contract.contract_number} · A Prazo</p>
          </div>
          <Button variant="outline" size="sm" onClick={onBack}>Trocar</Button>
        </Panel>
      )}

      <Panel className="space-y-2 border-primary/30 bg-primary/5">
        <Label htmlFor="expected-payment-app" className="flex items-center gap-2 text-sm font-semibold">
          <CreditCard className="h-4 w-4 text-primary" /> Forma de pagamento prevista *
        </Label>
        <Select value={expectedMethod} onValueChange={setExpectedMethod} disabled={!!contract}>
          <SelectTrigger id="expected-payment-app" className={cn(appInput, "h-12")}><SelectValue placeholder="Selecione antes de abrir a lavagem" /></SelectTrigger>
          <SelectContent>{formas.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{contract ? "Definida pelo contrato. Para mudar, volte e prossiga sem contrato." : "Informe agora como o cliente pretende pagar. Se pagar depois, selecione A Prazo. A baixa será feita no pagamento."}</p>
      </Panel>

      {defaultService && suggestionApplied && (
        <Panel className="flex items-center gap-3 border-primary/25 bg-primary/10 p-3">
          <Check className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase text-primary">Serviço principal</p>
            <p className="truncate font-semibold text-foreground">{defaultService.nome}</p>
          </div>
          <div className="w-24">
            <Label className="sr-only">Valor do serviço principal</Label>
            <Input value={suggestedValue} onChange={(e) => setSuggestedValue(e.target.value)} inputMode="decimal" className={cn(appInput, "h-10 text-right")} aria-label="Valor do serviço principal" />
          </div>
        </Panel>
      )}

      {restrict ? (
        <SearchPick id="contract-service-search" title="Serviços do contrato" placeholder="Pesquisar serviço do contrato" showAllUpTo={5} items={fromContract.filter((s: any) => s.id !== defaultService?.id)} selected={serviceIds} priceOf={priceOf} onToggle={(id: string) => toggle(serviceIds, setServiceIds, id)} />
      ) : (<>
      <div className="space-y-2">
        <Label htmlFor="service-search" className="text-sm font-semibold text-foreground/80">Adicionar outro serviço</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="service-search" value={serviceQuery} onChange={(event) => setServiceQuery(event.target.value)} placeholder="Digite o nome do serviço" className={cn(appInput, "h-12 pl-9")} />
        </div>
        {serviceQuery.trim().length > 0 && serviceQuery.trim().length < 2 && <p className="text-xs text-muted-foreground">Digite pelo menos duas letras.</p>}
      </div>
      {visibleServices.length > 0 && (
        <SelectList title="Resultados" items={visibleServices} selected={serviceIds} onToggle={(id: string) => { toggle(serviceIds, setServiceIds, id); setServiceQuery(""); }} />
      )}
      {serviceQuery.trim().length >= 2 && visibleServices.length === 0 && <p className="text-center text-xs text-muted-foreground">Nenhum outro serviço encontrado.</p>}
      {selServices.filter((service: any) => service.id !== defaultService?.id).length > 0 && (
        <SelectList title="Serviços adicionais" items={selServices.filter((service: any) => service.id !== defaultService?.id)} selected={serviceIds} onToggle={(id: string) => toggle(serviceIds, setServiceIds, id)} />
      )}
      </>)}
      {addons.length > 0 && (
        <SearchPick id="addon-search" title="Adicionais" placeholder="Pesquisar adicional" items={addons} selected={addonIds} onToggle={(id: string) => toggle(addonIds, setAddonIds, id)} />
      )}

      {drivers.length > 0 && (
        <div className="space-y-1.5">
          <Label className="text-foreground/80 text-xs">Motorista / condutor</Label>
          <Select value={driverId} onValueChange={setDriverId}>
            <SelectTrigger className={appInput}><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>
              {drivers.map((d: any) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label className="text-foreground/80 text-xs">Desconto (R$)</Label>
        <Input value={desconto} onChange={(e) => setDesconto(e.target.value)} inputMode="decimal" className={appInput} />
        {contractDisc > 0 && <p className="text-xs text-muted-foreground">Desconto do contrato já aplicado: {brl(contractDisc)}</p>}
      </div>

      <div className="space-y-1.5">
        <Label className="text-foreground/80 text-xs">Observações</Label>
        <Textarea value={obs} onChange={(e) => setObs(e.target.value)} className={appInput} rows={2} />
      </div>

      <div className="fixed bottom-[68px] inset-x-0 z-10 px-4 pb-2">
        <Panel className="flex items-center justify-between gap-3 bg-card/95">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Total</p>
            <p className="text-2xl font-bold text-foreground">{brl(total)}</p>
          </div>
          <Button size="lg" className="h-12 active:scale-[0.97] transition-transform" onClick={criar} disabled={createOrder.isPending}>
            {createOrder.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}
            Abrir lavagem
          </Button>
        </Panel>
      </div>
    </div>
  );
}

const plain = (v: string) => (v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

/** Lista compacta: pesquisa para achar o item e mostra só os já escolhidos. */
function SearchPick({ id, title, placeholder, items, selected, onToggle, priceOf, showAllUpTo = 0 }: any) {
  const [query, setQuery] = useState("");
  if (items.length <= showAllUpTo) return <SelectList title={title} items={items} selected={selected} onToggle={onToggle} priceOf={priceOf} />;
  const q = plain(query.trim());
  const chosen = items.filter((i: any) => selected.includes(i.id));
  const results = q.length < 2 ? [] : items.filter((i: any) => !selected.includes(i.id) && plain(i.nome).includes(q)).slice(0, 8);
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-sm font-semibold text-foreground/80">{title}</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input id={id} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder} className={cn(appInput, "h-12 pl-9")} />
      </div>
      {query.trim().length === 1 && <p className="text-xs text-muted-foreground">Digite pelo menos duas letras.</p>}
      {results.length > 0 && <SelectList items={results} selected={selected} priceOf={priceOf} onToggle={(itemId: string) => { onToggle(itemId); setQuery(""); }} />}
      {q.length >= 2 && results.length === 0 && <p className="text-center text-xs text-muted-foreground">Nenhum item encontrado.</p>}
      {chosen.length > 0 && <SelectList items={chosen} selected={selected} priceOf={priceOf} onToggle={onToggle} />}
    </div>
  );
}

function SelectList({ title, items, selected, onToggle, priceOf }: any) {
  return (
    <div className="space-y-2">
      {title && <p className="text-sm font-semibold text-foreground/80">{title}</p>}
      <div className="grid gap-2">
        {items.length === 0 && <p className="text-xs text-muted-foreground">Nenhum item cadastrado.</p>}
        {items.map((s: any) => {
          const on = selected.includes(s.id);
          return (
            <button
              key={s.id}
              onClick={() => onToggle(s.id)}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm transition active:scale-[0.99]",
                on ? "border-primary bg-primary/10 ring-1 ring-primary/20" : "border-border bg-card",
              )}
            >
              <span className={cn(
                "h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition",
                on ? "bg-sky-500 border-sky-400" : "border-border",
              )}>
                {on && <Check className="h-3.5 w-3.5 text-primary-foreground" />}
              </span>
              <span className="flex-1 font-medium text-foreground">{s.nome}</span>
              <span className="text-sm text-foreground/80">{brl(priceOf ? priceOf(s) : Number(s.preco || 0))}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------- 4. Fila -------------------------------- */

const elapsedLabel = (iso?: string | null) => {
  if (!iso) return null;
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)}h ${mins % 60}min`;
};

const hhmm = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : null;

function FilaScreen({ companyId, orders, vehicles, isDark }: { companyId: string; orders: LavaJatoOrder[]; vehicles: any[]; isDark: boolean }) {
  const actions = useOrderActions(companyId);
  const { data: formas = [] } = useLavaJatoPaymentMethods(companyId);
  const { data: addons = [] } = useLavaJatoAddons(companyId);
  const abertas = orders.filter((o) => !["finalizada", "cancelada"].includes(o.status));
  const [starting, setStarting] = useState<LavaJatoOrder | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [canceling, setCanceling] = useState<LavaJatoOrder | null>(null);
  const [motivo, setMotivo] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [addonsDialog, setAddonsDialog] = useState<LavaJatoOrder | null>(null);
  const [, force] = useState(0);
  const tipos = useMemo(() => new Map<string, string>((vehicles || []).map((v: any) => [v.id, v.tipo])), [vehicles]);

  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);


  if (!abertas.length) {
    return (
      <div className="text-center py-20 text-muted-foreground">
        <div className="h-16 w-16 mx-auto rounded-2xl bg-muted/60 border border-border flex items-center justify-center mb-3">
          <Droplets className="h-8 w-8 opacity-50" />
        </div>
        Nenhuma lavagem na fila.
      </div>
    );
  }

  return (
    <div className="divide-y divide-border border-y border-border bg-card">
      {abertas.map((o) => {
        const st = LAVAJATO_STATUS.find((s) => s.key === o.status);
        const espera = !o.inicio_at ? elapsedLabel(o.entrada_at) : null;
        const cron = o.inicio_at ? formatDuration(elapsedSeconds(o)) : null;
        const encerrada = !!o.fim_at;
        return (
          <div key={o.id} className="relative bg-card text-card-foreground">
            <div className="space-y-4 px-6 py-5">
              <div className="flex items-center justify-between gap-3">
                <LavaJatoVehicleImage kind={washKind(o, tipos.get(o.vehicle_id as any))} />
                <div className="min-w-0 flex-1">
                  {o.placa ? (
                    <p className="font-mono text-xl font-bold text-foreground">{formatPlaca(o.placa)}</p>
                  ) : (
                    <p className="text-lg font-bold truncate">{o.cliente_nome || "Sem cliente"}</p>
                  )}
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {formatOrderNumber(o.numero)}{o.placa ? ` · ${o.cliente_nome || "Sem cliente"}` : " · Sem veículo"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="text-lg font-bold text-foreground">{brl(Number(o.total))}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    aria-label={expanded[o.id] === true ? "Fechar detalhes" : "Expandir detalhes"}
                    onClick={() => setExpanded((current) => ({ ...current, [o.id]: current[o.id] === true ? false : true }))}
                  >
                    <ChevronDown className={cn("h-5 w-5 transition-transform", expanded[o.id] === true && "rotate-180")} />
                  </Button>
                </div>
              </div>

              {expanded[o.id] === true && <>
              <LavaJatoOrderOperations order={o} />
              <div className="flex flex-wrap items-center gap-4 border-b border-border pb-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", st?.color)} /> {st?.label}</span>
                {o.pago ? (
                  <span className="flex items-center gap-2"><CreditCard className="h-4 w-4" /> Pago</span>
                ) : o.sale_id ? (
                  <span className="flex items-center gap-2">
                    <Clock className="h-3 w-3" />
                    {Number(o.valor_pago) > 0
                      ? `Fiado parcial · ${brl(Number(o.valor_pago))} de ${brl(Number(o.total))}`
                      : `Fiado · ${brl(Number(o.total))} a receber`}
                  </span>
                ) : (
                  <span className="flex items-center gap-2"><Clock className="h-4 w-4" /> Em aberto</span>
                )}
              </div>

              <div className="space-y-4 border-b border-border pb-4">
                <div className="grid grid-cols-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Entrada</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">{hhmm(o.entrada_at) || "--:--"}</p>
                  </div>
                  <div className="border-x border-border px-5">
                    <p className="text-xs text-muted-foreground">Início</p>
                    <p className={cn("mt-1 text-lg font-semibold tabular-nums", !o.inicio_at && "text-muted-foreground")}>
                      {hhmm(o.inicio_at) || "--:--"}
                    </p>
                  </div>
                  <div className="pl-5">
                    <p className="text-xs text-muted-foreground">Fim</p>
                    <p className={cn("mt-1 text-lg font-semibold tabular-nums", !o.fim_at && "text-muted-foreground")}>
                      {hhmm(o.fim_at) || "--:--"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  {cron ? (
                    <span className="flex items-center gap-2">
                      <Timer className="h-4 w-4" />
                      <span className="tabular-nums font-semibold">{cron}</span>
                      <span>
                        {encerrada ? "tempo total" : o.status === "pausada" ? "pausada" : "em lavagem"}
                      </span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-2"><Clock className="h-4 w-4" /> Aguardando início{espera ? ` · ${espera}` : ""}</span>
                  )}
                  {!!o.tempo_pausa_seg && (
                    <Chip className="text-xs">
                      <Pause className="h-3 w-3" /> {formatDuration(o.tempo_pausa_seg)} parado
                    </Chip>
                  )}
                </div>
              </div>

              {expanded[o.id] === true && (
                <div className="animate-fade-in space-y-3 border-b border-border pb-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium uppercase text-muted-foreground">Serviços da lavagem</p>
                    {(o.lavajato_order_items || []).length === 0 && <p className="text-sm text-foreground/70">Nenhum serviço informado.</p>}
                    {(o.lavajato_order_items || []).map((item: any) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-sm text-foreground">
                        <span className="min-w-0 truncate">{item.nome}{Number(item.quantidade) > 1 ? ` × ${item.quantidade}` : ""}</span>
                        <span className="shrink-0 font-semibold">{brl(Number(item.total))}</span>
                      </div>
                    ))}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="w-full justify-start gap-2 px-0 text-primary hover:bg-transparent"
                    disabled={!!o.sale_id}
                    onClick={() => setAddonsDialog(o)}
                  >
                    {(o.lavajato_order_items || []).some((item: any) => item.tipo === "adicional") ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {(o.lavajato_order_items || []).some((item: any) => item.tipo === "adicional") ? "Editar adicionais" : "Adicionar serviço adicional"}
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-3 divide-x divide-border border-b border-border pb-4">
                {o.status === "aguardando" && (
                  <Action icon={Play} label="Iniciar" onClick={() => setStarting(o)} />
                )}
                {o.status === "em_lavagem" && (
                  <>
                    <Action icon={Pause} label="Pausar" onClick={() => actions.pausar.mutate(o)} />
                    <Action icon={Square} label="Finalizar" onClick={() => actions.finalizar.mutate(o)} />
                  </>
                )}
                {o.status === "pausada" && (
                  <Action icon={Play} label="Retomar" onClick={() => actions.retomar.mutate(o)} />
                )}
                {o.status === "aguardando_retirada" && (
                  <Action icon={CheckCheck} label="Entregar" onClick={() => actions.registrarSaida.mutate(o)} />
                )}
                {!o.sale_id && (
                  <Action icon={CreditCard} label="Receber" onClick={() => setPaying(paying === o.id ? null : o.id)} />
                )}
                {!o.sale_id && o.status !== "cancelada" && (
                  <Button
                    size="lg"
                    variant="secondary"
                    className="w-full bg-transparent text-destructive hover:bg-destructive/10 active:scale-[0.97] transition"
                    onClick={() => {
                      setMotivo("");
                      setCanceling(canceling?.id === o.id ? null : o);
                    }}
                  >
                    <XCircle className="h-4 w-4 mr-2" /> Cancelar
                  </Button>
                )}
              </div>

              {canceling?.id === o.id && (
                <div className="pt-1 animate-fade-in rounded-xl border border-rose-400/25 bg-rose-500/5 p-3 space-y-2">
                  <Label className="text-xs text-rose-200">Motivo do cancelamento</Label>
                  <Textarea
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ex.: cliente desistiu do serviço"
                    className="bg-muted/60 border-border text-foreground placeholder:text-muted-foreground"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      className="bg-muted text-foreground hover:bg-accent border border-border"
                      onClick={() => setCanceling(null)}
                    >
                      Voltar
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={!motivo.trim() || actions.cancelar.isPending}
                      onClick={async () => {
                        await actions.cancelar.mutateAsync({ order: o, motivo: motivo.trim() });
                        setCanceling(null);
                        setMotivo("");
                      }}
                    >
                      {actions.cancelar.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                      Confirmar
                    </Button>
                  </div>
                </div>
              )}

              {paying === o.id && !o.sale_id && (
                <div className="animate-fade-in">
                  <LavaJatoPaymentForm
                    dark={isDark}
                    order={o}
                    formas={formas}
                    onConfirm={(args) => actions.registrarPagamento.mutateAsync(args)}
                    onDone={() => setPaying(null)}
                  />
                </div>
              )}

              {o.pago && o.comprovante_status === "pendente" && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                  <Paperclip className="h-3.5 w-3.5" />
                  <span className="flex-1">Comprovante pendente</span>
                  <label className="cursor-pointer underline">
                    anexar
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) actions.anexarComprovante.mutate({ order: o, file: f });
                      }}
                    />
                  </label>
                </div>
              )}
              </>}
            </div>
          </div>
        );
      })}
      <LavaJatoStartDialog companyId={companyId} order={starting} onClose={() => setStarting(null)} />
      <LavaJatoOrderAddonsDialog
        companyId={companyId}
        order={addonsDialog}
        addons={addons}
        onClose={() => setAddonsDialog(null)}
      />
    </div>
  );
}

function Action({ icon: Icon, label, onClick }: any) {
  return (
    <Button
      size="lg"
      variant="ghost"
      className="w-full rounded-none text-foreground hover:bg-accent active:scale-[0.97] transition"
      onClick={onClick}
    >
      <Icon className="h-4 w-4 mr-2" /> {label}
    </Button>
  );
}
