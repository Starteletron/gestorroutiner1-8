import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  empresa: any;
  companyId: string;
  onSaved?: () => void;
}

type Tab = "endereco" | "telefones" | "inscricoes" | "nf-produto" | "nf-servico" | "pdv";

const TABS: { id: Tab; label: string }[] = [
  { id: "endereco", label: "Endereço" },
  { id: "telefones", label: "Telefones e E-mail" },
  { id: "inscricoes", label: "Inscrições, CNAE e Outros" },
  { id: "nf-produto", label: "Nota Fiscal de Produto" },
  { id: "nf-servico", label: "Nota Fiscal de Serviço" },
  { id: "pdv", label: "PDV" },
];

const L = ({ children }: { children: React.ReactNode }) => (
  <label className="block text-[11px] text-muted-foreground mb-0.5">{children}</label>
);

const I = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className="w-full h-8 px-2 text-sm bg-background border border-input rounded-sm focus:outline-none focus:ring-1 focus:ring-primary"
  />
);

export function DadosMinhaEmpresaForm({ empresa, companyId, onSaved }: Props) {
  const [tab, setTab] = useState<Tab>("endereco");
  const [f, setF] = useState<any>(empresa || {});
  const [saving, setSaving] = useState(false);

  useEffect(() => setF(empresa || {}), [empresa]);

  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));

  const save = async () => {
    if (!companyId || companyId === "undefined") {
      toast.error("Não foi possível identificar a empresa. Atualize a página e tente novamente.");
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.from("companies").update({
        razao_social: f.razao_social,
        nome_fantasia: f.nome_fantasia,
        cnpj: f.cnpj,
        telefone: f.telefone,
        email: f.email,
        endereco_rua: f.endereco_rua,
        endereco_numero: f.endereco_numero,
        endereco_bairro: f.endereco_bairro,
        endereco_complemento: f.endereco_complemento,
        endereco_cidade: f.endereco_cidade,
        endereco_uf: f.endereco_uf,
        endereco_cep: f.endereco_cep,
        inscricao_estadual: f.inscricao_estadual,
        inscricao_municipal: f.inscricao_municipal,
        cnae_principal: f.cnae_principal,
        regime_tributario: f.regime_tributario || null,
        login_2fa_copy_admin: !!f.login_2fa_copy_admin,
        login_2fa_admin_email: f.login_2fa_copy_admin ? (f.login_2fa_admin_email || null) : null,
      }).eq("id", companyId);

      if (error) throw error;
      toast.success("Dados salvos");
      onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar os dados");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); save(); }}
      className="space-y-4 text-sm"
    >
      {/* Top row: Razão Social + CNPJ */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-4">
        <div>
          <L>Razão Social</L>
          <I value={f.razao_social || ""} onChange={(e) => set("razao_social", e.target.value)} />
        </div>
        <div>
          <L>CNPJ</L>
          <I value={f.cnpj || ""} onChange={(e) => set("cnpj", e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_80px_120px_1fr] gap-3">
        <div>
          <L>Nome Fantasia</L>
          <I value={f.nome_fantasia || ""} onChange={(e) => set("nome_fantasia", e.target.value)} />
        </div>
        <div>
          <L>DDD</L>
          <I value={f.ddd || ""} onChange={(e) => set("ddd", e.target.value)} />
        </div>
        <div>
          <L>Telefone</L>
          <I value={f.telefone || ""} onChange={(e) => set("telefone", e.target.value)} />
        </div>
        <div>
          <L>Nome do Contato</L>
          <I value={f.nome_contato || ""} onChange={(e) => set("nome_contato", e.target.value)} />
        </div>
      </div>

      {/* Sub tabs */}
      <div className="flex gap-4 border-b border-border overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={
              "py-2 text-sm whitespace-nowrap border-b-2 -mb-px transition-colors " +
              (tab === t.id ? "border-primary text-foreground font-semibold" : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "endereco" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_140px] gap-3">
            <div><L>Endereço</L><I value={f.endereco_rua || ""} onChange={(e) => set("endereco_rua", e.target.value)} /></div>
            <div><L>Número</L><I value={f.endereco_numero || ""} onChange={(e) => set("endereco_numero", e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><L>Bairro</L><I value={f.endereco_bairro || ""} onChange={(e) => set("endereco_bairro", e.target.value)} /></div>
            <div><L>Complemento</L><I value={f.endereco_complemento || ""} onChange={(e) => set("endereco_complemento", e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[100px_1fr_200px] gap-3">
            <div><L>Estado</L><I value={f.endereco_uf || ""} onChange={(e) => set("endereco_uf", e.target.value)} /></div>
            <div><L>Cidade</L><I value={f.endereco_cidade || ""} onChange={(e) => set("endereco_cidade", e.target.value)} /></div>
            <div><L>CEP</L><I value={f.endereco_cep || ""} onChange={(e) => set("endereco_cep", e.target.value)} /></div>
          </div>
        </div>
      )}

      {tab === "telefones" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><L>Telefone Principal</L><I value={f.telefone || ""} onChange={(e) => set("telefone", e.target.value)} /></div>
            <div><L>E-mail</L><I type="email" value={f.email || ""} onChange={(e) => set("email", e.target.value)} /></div>
          </div>

          <div className="rounded-md border border-border p-3 space-y-2">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1"
                checked={!!f.login_2fa_copy_admin}
                onChange={(e) => set("login_2fa_copy_admin", e.target.checked)}
              />
              <span>
                <span className="text-sm font-medium text-foreground">
                  Enviar código de verificação também para o admin
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  O código de acesso (2FA) dos usuários desta empresa também será enviado para o e-mail administrativo.
                </span>
              </span>
            </label>

            {f.login_2fa_copy_admin && (
              <div className="max-w-md">
                <L>E-mail do admin (cópia do código)</L>
                <I
                  type="email"
                  placeholder="gestaodecontabilidad3@gmail.com"
                  value={f.login_2fa_admin_email || ""}
                  onChange={(e) => set("login_2fa_admin_email", e.target.value)}
                />
                <span className="block text-[11px] text-muted-foreground mt-1">
                  Se ficar em branco, a cópia vai para o e-mail da empresa.
                </span>
              </div>
            )}
          </div>
        </div>
      )}


      {tab === "inscricoes" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><L>Inscrição Estadual</L><I value={f.inscricao_estadual || ""} onChange={(e) => set("inscricao_estadual", e.target.value)} /></div>
            <div><L>Inscrição Municipal</L><I value={f.inscricao_municipal || ""} onChange={(e) => set("inscricao_municipal", e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><L>CNAE Principal</L><I value={f.cnae_principal || ""} onChange={(e) => set("cnae_principal", e.target.value)} /></div>
            <div>
              <L>Regime Tributário</L>
              <select
                value={f.regime_tributario || ""}
                onChange={(e) => set("regime_tributario", e.target.value)}
                className="w-full h-8 px-2 text-sm bg-background border border-input rounded-sm focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Selecione...</option>
                <option value="simples_nacional">Simples Nacional</option>
                <option value="mei">MEI</option>
                <option value="lucro_presumido">Lucro Presumido</option>
                <option value="lucro_real">Lucro Real</option>
                <option value="regime_normal">Regime Normal</option>
              </select>
            </div>
          </div>
        </div>

      )}

      {tab === "nf-produto" && (
        <p className="text-sm text-muted-foreground py-4">Configurações de emissão de NF-e de produto disponíveis em Finanças &gt; Emissão Fiscal.</p>
      )}
      {tab === "nf-servico" && (
        <p className="text-sm text-muted-foreground py-4">Configurações de NFS-e disponíveis em Finanças &gt; Emissão Fiscal.</p>
      )}
      {tab === "pdv" && (
        <p className="text-sm text-muted-foreground py-4">Configurações do PDV no portal do cliente.</p>
      )}

      <button type="submit" disabled={saving} className="hidden" aria-hidden />
    </form>
  );
}
