# CORS da API Central SEFAZ (FastAPI) para o GestorRoutine

Frontend: `https://gestorroutiner.com`
API: `https://robo.gestorroutiner.com`

O navegador só entrega a resposta de `GET /health` ao JavaScript do GestorRoutine se a API
responder com `Access-Control-Allow-Origin: https://gestorroutiner.com`. Quando o CORS não
autoriza a origem, o `fetch` falha com `TypeError: Failed to fetch` — o mesmo sintoma de
"API fora do ar". Por isso o teste de conexão do sistema agora separa as etapas
(URL → `/health` → status → versão → token → `/diagnostico`) e mostra "CORS bloqueando"
quando a falha acontece antes de qualquer resposta HTTP.

## Correção no backend (main.py da API FastAPI)

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="API Central SEFAZ", version="3.0.1")

ALLOWED_ORIGINS = [
    "https://gestorroutiner.com",
    "https://www.gestorroutiner.com",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,          # nunca use ["*"] com autenticação Bearer
    allow_credentials=False,                # o token vai no cabeçalho Authorization, não em cookie
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
    expose_headers=["Content-Disposition"], # necessário para o download de XML/ZIP/XLSX
    max_age=600,
)
```

Observações:

- O `CORSMiddleware` do Starlette responde sozinho ao preflight `OPTIONS`; não crie uma rota
  `OPTIONS` manual para os mesmos caminhos, senão os cabeçalhos CORS saem duplicados.
- Se houver proxy reverso (Nginx/Traefik/Caddy) na frente do Uvicorn, não adicione
  `add_header Access-Control-Allow-Origin` nele: deixe o cabeçalho apenas com o FastAPI.
- Em ambiente de pré-visualização do Lovable, a origem é diferente; se precisar testar por lá,
  acrescente a origem da prévia à lista `ALLOWED_ORIGINS` (nunca `"*"`).

## Verificação rápida (linha de comando)

```bash
curl -i -X OPTIONS https://robo.gestorroutiner.com/health \
  -H "Origin: https://gestorroutiner.com" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: authorization"

curl -i https://robo.gestorroutiner.com/health -H "Origin: https://gestorroutiner.com"
```

A resposta deve conter `access-control-allow-origin: https://gestorroutiner.com`.
