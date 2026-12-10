"""
Backend do app Mapa de Risco — Roubo/Furto de Celulares (SP).

Serve o frontend React (frontend/dist) e faz o proxy das chamadas ao
Model Serving. O token NUNCA vai para o navegador: no runtime do
Databricks App o SDK se autentica automaticamente como a identidade do
app (service principal); em dev local, use DATABRICKS_HOST/DATABRICKS_TOKEN.
"""
import logging
import os
import re

import requests
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("app_api")

MODEL_ENDPOINT = os.environ.get("MODEL_SERVING_ENDPOINT", "svm_crime_risk_celulares_sp")
REQUEST_TIMEOUT_S = 90  # cold start do endpoint pode levar ~30s

app = Flask(__name__, static_folder="frontend/dist", static_url_path="")
CORS(app)

# Índice H3 resolução 8: 15 caracteres hex, começa com '8'.
H3_CELL_RE = re.compile(r"^8[0-9a-f]{14}$")
VALID_PERIODOS = {"MADRUGADA", "MANHA", "TARDE", "NOITE"}

_client = None          # WorkspaceClient() com autodetecção
_client_m2m = None      # WorkspaceClient com Config explícita (OAuth M2M)
_client_auto_error = None


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _make_client():
    """WorkspaceClient com autodetecção; fallback OAuth M2M explícito.

    O runtime do Databricks App injeta DATABRICKS_CLIENT_ID e
    DATABRICKS_CLIENT_SECRET; o host pode faltar no ambiente, então
    em último caso montamos a Config explicitamente (host vem do app.yaml).
    """
    global _client, _client_m2m, _client_auto_error

    if _client is not None:
        return _client

    from databricks.sdk import WorkspaceClient

    try:
        _client = WorkspaceClient()
        log.info("auth: WorkspaceClient() autodetect OK")
        return _client
    except Exception as e:  # noqa: BLE001 - diagnosticado em log
        _client_auto_error = e
        log.exception("auth: WorkspaceClient() autodetect falhou: %s", e)

    client_id = os.environ.get("DATABRICKS_CLIENT_ID", "")
    client_secret = os.environ.get("DATABRICKS_CLIENT_SECRET", "")
    host = os.environ.get("DATABRICKS_HOST", "").rstrip("/")
    if client_id and client_secret and host:
        try:
            from databricks.sdk.core import Config

            _client_m2m = WorkspaceClient(
                config=Config(host=host, client_id=client_id, client_secret=client_secret)
            )
            log.info("auth: WorkspaceClient OAuth M2M explícito OK")
            return _client_m2m
        except Exception as e:  # noqa: BLE001
            log.exception("auth: OAuth M2M explícito falhou: %s", e)

    raise _client_auto_error


def _query_rest(records, host, token):
    """Invoca o endpoint via REST. Retorna (predictions, None) ou (None, (payload, status))."""
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    # Verificado neste workspace: a invocação funciona em
    # {host}/serving-endpoints/{name}/invocations (sem o prefixo /api/2.0,
    # que retorna 404). Tentamos as duas rotas por robustez.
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
        return None, (
            {"error": "Sem permissão para consultar o endpoint de serving. Verifique o acesso do app."},
            403,
        )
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


# ---------------------------------------------------------------------------
# API
# ---------------------------------------------------------------------------
# Nomes (nunca valores) das variáveis de autenticação, para diagnóstico.
AUTH_ENV_NAMES = [
    "DATABRICKS_HOST",
    "DATABRICKS_TOKEN",
    "DATABRICKS_CLIENT_ID",
    "DATABRICKS_CLIENT_SECRET",
    "DATABRICKS_SERVER_HOSTNAME",
    "DATABRICKS_WORKSPACE_ID",
]


def _diag():
    """Presença (nomes, nunca valores) das variáveis de ambiente de auth."""
    return {name: bool(os.environ.get(name)) for name in AUTH_ENV_NAMES}


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "model_endpoint": MODEL_ENDPOINT,
        "auth_env_present": {name: bool(os.environ.get(name)) for name in AUTH_ENV_NAMES},
    })


