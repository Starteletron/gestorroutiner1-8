import * as XLSX from "xlsx";

export const CUSTOMER_IMPORT_HEADERS = [
  "nome",
  "razao",
  "cpf_cnpj",
  "tipo_pessoa",
  "inscricao_estadual",
  "indicador_ie",
  "inscricao_municipal",
  "suframa",
  "regime_tributario",
  "codigo_ibge",
  "telefone",
  "email",
  "endereco_rua",
  "endereco_numero",
  "endereco_complemento",
  "endereco_bairro",
  "endereco_cidade",
  "endereco_uf",
  "endereco_cep",
  "latitude",
  "longitude",
  "data_nascimento",
  "observacoes",
  "status_financeiro",
  "responsavel",
  "cargo",
  "data_qualificacao",
  "tipo_loja",
  "status",
  "asc",
  "categoria",
  "cod_prm_matriz",
  "cod_prm_filial",
  "plano_servico",
  "dia_vencimento",
  "usuario_acesso",
  "senha_acesso",
  "mac_dispositivo",
];

export const CUSTOMER_HEADER_LABELS: Record<string, string> = {
  nome: "Nome / Nome Fantasia",
  razao: "Razão Social",
  cpf_cnpj: "CPF / CNPJ",
  tipo_pessoa: "Tipo de Pessoa (fisica/juridica)",
  inscricao_estadual: "Inscrição Estadual",
  indicador_ie: "Indicador IE (1-Contribuinte / 2-Isento / 9-Não Contribuinte)",
  inscricao_municipal: "Inscrição Municipal",
  suframa: "Inscrição SUFRAMA",
  regime_tributario: "Regime Tributário (1-Simples / 3-Normal)",
  codigo_ibge: "Código IBGE Cidade",
  telefone: "Telefone / WhatsApp",
  email: "E-mail",
  endereco_rua: "Endereço / Logradouro",
  endereco_numero: "Número",
  endereco_complemento: "Complemento",
  endereco_bairro: "Bairro",
  endereco_cidade: "Cidade",
  endereco_uf: "UF",
  endereco_cep: "CEP",
  latitude: "Latitude",
  longitude: "Longitude",
  data_nascimento: "Data de Nascimento / Fundação",
  observacoes: "Observações",
  status_financeiro: "Status Financeiro (em_dia/pendente/parcelamento)",
  responsavel: "Responsável / Contato",
  cargo: "Cargo",
  data_qualificacao: "Data de Qualificação",
  tipo_loja: "Tipo da Loja",
  status: "Status",
  asc: "ASC",
  categoria: "Categoria",
  cod_prm_matriz: "Cod PRM Matriz",
  cod_prm_filial: "Cod PRM Filial",
  plano_servico: "Plano / Serviço",
  dia_vencimento: "Dia de Vencimento (1 a 31)",
  usuario_acesso: "Usuário de Acesso",
  senha_acesso: "Senha de Acesso",
  mac_dispositivo: "MAC do Dispositivo",
};

