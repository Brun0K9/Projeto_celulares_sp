# Deploy no Vercel — Mapa de Risco Celulares SP

## Por que o deploy "só do dist" não funciona

O app tem duas partes:

1. **Frontend React** (`frontend/`): mapa, busca, UI — estático, o Vercel serve bem.
2. **Backend Flask** (`/api/predict`, `/api/geocode`): faz a **autenticação** no Databricks
   Model Serving (o token nunca pode ir para o navegador) e a busca de endereço.

Se você publicou apenas o `dist/`, o frontend carrega mas toda chamada `/api/*` dá 404.
A solução é portar o backend para uma **função serverless Python do Vercel** —
já feita em `api/index.py`.

## Arquivos do deploy

- `api/index.py` — função serverless com `/api/predict`, `/api/geocode`, `/api/health`
  (mesma lógica do `app_api.py`, sem servir arquivos estáticos).
- `vercel.json` — build do frontend (`frontend/dist`), rota `/api/*` → função Python,
  `maxDuration` 60s (cold start do endpoint de serving).
- `requirements.txt` (raiz) — já contém `flask`, `requests`, `databricks-sdk`.

## Passo a passo

### 1. Service principal de autenticação

O Vercel não pode usar a identidade do Databricks App (o secret dela é gerenciado
pela plataforma). Crie um SP próprio:

1. Databricks → **Settings > Developers > Service principals** → *Create*.
2. Copie o **Application ID** (UUID).
3. Na página do SP → **OAuth secrets** → *Generate secret* → copie (só aparece uma vez).
4. Conceda **CAN_QUERY** no endpoint `svm_crime_risk_celulares_sp` (ou peça ao
   assistente para conceder via API).

### 2. Subir o projeto para o GitHub

Faça push da pasta `app_risco_celulares/` **inteira** (com `frontend/`, `api/`,
`vercel.json`, `requirements.txt`). Não suba apenas o `dist`.

### 3. Importar no Vercel

- **Add New Project** → selecione o repositório.
- **Root Directory**: `app_risco_celulares` (o Vercel lê o `vercel.json` da raiz).
- **Environment Variables** (Production + Preview):

| Variável | Valor |
| --- | --- |
| `DATABRICKS_HOST` | `https://dbc-04544e6d-81e2.cloud.databricks.com` |
| `DATABRICKS_CLIENT_ID` | Application ID do SP criado |
| `DATABRICKS_CLIENT_SECRET` | OAuth secret do SP criado |

### 4. Validar

- `https://<seu-app>.vercel.app/api/health` → deve retornar `m2m_env_present: true`.
- No app: buscar um bairro → deve aparecer a % de risco.

## Avisos importantes

- **Uso público e custos**: publicado no Vercel, **qualquer pessoa** na internet pode
  disparar consultas ao seu endpoint de serving (que tem custo por requisição).
  Sugestões: rate limiting (Vercel WAF), header secreto simples no `api/index.py`,
  e monitoramento de consumo no Databricks.
- **Plano Hobby**: funções Python têm limite de 60s; o cold start do endpoint (~30s)
  cabe, mas o app Databricks nativo continua sendo a opção mais estável.
- **Nominatim**: uso leve é gratuito, mas respeite a política (1 req/s) — para volume
  alto, troque por um provedor de geocoding pago.
