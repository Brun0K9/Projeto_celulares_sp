"""
Backend serverless (Vercel) — Mapa de Risco — Roubo/Furto de Celulares (SP).

Mesma lógica do app_api.py do Databricks App, adaptada para serverless:
- /api/predict : proxy autenticado (OAuth M2M) ao endpoint de Model Serving.
- /api/geocode : busca de bairro/endereço via Nominatim (limitado ao estado de SP).
- /api/health  : diagnóstico.

Variáveis de ambiente (Vercel > Settings > Environment Variables):
  DATABRICKS_HOST=https://dbc-04544e6d-81e2.cloud.databricks.com
  DATABRICKS_CLIENT_ID=<application id do service principal criado>
  DATABRICKS_CLIENT_SECRET=<oauth secret gerado para o SP>
O service principal precisa de CAN_QUERY no endpoint svm_crime_risk_celulares_sp.

AVISO: publicado no Vercel, qualquer pessoa na internet pode disparar consultas
ao seu endpoint — adicione rate limiting e monitore o consumo.
"""
import logging
import os
import re

import requests
from flask import Flask, jsonify, request

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("vercel_api")

MODEL_ENDPOINT = os.environ.get("MODEL_SERVING_ENDPOINT", "svm_crime_risk_celulares_sp")
REQUEST_TIMEOUT_S = 60  # alinhado ao maxDuration do vercel.json

# Índice H3 resolução 8: 15 caracteres hex, começa com '8'.
H3_CELL_RE = re.compile(r"^8[0-9a-f]{14}$")
VALID_PERIODOS = {"MADRUGADA", "MANHA", "TARDE", "NOITE"}

app = Flask(__name__)


def _make_client():
    """WorkspaceClient via OAuth M2M (client credentials do service principal)."""
    from databricks.sdk import WorkspaceClient
    from databricks.sdk.core import Config

    host = os.environ.get("DATABRICKS_HOST", "").rstrip("/")
    client_id = os.environ.get("DATABRICKS_CLIENT_ID", "")
    client_secret = os.environ.get("DATABRICKS_CLIENT_SECRET", "")
    if not (host and client_id and client_secret):
        raise RuntimeError(
            "Configure DATABRICKS_HOST, DATABRICKS_CLIENT_ID e DATABRICKS_CLIENT_SECRET "
            "nas variáveis de ambiente do Vercel (service principal com CAN_QUERY)."
        )
    return WorkspaceClient(
        config=Config(host=host, client_id=client_id, client_secret=client_secret)
    )


def _query_rest(records, host, token):
    """Invoca o endpoint via REST (fallback com token). Retorna (predictions, erro|None)."""
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    # Neste workspace a invocação funciona em {host}/serving-endpoints/{name}/invocations.
    paths = [
        f"/serving-endpoints/{MODEL_ENDPOINT}/invocations",
        f"/api/2.0/serving-endpoints/{MODEL_ENDPOINT}/invocations",
    ]
    resp = None
    for path in paths:
        try:
            resp = requests.post(
                f"{host}{path}",
                json={"dataframe_records": records},
                headers=headers,
                timeout=REQUEST_TIMEOUT_S,
            )
        except requests.RequestException:
            return None, (
                {"error": "O modelo demorou demais para responder (possível cold start). Tente novamente."},
                504,
            )
        if resp.status_code != 404:
            break

    if resp is None or resp.status_code in (401, 403):
        return None, ({"error": "Sem permissão para consultar o endpoint de serving."}, 403)
    if resp.status_code != 200:
        return None, (
            {"error": f"Erro do endpoint de serving ({resp.status_code}).", "detail": resp.text[:300]},
            502,
        )
    try:
        return resp.json().get("predictions") or [], None
    except ValueError:
        return None, ({"error": "Resposta inválida do endpoint de serving."}, 502)


def _extract_score(prediction):
    """Extrai o score numérico de uma predição, tolerando formatos comuns."""
    if isinstance(prediction, dict):
        for key in ("score", "prediction", "predicted_probability", "probability"):
            if key in prediction:
                return float(prediction[key])
        numeric = [v for v in prediction.values() if isinstance(v, (int, float))]
        if numeric:
            return float(numeric[0])
        raise ValueError(f"Formato de predição não reconhecido: {prediction}")
    return float(prediction)


