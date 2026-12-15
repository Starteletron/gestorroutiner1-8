import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Building2, Landmark, FileCheck } from "lucide-react";

interface GovAccess {
  prefeitura_login: string;
  prefeitura_senha: string;
  prefeitura_url: string;
  estado_login: string;
  estado_senha: string;
  estado_url: string;
  receita_login: string;
  receita_senha: string;
  receita_codigo_acesso: string;
}

interface GovAccessTabProps {
  value: GovAccess;
  onChange: (value: GovAccess) => void;
}

type GovKey = "prefeitura" | "estado" | "receita";

export function GovAccessTab({ value, onChange }: GovAccessTabProps) {
  const [showPasswords, setShowPasswords] = useState<Record<GovKey, boolean>>({
    prefeitura: false,
    estado: false,
    receita: false,
  });

  const handleChange = (field: keyof GovAccess, newValue: string) => {
    onChange({ ...value, [field]: newValue });
  };

  const togglePassword = (key: GovKey) => {
    setShowPasswords((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const cards: Array<{
    key: GovKey;
    icon: typeof Building2;
    iconColor: string;
    accent: string;
    title: string;
    description: string;
    loginLabel: string;
    loginPlaceholder: string;
    loginField: keyof GovAccess;
    senhaLabel: string;
    senhaField: keyof GovAccess;
    extraLabel: string;
    extraPlaceholder: string;
    extraField: keyof GovAccess;
  }> = [
    {
      key: "prefeitura",
      icon: Building2,
      iconColor: "text-blue-400",
      accent: "border-l-blue-500",
      title: "Prefeitura (NFS-e)",
      description: "Notas fiscais de serviço municipais",
      loginLabel: "Login",
      loginPlaceholder: "CPF, CNPJ ou usuário",
      loginField: "prefeitura_login",
      senhaLabel: "Senha",
      senhaField: "prefeitura_senha",
      extraLabel: "URL do Sistema",
      extraPlaceholder: "https://nfse.prefeitura.gov.br",
      extraField: "prefeitura_url",
    },
    {
      key: "estado",
      icon: Landmark,
      iconColor: "text-emerald-400",
      accent: "border-l-emerald-500",
      title: "SEFAZ (NFe / NFCe)",
      description: "Secretaria da Fazenda Estadual",
      loginLabel: "Login",
      loginPlaceholder: "CPF ou usuário",
      loginField: "estado_login",
      senhaLabel: "Senha",
      senhaField: "estado_senha",
      extraLabel: "URL do Sistema",
      extraPlaceholder: "https://sefaz.ma.gov.br",
      extraField: "estado_url",
    },
    {
      key: "receita",
      icon: FileCheck,
      iconColor: "text-amber-400",
      accent: "border-l-amber-500",
      title: "Receita Federal (e-CAC)",
      description: "Centro Virtual de Atendimento",
      loginLabel: "Login / CPF",
      loginPlaceholder: "CPF do responsável",
      loginField: "receita_login",
      senhaLabel: "Senha Gov.br",
      senhaField: "receita_senha",
      extraLabel: "Cód. Acesso (Simples)",
      extraPlaceholder: "Se houver",
      extraField: "receita_codigo_acesso",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.key}
              className={`rounded-sm border border-[#2A2A2A] border-l-2 ${c.accent} bg-[#111111] p-4 space-y-3`}
            >
              <div className="flex items-start gap-2">
                <Icon className={`h-4 w-4 mt-0.5 ${c.iconColor}`} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground leading-tight">{c.title}</p>
                  <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">{c.description}</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{c.loginLabel}</Label>
                <Input
                  className="h-9 bg-[#0A0A0A] border-[#2A2A2A]"
                  placeholder={c.loginPlaceholder}
                  value={(value[c.loginField] as string) || ""}
                  onChange={(e) => handleChange(c.loginField, e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{c.senhaLabel}</Label>
                <div className="relative">
                  <Input
                    className="h-9 bg-[#0A0A0A] border-[#2A2A2A] pr-9"
                    type={showPasswords[c.key] ? "text" : "password"}
                    placeholder="••••••••"
                    value={(value[c.senhaField] as string) || ""}
                    onChange={(e) => handleChange(c.senhaField, e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => togglePassword(c.key)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPasswords[c.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{c.extraLabel}</Label>
                <Input
                  className="h-9 bg-[#0A0A0A] border-[#2A2A2A]"
                  placeholder={c.extraPlaceholder}
                  value={(value[c.extraField] as string) || ""}
                  onChange={(e) => handleChange(c.extraField, e.target.value)}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-sm border border-l-2 border-[#2A2A2A] border-l-amber-500 bg-[#111111] p-3">
        <p className="text-xs text-amber-200/90">
          <strong className="text-amber-300">Atenção:</strong> credenciais armazenadas com segurança e usadas apenas pela equipe contábil para obrigações fiscais.
        </p>
      </div>
    </div>
  );
}
