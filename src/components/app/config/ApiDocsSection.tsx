import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CodeBlock } from "./CodeBlock";
import { Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { toast } from "sonner";

export const ApiDocsSection = () => {
  const [copiedBaseUrl, setCopiedBaseUrl] = useState(false);
  const [copiedAuth, setCopiedAuth] = useState(false);

  const handleCopy = async (text: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      toast.success("Copiado!");
      setTimeout(() => setter(false), 2000);
    } catch {
      toast.error("Erro ao copiar");
    }
  };

  const baseUrl = "https://qzamachlhwigcdkngwml.supabase.co/functions/v1";
  const authHeader = "Authorization: Bearer alr_sua_chave_aqui";

  const pythonCompanies = `import requests

# Configuração
API_KEY = "alr_sua_chave_aqui"
BASE_URL = "https://qzamachlhwigcdkngwml.supabase.co/functions/v1"

headers = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json"
}

# Buscar todas as empresas
def get_companies(status=None, codigo_dominio=None, limit=100, offset=0):
    params = {"limit": limit, "offset": offset}
    if status:
        params["status"] = status
    if codigo_dominio:
        params["codigo_dominio"] = codigo_dominio
    
    response = requests.get(
        f"{BASE_URL}/api-companies",
        headers=headers,
        params=params
    )
    return response.json()

# Exemplo de uso
if __name__ == "__main__":
    result = get_companies(status="ativo")
    print(f"Total: {result['pagination']['total']}")
    
    for empresa in result["data"]:
        print(f"\\n=== {empresa['razao_social']} ===")
        print(f"CNPJ: {empresa['cnpj']}")`;

  const pythonTomadores = `import requests

API_KEY = "alr_sua_chave_aqui"
BASE_URL = "https://qzamachlhwigcdkngwml.supabase.co/functions/v1"

headers = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json"
}

# Buscar tomadores de uma empresa pelo CNPJ
def get_tomadores(company_cnpj=None, cpf_cnpj=None, ativo=None, limit=100, offset=0):
    params = {"limit": limit, "offset": offset}
    if company_cnpj:
        params["company_cnpj"] = company_cnpj
    if cpf_cnpj:
        params["cpf_cnpj"] = cpf_cnpj
    if ativo is not None:
        params["ativo"] = str(ativo).lower()
    
    response = requests.get(
        f"{BASE_URL}/api-tomadores",
        headers=headers,
        params=params
    )
    return response.json()

# Exemplo de uso
if __name__ == "__main__":
    result = get_tomadores(company_cnpj="50225043000143", ativo=True)
    
    # Verificar se houve erro na resposta
    if "error" in result:
        print(f"Erro: {result['error']} (código: {result.get('code', 'N/A')})")
    else:
        print(f"Total de tomadores: {result['pagination']['total']}")
        
        for tomador in result["data"]:
            print(f"\\n=== {tomador['nome']} ===")
            print(f"CPF/CNPJ: {tomador['cpf_cnpj']}")
            endereco = tomador.get('endereco', {})
            print(f"Endereço: {endereco.get('rua', 'N/A')}, {endereco.get('numero', 'N/A')}")
            print(f"Bairro: {endereco.get('bairro', 'N/A')}")
            print(f"CEP: {endereco.get('cep', 'N/A')}")
            print(f"Cidade/UF: {endereco.get('municipio', 'N/A')}/{endereco.get('uf', 'N/A')}")
            contato = tomador.get('contato', {})
            print(f"Telefone: {contato.get('telefone', 'N/A')}")
            print(f"Email: {contato.get('email', 'N/A')}")
            print(f"Obs: {tomador.get('observacoes', 'N/A')}")
            print(f"Empresa: {tomador['empresa']['razao_social']}")`;

  const jsonTomadores = `{
  "success": true,
  "data": [
    {
      "id": "uuid-do-tomador",
      "nome": "Cliente ABC Ltda",
      "cpf_cnpj": "12345678000190",
      "endereco": {
        "rua": "Av. Principal",
        "numero": "1000",
        "bairro": "Centro",
        "cep": "01310-100",
        "municipio": "São Paulo",
        "uf": "SP"
      },
      "contato": {
        "telefone": "(11) 98765-4321",
        "email": "contato@cliente.com"
      },
      "observacoes": "Cliente desde 2020",
      "ativo": true,
      "empresa": {
        "id": "uuid-da-empresa",
        "razao_social": "Empresa Exemplo Ltda",
        "cnpj": "00000000000100",
        "codigo_dominio": "0001"
      }
    }
  ],
  "pagination": {
    "total": 150,
    "limit": 100,
    "offset": 0,
    "has_more": true
  }
}`;

  const pythonNfse = `import requests

API_KEY = "alr_sua_chave_aqui"
BASE_URL = "https://qzamachlhwigcdkngwml.supabase.co/functions/v1"

headers = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json"
}

# Buscar solicitações de NFS-e
def get_nfse_requests(company_cnpj=None, status="aberta", limit=100, offset=0):
    params = {"limit": limit, "offset": offset, "status": status}
    if company_cnpj:
        params["company_cnpj"] = company_cnpj
    
    response = requests.get(
        f"{BASE_URL}/api-nfse-requests",
        headers=headers,
        params=params
    )
    return response.json()

# Buscar TODAS as solicitações com paginação automática
def get_all_nfse_requests(status="aberta"):
    all_requests = []
    offset = 0
    limit = 100
    
    while True:
        result = get_nfse_requests(status=status, limit=limit, offset=offset)
        if "error" in result:
            print(f"Erro: {result['error']}")
            break
        all_requests.extend(result.get("data", []))
        if not result.get("pagination", {}).get("has_more", False):
            break
        offset += limit
    
    return all_requests

# Exemplo de uso
if __name__ == "__main__":
    # Buscar todas as solicitações em aberto
    solicitacoes = get_all_nfse_requests(status="aberta")
    print(f"Total de solicitações: {len(solicitacoes)}")
    
    for sol in solicitacoes:
        print(f"\\n=== Protocolo: {sol['protocol']} ===")
        print(f"Status: {sol['status']}")
        print(f"Empresa: {sol['empresa']['razao_social']}")
        
        # Dados do Tomador
        tomador = sol.get('tomador', {})
        print(f"\\n📋 TOMADOR:")
        print(f"  Nome: {tomador.get('nome', 'N/A')}")
        print(f"  CPF/CNPJ: {tomador.get('cpf_cnpj', 'N/A')}")
        print(f"  Rua: {tomador.get('rua', 'N/A')}")
        print(f"  Número: {tomador.get('numero', 'N/A')}")
        print(f"  Bairro: {tomador.get('bairro', 'N/A')}")
        print(f"  Cidade: {tomador.get('cidade', 'N/A')}")
        print(f"  UF: {tomador.get('uf', 'N/A')}")
        print(f"  CEP: {tomador.get('cep', 'N/A')}")
        print(f"  E-mail: {tomador.get('email', 'N/A')}")
        print(f"  Telefone: {tomador.get('telefone', 'N/A')}")
        print(f"  Localização: {tomador.get('localizacao', 'N/A')}")
        print(f"  Município Prestação: {tomador.get('municipio_prestacao', 'N/A')}")
        print(f"  UF Prestação: {tomador.get('uf_prestacao', 'N/A')}")
        
        # Dados do Serviço
        servico = sol.get('servico', {})
        print(f"\\n💼 SERVIÇO:")
        print(f"  Descrição: {servico.get('descricao', 'N/A')}")
        valor = servico.get('valor', 0)
        print(f"  Valor: R$ {valor:,.2f}" if valor else "  Valor: N/A")
        print(f"  CNAE: {servico.get('cnae', 'N/A')}")
        print(f"  SubCNAE: {servico.get('sub_cnae', 'N/A')}")
        print(f"  NBS: {servico.get('nbs', 'N/A')}")
        print(f"  Quantidade: {servico.get('quantidade', 'N/A')}")
        
        # Tributação
        print(f"\\n🏛️ TRIBUTAÇÃO:")
        print(f"  Tipo Tributação: {servico.get('tipo_tributacao_label', servico.get('tipo_tributacao', 'N/A'))}")
        print(f"  Tipo Recolhimento: {servico.get('tipo_recolhimento_label', servico.get('tipo_recolhimento', 'N/A'))}")
        
        trib = sol.get('tributacao', {})
        print(f"  Tributação Federal: {trib.get('tributacao_federal', 'N/A')}")
        print(f"  Alíquota ISS: {trib.get('aliquota_iss', 'N/A')}")
        print(f"  ISSQN Suspenso: {'Sim' if trib.get('issqn_suspenso') else 'Não'}")
        print(f"  ISSQN Retido Tomador: {'Sim' if trib.get('issqn_retido_tomador') else 'Não'}")
        
        # Prestador
        prestador = sol.get('prestador', {})
        if prestador.get('simples_nacional') is not None:
            print(f"\\n🏢 PRESTADOR:")
            print(f"  Simples Nacional: {'Sim' if prestador.get('simples_nacional') else 'Não'}")
            print(f"  Regime Tributário: {prestador.get('regime_tributario', 'N/A')}")
        
        if sol.get('observacoes'):
            print(f"\\n📝 Observações: {sol['observacoes']}")`;

  const jsonNfse = `{
  "success": true,
  "data": [
    {
      "id": "uuid-da-solicitacao",
      "protocol": "SOL-20260131-00042",
      "status": "aberta",
      "empresa": {
        "id": "uuid-da-empresa",
        "razao_social": "Empresa Exemplo Ltda",
        "cnpj": "12345678000190",
        "cpf": null,
        "codigo_dominio": "0001"
      },
      "prestador": {
        "razao_social": "Empresa Exemplo Ltda",
        "cnpj": "12345678000190",
        "regime_tributario": "Simples Nacional",
        "simples_nacional": true
      },
      "tomador": {
        "nome": "BNC MERCADO NATURAL LTDA",
        "cpf_cnpj": "38028236000109",
        "rua": "Rua doutor Hamilton Prado",
        "numero": "367",
        "bairro": "centro",
        "cidade": "Franco da Rocha",
        "uf": "SP",
        "cep": "07801000",
        "email": "soc01@planercontabilidade.com",
        "telefone": "1145212993",
        "localizacao": "Brasil",
        "municipio_prestacao": "São Luis",
        "uf_prestacao": "MA"
      },
      "servico": {
        "descricao": "Marketing",
        "valor": 1200.00,
        "cnae": "731900300",
        "sub_cnae": "170601",
        "nbs": "114061100",
        "quantidade": 1,
        "tipo_tributacao": "tributavel_sn",
        "tipo_tributacao_label": "Tributável S.N.",
        "tipo_recolhimento": "proprio",
        "tipo_recolhimento_label": "Próprio"
      },
      "tributacao": {
        "aliquota_iss": null,
        "aliquota_pis": null,
        "aliquota_cofins": null,
        "aliquota_csll": null,
        "tributacao_federal": "00 – Nenhum",
        "reducao_base": null,
        "issqn_suspenso": false,
        "issqn_retido_tomador": false,
        "issqn_beneficio_municipal": false
      },
      "observacoes": null,
      "created_at": "2026-01-31T14:43:00.000Z",
      "updated_at": "2026-01-31T14:43:00.000Z"
    }
  ],
  "pagination": {
    "total": 5,
    "limit": 100,
    "offset": 0,
    "has_more": false
  }
}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Documentação da API</CardTitle>
        <CardDescription>
          Como utilizar as chaves de API para acessar dados do sistema
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Base URL */}
        <div>
          <h4 className="font-medium mb-2">Base URL</h4>
          <div className="flex items-center gap-2 bg-muted p-3 rounded">
            <code className="flex-1 text-xs">{baseUrl}</code>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => handleCopy(baseUrl, setCopiedBaseUrl)}
            >
              {copiedBaseUrl ? (
                <Check className="h-3.5 w-3.5 text-green-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>

        {/* Autenticação */}
        <div>
          <h4 className="font-medium mb-2">Autenticação</h4>
          <p className="text-sm text-muted-foreground mb-2">
            Inclua a chave de API no header de todas as requisições:
          </p>
          <div className="flex items-center gap-2 bg-muted p-3 rounded">
            <code className="flex-1 text-xs">{authHeader}</code>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => handleCopy(authHeader, setCopiedAuth)}
            >
              {copiedAuth ? (
                <Check className="h-3.5 w-3.5 text-green-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>

        {/* Endpoints */}
        <div>
          <h4 className="font-medium mb-2">Endpoints Disponíveis</h4>
          <div className="space-y-3 text-sm">
            <div className="p-3 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="outline" className="text-xs bg-green-100 text-green-800 border-green-300">GET</Badge>
                <code className="font-medium">/api-companies</code>
              </div>
              <p className="text-muted-foreground text-xs mb-2">Lista empresas com dados completos: sócios, acessos GOV, diretórios e endereços</p>
              <div className="text-xs space-y-1">
                <p><strong>Parâmetros:</strong></p>
                <ul className="list-disc list-inside text-muted-foreground ml-2">
                  <li><code>id</code> - Filtrar por ID específico</li>
                  <li><code>cnpj</code> - Filtrar por CNPJ</li>
                  <li><code>codigo_dominio</code> - Filtrar por código Domínio</li>
                  <li><code>status</code> - Filtrar por status (ativo, inativo)</li>
                  <li><code>limit</code> - Limite de resultados (padrão: 100)</li>
                  <li><code>offset</code> - Paginação</li>
                </ul>
              </div>
            </div>

            <div className="p-3 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="outline" className="text-xs bg-green-100 text-green-800 border-green-300">GET</Badge>
                <code className="font-medium">/api-tomadores</code>
              </div>
              <p className="text-muted-foreground text-xs mb-2">Lista tomadores (clientes) com dados cadastrais, endereço e contato</p>
              <div className="text-xs space-y-1">
                <p><strong>Parâmetros:</strong></p>
                <ul className="list-disc list-inside text-muted-foreground ml-2">
                  <li><code>company_id</code> - Filtrar por ID da empresa</li>
                  <li><code>company_cnpj</code> - Filtrar por CNPJ da empresa</li>
                  <li><code>codigo_dominio</code> - Filtrar por código Domínio da empresa</li>
                  <li><code>cpf_cnpj</code> - Buscar tomador específico por CPF/CNPJ</li>
                  <li><code>ativo</code> - Filtrar por status (true/false)</li>
                  <li><code>limit</code> - Limite de resultados (padrão: 100)</li>
                  <li><code>offset</code> - Paginação</li>
                </ul>
              </div>
            </div>

            <div className="p-3 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="outline" className="text-xs bg-green-100 text-green-800 border-green-300">GET</Badge>
                <code className="font-medium">/api-nfse-requests</code>
              </div>
              <p className="text-muted-foreground text-xs mb-2">Lista solicitações de NFS-e (Nota Fiscal de Serviço) com dados extraídos do tomador e serviço</p>
              <div className="text-xs space-y-1">
                <p><strong>Parâmetros:</strong></p>
                <ul className="list-disc list-inside text-muted-foreground ml-2">
                  <li><code>company_id</code> - Filtrar por ID da empresa</li>
                  <li><code>company_cnpj</code> - Filtrar por CNPJ da empresa</li>
                  <li><code>codigo_dominio</code> - Filtrar por código Domínio da empresa</li>
                  <li><code>status</code> - Filtrar por status: aberta (padrão), concluida, em_andamento</li>
                  <li><code>limit</code> - Limite de resultados (padrão: 100)</li>
                  <li><code>offset</code> - Paginação</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Exemplos de Código */}
        <div className="space-y-4">
          <h4 className="font-medium">Exemplos de Código</h4>
          
          <CodeBlock
            title="Python - Empresas"
            language="python"
            code={pythonCompanies}
          />

          <CodeBlock
            title="Python - Tomadores"
            language="python"
            code={pythonTomadores}
          />

          <CodeBlock
            title="Resposta JSON - Tomadores"
            language="json"
            code={jsonTomadores}
          />

          <CodeBlock
            title="Python - Solicitações NFS-e"
            language="python"
            code={pythonNfse}
          />

          <CodeBlock
            title="Resposta JSON - NFS-e"
            language="json"
            code={jsonNfse}
          />
        </div>
      </CardContent>
    </Card>
  );
};
