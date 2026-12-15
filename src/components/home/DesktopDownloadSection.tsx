import { Download, MonitorDown, WifiOff, ShieldCheck, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const items = [
  { icon: ShieldCheck, title: "Login obrigatório", desc: "O PDV só abre após entrar com sua conta." },
  { icon: WifiOff, title: "Vendas offline", desc: "Continue vendendo mesmo sem internet." },
  { icon: RefreshCw, title: "Sincronização automática", desc: "Ao voltar a conexão, tudo sobe para o sistema." },
];

const formatSize = (bytes: number | null | undefined) => {
  if (!bytes) return null;
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(0)} MB`;
};

const DesktopDownloadSection = () => {
  const { data: release, isLoading } = useQuery({
    queryKey: ["app-release-latest"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_releases")
        .select("versao, file_url, file_name, file_size_bytes, publicado_em")
        .eq("ativo", true)
        .eq("plataforma", "windows")
        .order("publicado_em", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const handleDownload = () => {
    if (!release?.file_url) {
      toast.info("O instalador ainda não foi publicado. Em breve estará disponível aqui.");
      return;
    }
    window.open(release.file_url, "_blank", "noopener,noreferrer");
  };

  return (
  <section className="max-w-6xl mx-auto">
    <div className="rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 p-8 md:p-12">
      <div className="grid lg:grid-cols-[1fr_320px] gap-10 items-center">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0284C7]/10 border border-[#0284C7]/20 text-sm font-semibold text-[#0284C7]">
            <MonitorDown className="h-3.5 w-3.5" />
            Versão dedicada ao ponto de venda
          </div>
          <p className="text-slate-600 leading-relaxed">
            Você faz login uma vez e o PDV abre direto, funcionando mesmo sem internet. Os demais
            módulos continuam disponíveis pelo navegador.
          </p>

          <div className="grid sm:grid-cols-3 gap-4">
            {items.map((item, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <item.icon className="h-5 w-5 text-[#0284C7]" />
                <p className="text-sm font-bold text-slate-900 mt-3">{item.title}</p>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-center">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Windows 64 bits</p>
          <p className="text-sm text-slate-600 mt-2">
            {release
              ? `Versão ${release.versao}${
                  release.publicado_em
                    ? ` · ${new Date(`${release.publicado_em}T00:00:00`).toLocaleDateString("pt-BR")}`
                    : ""
                }${formatSize(release.file_size_bytes) ? ` · ${formatSize(release.file_size_bytes)}` : ""}`
              : "Publicação em andamento"}
          </p>
          <button
            onClick={handleDownload}
            disabled={isLoading || !release}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 px-6 py-4 bg-[#0284C7] text-white font-bold rounded-xl hover:bg-[#0369A1] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
            {release ? "Baixar (.zip)" : "Disponível em breve"}
          </button>
          <p className="text-xs text-slate-500 mt-4 leading-relaxed">
            Veja o passo a passo de instalação logo abaixo.
          </p>
        </div>
      </div>
    </div>
  </section>
  );
};

export default DesktopDownloadSection;
