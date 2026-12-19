import type { SefazConsulta, SefazDocumento, SefazFormato } from "@/lib/central-rules";

/** Contratos reais da API Central SEFAZ (FastAPI). Campos opcionais são tratados sem quebrar a tela. */

export interface SefazHealth {
  status?: string; version?: string; robot_exists?: boolean; token_configured?: boolean; time?: string;
}

export interface SefazDiagnostic {
  version?: string; robot_path?: string; robot_exists?: boolean; chrome_available?: boolean; playwright_installed?: boolean;
  key_protected?: boolean; headless?: boolean; timeout?: number; disk_free?: number | string; active_run?: unknown; queue_size?: number;
  [key: string]: unknown;
}

export interface SefazCompany {
  cnpj: string; nome?: string | null; ativo?: boolean | null; certificate?: boolean | null; has_certificate?: boolean | null;
  [key: string]: unknown;
}

export interface SefazRobotRequest {
  cnpj: string; competencia: string; consulta: SefazConsulta; documento: SefazDocumento; formato: SefazFormato;
}

export interface SefazRobotStartResponse {
  message?: string; run_id?: string; status?: string; posicao_na_fila?: number | null; [key: string]: unknown;
}

export interface SefazRunFile {
  filename?: string; name?: string; size?: number; xml_count?: number; [key: string]: unknown;
}

export interface SefazRunStatus {
  run_id?: string; cnpj?: string; company_name?: string | null; competencia?: string; consulta?: string; documento?: string | null;
  formato?: string | null; status?: string; created_at?: string | null; started_at?: string | null; finished_at?: string | null;
  updated_at?: string | null; files?: SefazRunFile[] | null; file_count?: number | null; error?: string | null;
  message?: string | null; robot_message?: string | null; warnings?: string[] | null; posicao_na_fila?: number | null;
  [key: string]: unknown;
}

export interface SefazRobotGeneralStatus {
  active_run?: SefazRunStatus | null; queue_size?: number; queue?: unknown[]; [key: string]: unknown;
}

export interface SefazDocumentsResponse {
  cnpj?: string; files?: string[] | SefazRunFile[]; documents?: unknown[]; runs?: unknown[]; [key: string]: unknown;
}

export interface SefazDownloadsResponse {
  files?: unknown[]; downloads?: unknown[]; [key: string]: unknown;
}
