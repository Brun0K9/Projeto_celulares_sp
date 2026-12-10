import axios from 'axios';
import type { Periodo } from '../types';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '/api',
  // Cold start do endpoint de serving pode levar ~30s.
  timeout: 65000,
});

export interface PredictResponse {
  h3_cell: string;
  periodo_dia: Periodo;
  score: number;
}

/**
 * Consulta o score de risco via backend (/api/predict), que faz o proxy
 * autenticado ao endpoint de Model Serving. O token nunca chega ao navegador.
 */
export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}

/**
 * Busca bairro/endereço via backend (/api/geocode → Nominatim), já limitado
 * ao estado de São Paulo. Retorna no máximo 6 sugestões.
 */
export async function searchPlaces(query: string): Promise<GeocodeResult[]> {
  try {
    const response = await api.get<GeocodeResult[] | { error?: string }>('/geocode', {
      params: { q: query },
      timeout: 20000,    });
    const data = response.data;
    if (Array.isArray(data)) return data;
    throw new Error((data as { error?: string }).error || 'Não foi possível buscar o endereço.');
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const data = (err.response?.data ?? {}) as { error?: string };
      throw new Error(
        data.error ? String(data.error) : 'Não foi possível buscar o endereço.',
      );
    }
    throw err;
  }
}

export async function predictRisk(h3Cell: string, periodo: Periodo): Promise<number> {
  try {
    const response = await api.post<PredictResponse>('/predict', {
      h3_cell: h3Cell.toLowerCase(),
      periodo_dia: periodo,
    });
    const score = Number(response.data?.score);
    if (!Number.isFinite(score)) {
      throw new Error('Resposta inválida do modelo.');
    }
    return score;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const data = (err.response?.data ?? {}) as { error?: string; detail?: string };
      let message = '';
      if (data.error) {
        message = String(data.error);
      } else if (err.code === 'ECONNABORTED') {
        message =
          'A predição demorou demais (endpoint pode estar em cold start). Tente novamente em instantes.';
      } else {
        message = 'Não foi possível consultar o modelo. Tente novamente em instantes.';
      }
      // Detalhe técnico do backend (causa raiz), quando existir.
      if (data.detail) {
        message += ` [${String(data.detail)}]`;
      }
      throw new Error(message);
    }
    throw err;
  }
}
