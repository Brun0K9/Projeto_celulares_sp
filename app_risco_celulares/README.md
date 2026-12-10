# App: Mapa de Risco — Roubo/Furto de Celulares (SP)

Databricks App (React + TypeScript + Vite + Tailwind) que visualiza em um mapa
interativo (Leaflet/OpenStreetMap) o risco previsto de roubo/furto de celular por
célula H3 (resolução 8) e período do dia, consultando o endpoint de Model Serving
`svm_crime_risk_celulares_sp`.

## Estrutura

```
app_risco_celulares/
├── app.yaml              # Configuração do Databricks App
├── app_api.py            # Backend Flask: serve o frontend + proxy /api/predict
├── requirements.txt      # Dependências Python do backend
└── frontend/             # React 18 + TypeScript + Vite + Tailwind
    └── src/
        ├── components/
        │   ├── Map/           # MapView, H3Layer, LocationMarker
        │   ├── Controls/      # PeriodSelector, GeolocationButton
        │   └── RiskPanel/     # RiskScore, RiskDetails
        ├── services/          # modelService (via /api), h3Service (h3-js)
        ├── contexts/          # AppContext (Context API)
        ├── types/  utils/
        └── App.tsx
```

## Segurança do token (importante)

**Nenhum token vai para o navegador.** O frontend chama `/api/predict` no
backend; o backend Flask chama o Model Serving com as credenciais
`DATABRICKS_HOST`/`DATABRICKS_TOKEN`, que o Databricks Apps injeta
automaticamente no servidor. Por isso **não existe** `VITE_DATABRICKS_TOKEN`.

## Permissões

A identidade do app (service principal `922188ff-02e7-40f2-866f-853346ccc7f6`,
criado junto com o app) precisa de `CAN_QUERY` no endpoint. **Já concedido em
2026-12-10** via API de permissões (a sintaxe `GRANT EXECUTE ON SERVING
ENDPOINT` não é suportada neste workspace; use a UI do endpoint → Permissions,
ou `PUT /api/2.0/permissions/serving-endpoints/{endpoint_id}` com a lista
completa preservando os grants existentes).

## Desenvolvimento local

```bash
# 1. Backend (na raiz do app)
pip install -r requirements.txt
export DATABRICKS_HOST=https://<workspace>.databricks.com
export DATABRICKS_TOKEN=<token-pessoal>   # apenas para dev local
python app_api.py                          # porta 8080

# 2. Frontend
cd frontend
npm install
npm run dev    # Vite em 5173 com proxy /api -> localhost:8080
```

## Build e deploy

O backend serve `frontend/dist`, então **construa o frontend antes do deploy**:

```bash
cd frontend && npm install && npm run build && cd ..

# Deploy via CLI
databricks apps deploy --app <nome-do-app> .
```

Pela UI: App > Create/Update apontando para esta pasta (após o build).

## Contrato do endpoint (verificado no workspace)

Testado em 2026-12-10 contra `svm_crime_risk_celulares_sp`:

- **Rota de invocação**: `{host}/serving-endpoints/{name}/invocations` (sem o prefixo `/api/2.0`, que retorna 404 neste workspace — o backend tenta as duas).
- **Entrada**: `{"dataframe_records": [{"h3_cell": "88a8100c31fffff", "periodo_dia": "NOITE"}]}` (H3 minúsculo, 15 caracteres, res 8).
- **Saída**: `{"predictions": [0.9314899769103829]}` — lista de floats entre 0 e 1, um por registro (exatamente o score do SVM, sem transformação).
- Exemplos reais: `88a8100c31fffff` + NOITE → 0.9315; + MADRUGADA → 0.8549.
- O notebook `Teste endpoint SVM` (neste repositório) reproduz e valida esse contrato.

## Notas de comportamento

- **Cold start**: a primeira predição pode levar ~30s; timeouts de 90s
  (backend) e 65s (frontend) cobrem isso, com mensagem amigável.
- **Clique no mapa** converte lat/lng → H3 (`h3-js`, `latLngToCell(lat,lng,8)`,
  índice hex minúsculo de 15 caracteres) e consulta o modelo.
- **Troca de período** reconsulta automaticamente a célula selecionada; o mapa
  mostra apenas os hexágonos do período ativo.
- **Geolocalização** é detectada na carga (com permissão do usuário) e o botão
  "Voltar à minha localização" recentraliza o mapa.
- Faixas de cor: verde (0–0.3), amarelo (0.3–0.6), laranja (0.6–0.8),
  vermelho (0.8–1.0).

## Limitações conhecidas

- O mapa exibe somente células efetivamente consultadas (não há um heatmap
  completo do estado; isso exigiria batch scoring pré-computado).
- Geolocalização depende de HTTPS e da permissão do usuário.
- Dados/predições não substituem orientações oficiais de segurança.