# Rotas com e sem prefixo /api: cobrem chamadas diretas e o rewrite do vercel.json.
@app.route("/api/health", methods=["GET"])
@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "model_endpoint": MODEL_ENDPOINT,
        "m2m_env_present": all(
            os.environ.get(k)
            for k in ("DATABRICKS_HOST", "DATABRICKS_CLIENT_ID", "DATABRICKS_CLIENT_SECRET")
        ),
    })


@app.route("/api/predict", methods=["POST"])
@app.route("/predict", methods=["POST"])
def predict():
    payload = request.get_json(silent=True) or {}
    h3_cell = str(payload.get("h3_cell", "")).strip().lower()
    periodo_dia = str(payload.get("periodo_dia", "")).strip().upper()

    if not H3_CELL_RE.match(h3_cell):
        return jsonify({"error": "Célula H3 inválida: índice de 15 caracteres (resolução 8)."}), 400
    if periodo_dia not in VALID_PERIODOS:
        return jsonify({"error": f"Período inválido: use um de {sorted(VALID_PERIODOS)}."}), 400

    records = [{"h3_cell": h3_cell, "periodo_dia": periodo_dia}]

    predictions = None
    error_response = None

    # 1) OAuth M2M via SDK (produção)
    try:
        resp = _make_client().serving_endpoints.query(
            name=MODEL_ENDPOINT, dataframe_records=records
        )
        predictions = list(resp.predictions or [])
    except Exception:  # noqa: BLE001 - diagnosticado em log
        log.exception("predict: caminho M2M falhou")

    # 2) REST com DATABRICKS_HOST/DATABRICKS_TOKEN (apenas para testes)
    if predictions is None:
        host = os.environ.get("DATABRICKS_HOST", "").rstrip("/")
        token = os.environ.get("DATABRICKS_TOKEN", "")
        if host and token:
            predictions, error_response = _query_rest(records, host, token)

    if predictions is None:
        if error_response:
            return jsonify(error_response[0]), error_response[1]
        return jsonify({
            "error": "Não foi possível autenticar no Databricks.",
            "detail": "Verifique DATABRICKS_HOST/DATABRICKS_CLIENT_ID/DATABRICKS_CLIENT_SECRET.",
        }), 500

    if not predictions:
        return jsonify({"error": "O endpoint não retornou predições."}), 502

    try:
        score = _extract_score(predictions[0])
    except (ValueError, TypeError):
        return jsonify({"error": "Formato de predição não reconhecido."}), 502

    score = min(1.0, max(0.0, score))
    return jsonify({"h3_cell": h3_cell, "periodo_dia": periodo_dia, "score": score})


@app.route("/api/geocode", methods=["GET"])
@app.route("/geocode", methods=["GET"])
def geocode():
    """Recebe ?q=<termo>, retorna até 6 locais DENTRO do estado de São Paulo."""
    q = (request.args.get("q") or "").strip()
    if len(q) < 3:
        return jsonify([])
    try:
        r = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": q,
                "format": "jsonv2",
                "limit": 6,
                "countrycodes": "br",
                # viewbox = <oeste>,<norte>,<leste>,<sul> — limita ao estado de SP.
                "viewbox": "-53.4,-19.4,-44.0,-25.6",
                "bounded": 1,
            },
            headers={"User-Agent": "app-risco-celulares/1.0 (felipek0606@gmail.com)"},
            timeout=15,
        )
        r.raise_for_status()
        return jsonify(
            [
                {
                    "label": str(it.get("display_name", ""))[:160],
                    "lat": float(it["lat"]),
                    "lng": float(it["lon"]),
                }
                for it in r.json()
                if it.get("lat") and it.get("lon")
            ][:6]
        )
    except requests.RequestException as e:  # noqa: BLE001
        log.exception("geocode: falha ao consultar Nominatim")
        return jsonify({"error": "Não foi possível buscar o endereço.", "detail": str(e)[:200]}), 502
