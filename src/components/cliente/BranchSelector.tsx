import { Tables } from "@/integrations/supabase/types";
import { Building2, MapPin, ChevronRight } from "lucide-react";
import startcLogo from "@/assets/startc-logo.png";

type Company = Tables<"companies">;

interface BranchSelectorProps {
  companies: Company[];
  onSelect: (company: Company) => void;
  userName?: string | null;
}

const BranchSelector = ({ companies, onSelect, userName }: BranchSelectorProps) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050505] relative overflow-hidden px-4">
      {/* Ambient background */}
      <div className="absolute inset-0 pointer-events-none">
        <div
          className="absolute -top-32 -right-32 w-[500px] h-[500px] rounded-full"
          style={{ background: "radial-gradient(circle, hsla(207, 70%, 35%, 0.2) 0%, transparent 70%)" }}
        />
        <div
          className="absolute -bottom-32 -left-32 w-[400px] h-[400px] rounded-full"
          style={{ background: "radial-gradient(circle, hsla(207, 70%, 30%, 0.15) 0%, transparent 70%)" }}
        />
      </div>

      <div className="relative z-10 w-full max-w-md">
        {/* Header */}
        <div className="flex flex-col items-center mb-8">
          <img
            src={startcLogo}
            alt="Gestor Routiner"
            className="w-16 h-16 object-contain drop-shadow-[0_0_30px_hsla(207,70%,50%,0.3)] mb-4"
          />
          <h1 className="text-xl font-semibold text-white">
            {userName ? `Olá, ${userName.split(" ")[0]}!` : "Bem-vindo!"}
          </h1>
          <p className="text-white/40 text-sm mt-1">Selecione a filial que deseja acessar</p>
        </div>

        {/* Branch list */}
        <div className="space-y-2">
          {companies.map((company) => {
            const cidade = company.endereco_cidade;
            const uf = company.endereco_uf;
            const location = cidade && uf ? `${cidade}-${uf}` : cidade || uf || null;
            const displayName = company.nome_fantasia || company.razao_social;

            return (
              <button
                key={company.id}
                onClick={() => onSelect(company)}
                className="w-full flex items-center gap-3 p-4 rounded-xl bg-white/[0.06] border border-white/10 hover:bg-white/[0.1] hover:border-sky-400/30 transition-all group text-left"
              >
                <div className="shrink-0 w-10 h-10 rounded-lg bg-sky-500/15 flex items-center justify-center">
                  <Building2 className="h-5 w-5 text-sky-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{displayName}</p>
                  <div className="flex items-center gap-3 mt-0.5">
                    {location && (
                      <span className="flex items-center gap-1 text-xs text-white/40">
                        <MapPin className="h-3 w-3" />
                        {location}
                      </span>
                    )}
                    <span className="text-[11px] text-white/25 font-mono">{company.cnpj}</span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-white/20 group-hover:text-sky-400 transition-colors shrink-0" />
              </button>
            );
          })}
        </div>

        <p className="text-center text-[11px] text-white/15 mt-8">
          {companies.length} filial(is) vinculada(s) ao seu cadastro
        </p>
      </div>
    </div>
  );
};

export default BranchSelector;