@app.route("/api/predict", methods=["POST"])
def predict():
    payload = request.get_json(silent=True) or {}
    h3_cell = str(payload.get("h3_cell", "")).strip().lower()
    periodo_dia = str(payload.get("periodo_dia", "")).strip().upper()

    if not H3_CELL_RE.match(h3_cell):
        return jsonify(
            {"error": "Célula H3 inválida: esperado índice de 15 caracteres (resolução 8)."}
        ), 400
    if periodo_dia not in VALID_PERIODOS:
        return jsonify(
            {"error": f"Período inválido: use um de {sorted(VALID_PERIODOS)}."}
        ), 400

    records = [{"h3_cell": h3_cell, "periodo_dia": periodo_dia}]

    predictions = None
    error_response = None
    sdk_error = None

    # 1) SDK: autodetecção ou OAuth M2M explícito (identidade do app)
    try:
        resp = _make_client().serving_endpoints.query(
            name=MODEL_ENDPOINT,
            dataframe_records=records,
        )
        predictions = list(resp.predictions or [])
    except Exception as e:  # noqa: BLE001 - logado para diagnóstico
        sdk_error = e
        log.exception("predict: caminho SDK falhou | env=%s", _diag())

    # 2) REST com DATABRICKS_HOST/DATABRICKS_TOKEN (dev local)
    if predictions is None:
        host = os.environ.get("DATABRICKS_HOST", "").rstrip("/")
        token = os.environ.get("DATABRICKS_TOKEN", "")
        if host and token:
            predictions, error_response = _query_rest(records, host, token)

    # 3) On-behalf-of: token do usuário repassado pelo gateway do Apps
    if predictions is None:
        fwd_token = request.headers.get("X-Forwarded-Access-Token", "")
        host = os.environ.get("DATABRICKS_HOST", "").rstrip("/")
        if fwd_token and host:
            log.info("predict: tentando on-behalf-of via X-Forwarded-Access-Token")
            predictions, error_response = _query_rest(records, host, fwd_token)

    if predictions is None:
        if error_response:
            return jsonify(error_response[0]), error_response[1]
        detail = f"{type(sdk_error).__name__}: {sdk_error}" if sdk_error else "sem erro capturado"
        return jsonify({
            "error": "Não foi possível autenticar para consultar o modelo.",
            "detail": detail[:300],
        }), 500

    if not predictions:
        return jsonify({"error": "O endpoint não retornou predições."}), 502

    try:
        score = _extract_score(predictions[0])
    except (ValueError, TypeError):
        return jsonify({"error": "Formato de predição não reconhecido."}), 502

    score = min(1.0, max(0.0, score))
    return jsonify({"h3_cell": h3_cell, "periodo_dia": periodo_dia, "score": score})


# ---------------------------------------------------------------------------
# Geocoding (Nominatim/OpenStreetMap) — busca de bairro/endereço no estado de SP
# ---------------------------------------------------------------------------
@app.route("/api/geocode", methods=["GET"])
def geocode():
    """Recebe ?q=<termo>, retorna até 6 locais DENTRO do estado de São Paulo."""
    q = (request.args.get("q") or "").strip()
    if len(q) < 3:
        return jsonify([])
    try:
        resp = requests.get(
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
        resp.raise_for_status()
        items = resp.json()
        results = [
            {
                "label": str(it.get("display_name", ""))[:160],
                "lat": float(it["lat"]),
                "lng": float(it["lon"]),
            }
            for it in items
            if it.get("lat") and it.get("lon")
        ][:6]
        return jsonify(results)
    except requests.RequestException as e:  # noqa: BLE001 - logado para diagnóstico
        log.exception("geocode: falha ao consultar Nominatim")
        return jsonify({"error": "Não foi possível buscar o endereço.", "detail": str(e)[:200]}), 502


# ---------------------------------------------------------------------------
# Frontend (SPA)
# ---------------------------------------------------------------------------
_diag_logged = False


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    global _diag_logged
    if not _diag_logged:
        _diag_logged = True
        log.info(
            "diag inicial: env=%s | x-forwarded-access-token=%s | x-forwarded-user=%s | x-forwarded-email=%s",
            _diag(),
            bool(request.headers.get("X-Forwarded-Access-Token")),
            request.headers.get("X-Forwarded-User", ""),
            request.headers.get("X-Forwarded-Email", ""),
        )
    static_dir = app.static_folder
    if path and os.path.exists(os.path.join(static_dir, path)):
        return send_from_directory(static_dir, path)
    return send_from_directory(static_dir, "index.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8080")))
