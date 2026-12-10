# 🚀 Guia de Build — Mapa de Risco Celulares SP

## ⚠️ Importante
O ambiente Databricks Workspace **não tem Node.js/npm instalado**.
O build do frontend é feito **localmente** (ou via Docker) e o `dist/`
volta para o workspace. O backend Flask e o notebook de teste do endpoint
rodam dentro do Databricks normalmente.

---

## 🧪 Testar o endpoint dentro do Databricks (sem Node)

Abra o notebook **`Teste endpoint SVM`** (nesta pasta) e execute as células:

- Converte pontos de SP em células H3 res-8 (mesma lógica do frontend);
- Consulta `svm_crime_risk_celulares_sp` via SDK (4 períodos × 3 pontos);
- Valida a chamada REST crua idêntica à do `app_api.py` (rota sem `/api/2.0`);
- Testa predição em lote.

Usa a autenticação do próprio notebook — **não precisa de token**.

---

## 📦 Build do frontend (Opção 1: local, recomendado)

```bash
# 1. Baixar a pasta do app
databricks workspace export-dir \
  /Users/felipek0606@gmail.com/Projeto_celulares_sp/app_risco_celulares \
  ./app_risco_celulares

# 2. Instalar dependências e buildar
cd app_risco_celulares/frontend
npm install
npm run build   # gera dist/ (inclui checagem TypeScript)

# 3. Subir o build de volta
databricks workspace import-dir \
  ./dist \
  /Users/felipek0606@gmail.com/Projeto_celulares_sp/app_risco_celulares/frontend/dist \
  --overwrite
```

## 📦 Opção 2: Docker (sem instalar Node na máquina)

```bash
cd app_risco_celulares
docker run --rm -v "$(pwd)/frontend:/app" -w /app node:18-alpine \
  sh -c "npm install && npm run build"
# depois suba o dist/ como acima (import-dir ou upload pela UI)
```

---

## 💻 Desenvolvimento local (na sua máquina)

### Backend (Flask, porta 8080)
```bash
cd app_risco_celulares
pip install -r requirements.txt

# Credenciais apenas para dev local (no app deployado, o Databricks injeta)
export DATABRICKS_HOST=https://dbc-04544e6d-81e2.cloud.databricks.com
export DATABRICKS_TOKEN=<seu PAT>   # precisa de permissão no endpoint

python app_api.py
```

### Frontend (Vite, porta 5173 — proxy /api já configurado)
```bash
cd frontend
npm install
npm run dev
```

---

## 🤖 Deploy 100% dentro do Databricks (via assistente)

Já validado: o build não precisa da sua máquina. O assistente baixa o Node.js
oficial (v20.18.1, linux-arm64) do nodejs.org no compute serverless, roda
`npm install && npm run build` em `/tmp` e copia só o `dist/` de volta ao
repositório — depois `databricks apps deploy` direto. Peça ao assistente:
"faça o build e deploy do app dentro do Databricks".

App: `app-risco-celulares` · URL: https://app-risco-celulares-7474659941882167.aws.databricksapps.com

---

## 🎯 Deploy no Databricks Apps

Com `frontend/dist/` presente no workspace:

```bash
databricks apps deploy app-risco-celulares \
  --source-code-path /Users/felipek0606@gmail.com/Projeto_celulares_sp/app_risco_celulares \
  --config-file app.yaml
```

Ou pela UI: **Apps > Create App**, apontando para a pasta acima.

A cada mudança no frontend: repita o build + `import-dir` + deploy.

---

## ❓ FAQ

**O build é obrigatório?** Sim — o Flask serve `frontend/dist/`.

**Preciso de token no frontend?** Não. O frontend chama `/api/predict`;
quem autentica no serving é o backend (credenciais injetadas no runtime).

**Predição fora de 0–1?** O SVM retorna score entre 0 e 1; o backend
limita o valor a [0,1] por segurança.

**404 ao chamar o endpoint?** Neste workspace a rota correta é
`/serving-endpoints/{name}/invocations` **sem** o prefixo `/api/2.0`
(o backend já tenta as duas).