export function generateCustomerImportTemplate(servicesList: string[] = []): Blob {
  const wb = XLSX.utils.book_new();
  const headers = CUSTOMER_IMPORT_HEADERS.map((h) => CUSTOMER_HEADER_LABELS[h] || h);

  const defaultService = servicesList[0] || "Mensalidade Padrão";

  const exampleRow = [
    "Mercado Modelo LTDA",
    "Mercado Modelo Comercial LTDA",
    "12.345.678/0001-90",
    "juridica",
    "123456789",
    "1",
    "98765",
    "",
    "1",
    "3550308",
    "(11) 99999-0000",
    "contato@mercadomodelo.com.br",
    "Avenida Paulista",
    "1000",
    "Sala 101",
    "Bela Vista",
    "São Paulo",
    "SP",
    "01310-100",
    "-23.5614",
    "-46.6559",
    "15/03/2010",
    "Cliente preferencial com faturamento quinzenal",
    "em_dia",
    "João da Silva",
    "Gerente Comercial",
    "01/01/2025",
    "Varejo",
    "Ativo",
    "",
    "Supermercado",
    "001",
    "002",
    defaultService,
    "10",
    "cliente.modelo",
    "Senha@123",
    "00:1A:2B:3C:4D:5E",
  ];

  const ws = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
  ws["!cols"] = headers.map(() => ({ wch: 22 }));

  // Adiciona aba Serviços para suportar lista suspensa
  const safeServices = servicesList.length > 0 ? servicesList : ["Plano Básico", "Plano Intermediário", "Plano Avançado"];
  const servicesData = [["Serviço Cadastrado"], ...safeServices.map((s) => [s])];
  const wsServices = XLSX.utils.aoa_to_sheet(servicesData);
  wsServices["!cols"] = [{ wch: 35 }];
  XLSX.utils.book_append_sheet(wb, wsServices, "Servicos");

  // Validação de dados na coluna plano_servico (índice 33 -> AH)
  const planoColLetter = "AH";
  const serviceRange = `Servicos!$A$2:$A$${safeServices.length + 1}`;
  const dataValidations = [
    {
      sqref: `${planoColLetter}2:${planoColLetter}1000`,
      type: "list",
      operator: "equal",
      formula1: serviceRange,
      showDropDown: true,
    },
  ];
  (ws as any)["!dataValidation"] = dataValidations;

  XLSX.utils.book_append_sheet(wb, ws, "Clientes");

  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export interface CustomerImportRow {
  nome: string;
  data_qualificacao?: string;
  tipo_loja?: string;
  status_import?: string;
  asc?: string;
  categoria?: string;
  cod_prm_matriz?: string;
  cod_prm_filial?: string;
  razao?: string;
  cpf_cnpj?: string;
  tipo_pessoa?: string;
  inscricao_estadual?: string;
  indicador_ie?: string;
  inscricao_municipal?: string;
  suframa?: string;
  regime_tributario?: string;
  codigo_ibge?: string;
  endereco_uf?: string;
  endereco_cidade?: string;
  endereco_rua?: string;
  endereco_complemento?: string;
  endereco_bairro?: string;
  endereco_cep?: string;
  endereco_numero?: string;
  latitude?: string;
  longitude?: string;
  coordenadas?: string;
  data_nascimento?: string;
  observacoes?: string;
  status_financeiro?: string;
  responsavel?: string;
  cargo?: string;
  telefone?: string;
  email?: string;
  plano_servico?: string;
  dia_vencimento?: string;
  usuario_acesso?: string;
  senha_acesso?: string;
  mac_dispositivo?: string;
}

export interface CustomerImportValidation {
  row: number;
  errors: string[];
}

function normalizeHeader(h: string): string {
  const lower = h.toLowerCase().trim()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");

  if (!lower || lower.startsWith("__empty")) return "__skip__";

  const map: Record<string, string> = {
    "nome": "nome",
    "nome fantasia": "nome",
    "nome / nome fantasia": "nome",
    "data de qualificacao": "data_qualificacao",
    "data_qualificacao": "data_qualificacao",
    "tipo da loja": "tipo_loja",
    "tipo_loja": "tipo_loja",
    "status": "status",
    "asc": "asc",
    "categoria": "categoria",
    "cod prm matriz": "cod_prm_matriz",
    "cod_prm_matriz": "cod_prm_matriz",
    "cod prm filial": "cod_prm_filial",
    "cod_prm_filial": "cod_prm_filial",
    "razao": "razao",
    "razao social": "razao",
    "cnpj": "cpf_cnpj",
    "cpf": "cpf_cnpj",
    "cpf/cnpj": "cpf_cnpj",
    "cpf / cnpj": "cpf_cnpj",
    "cpf_cnpj": "cpf_cnpj",
    "tipo de pessoa": "tipo_pessoa",
    "tipo_pessoa": "tipo_pessoa",
    "tipo pessoa": "tipo_pessoa",
    "inscricao estadual": "inscricao_estadual",
    "inscricao_estadual": "inscricao_estadual",
    "ie": "inscricao_estadual",
    "indicador ie": "indicador_ie",
    "indicador_ie": "indicador_ie",
    "indicador da ie": "indicador_ie",
    "inscricao municipal": "inscricao_municipal",
    "inscricao_municipal": "inscricao_municipal",
    "im": "inscricao_municipal",
    "suframa": "suframa",
    "inscricao suframa": "suframa",
    "regime": "regime_tributario",
    "regime tributario": "regime_tributario",
    "regime_tributario": "regime_tributario",
    "codigo ibge": "codigo_ibge",
    "codigo ibge cidade": "codigo_ibge",
    "codigo_ibge": "codigo_ibge",
    "ibge": "codigo_ibge",
    "estado": "endereco_uf",
    "uf": "endereco_uf",
    "endereco_uf": "endereco_uf",
    "cidade": "endereco_cidade",
    "endereco_cidade": "endereco_cidade",
    "endereco": "endereco_rua",
    "endereco_rua": "endereco_rua",
    "logradouro": "endereco_rua",
    "rua": "endereco_rua",
    "complemento": "endereco_complemento",
    "endereco_complemento": "endereco_complemento",
    "bairro": "endereco_bairro",
    "endereco_bairro": "endereco_bairro",
    "cep": "endereco_cep",
    "endereco_cep": "endereco_cep",
    "numero": "endereco_numero",
    "endereco_numero": "endereco_numero",
    "latitude": "latitude",
    "latidute": "latitude",
    "longitude": "longitude",
    "coordenadas": "coordenadas",
    "data nascimento": "data_nascimento",
    "data de nascimento": "data_nascimento",
    "data de nascimento / fundacao": "data_nascimento",
    "data_nascimento": "data_nascimento",
    "nascimento": "data_nascimento",
    "observacoes": "observacoes",
    "observacao": "observacoes",
    "obs": "observacoes",
    "status financeiro": "status_financeiro",
    "status_financeiro": "status_financeiro",
    "responsavel": "responsavel",
    "contato": "responsavel",
    "responsavel / contato": "responsavel",
    "cargo": "cargo",
    "celular": "telefone",
    "telefone": "telefone",
    "telefone / whatsapp": "telefone",
    "whatsapp": "telefone",
    "email": "email",
    "e-mail": "email",
    "plano": "plano_servico",
    "servico": "plano_servico",
    "plano / servico": "plano_servico",
    "plano_servico": "plano_servico",
    "dia de vencimento": "dia_vencimento",
    "dia vencimento": "dia_vencimento",
    "dia de vencimento (1 a 31)": "dia_vencimento",
    "vencimento": "dia_vencimento",
    "dia_vencimento": "dia_vencimento",
    "usuario": "usuario_acesso",
    "usuario de acesso": "usuario_acesso",
    "usuario_acesso": "usuario_acesso",
    "user": "usuario_acesso",
    "login": "usuario_acesso",
    "senha": "senha_acesso",
    "senha de acesso": "senha_acesso",
    "senha_acesso": "senha_acesso",
    "password": "senha_acesso",
    "mac": "mac_dispositivo",
    "mac dispositivo": "mac_dispositivo",
    "mac do dispositivo": "mac_dispositivo",
    "mac_dispositivo": "mac_dispositivo",
  };

  return map[lower] || lower;
}

export function parseCustomerImportFile(file: File): Promise<{ rows: CustomerImportRow[]; errors: CustomerImportValidation[] }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];

        const aoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: "" });

        if (aoa.length < 2) {
          resolve({ rows: [], errors: [{ row: 0, errors: ["Planilha vazia"] }] });
          return;
        }

        const rawHeaders = (aoa[0] as any[]).map((h) => String(h ?? ""));
        const mappedHeaders = rawHeaders.map(normalizeHeader);

        const rows: CustomerImportRow[] = [];
        const errors: CustomerImportValidation[] = [];

        for (let idx = 1; idx < aoa.length; idx++) {
          const rawRow = aoa[idx] as any[];
          const row: Record<string, string> = {};

          mappedHeaders.forEach((mapped, i) => {
            if (mapped === "__skip__") return;
            row[mapped] = String(rawRow[i] ?? "").trim();
          });

          const rowErrors: string[] = [];
          if (!row.nome) {
            rowErrors.push("Nome é obrigatório");
          }

          if (row.dia_vencimento) {
            const dayNum = Number(row.dia_vencimento);
            if (isNaN(dayNum) || dayNum < 1 || dayNum > 31) {
              rowErrors.push("Dia de vencimento deve estar entre 1 e 31");
            }
          }

          if (rowErrors.length > 0) {
            errors.push({ row: idx + 1, errors: rowErrors });
          } else {
            // Build coordenadas from latitude+longitude if separate columns provided
            let coordenadas = row.coordenadas || undefined;
            if (!coordenadas && (row.latitude || row.longitude)) {
              const lat = row.latitude?.trim();
              const lng = row.longitude?.trim();
              if (lat && lng) {
                coordenadas = `${lat},${lng}`;
              }
            }

            const parsed: CustomerImportRow = {
              nome: row.nome,
              data_qualificacao: row.data_qualificacao || undefined,
              tipo_loja: row.tipo_loja || undefined,
              status_import: row.status || undefined,
              asc: row.asc || undefined,
              categoria: row.categoria || undefined,
              cod_prm_matriz: row.cod_prm_matriz || undefined,
              cod_prm_filial: row.cod_prm_filial || undefined,
              razao: row.razao || undefined,
              cpf_cnpj: row.cpf_cnpj || undefined,
              tipo_pessoa: row.tipo_pessoa || undefined,
              inscricao_estadual: row.inscricao_estadual || undefined,
              indicador_ie: row.indicador_ie || undefined,
              inscricao_municipal: row.inscricao_municipal || undefined,
              suframa: row.suframa || undefined,
              regime_tributario: row.regime_tributario || undefined,
              codigo_ibge: row.codigo_ibge || undefined,
              endereco_uf: row.endereco_uf?.toUpperCase() || undefined,
              endereco_cidade: row.endereco_cidade || undefined,
              endereco_rua: row.endereco_rua || undefined,
              endereco_complemento: row.endereco_complemento || undefined,
              endereco_bairro: row.endereco_bairro || undefined,
              endereco_cep: row.endereco_cep || undefined,
              endereco_numero: row.endereco_numero || undefined,
              latitude: row.latitude || undefined,
              longitude: row.longitude || undefined,
              coordenadas,
              data_nascimento: row.data_nascimento || undefined,
              observacoes: row.observacoes || undefined,
              status_financeiro: row.status_financeiro || undefined,
              responsavel: row.responsavel || undefined,
              cargo: row.cargo || undefined,
              telefone: row.telefone || undefined,
              email: row.email || undefined,
              plano_servico: row.plano_servico || undefined,
              dia_vencimento: row.dia_vencimento || undefined,
              usuario_acesso: row.usuario_acesso || undefined,
              senha_acesso: row.senha_acesso || undefined,
              mac_dispositivo: row.mac_dispositivo || undefined,
            };
            rows.push(parsed);
          }
        }

        resolve({ rows, errors });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}
