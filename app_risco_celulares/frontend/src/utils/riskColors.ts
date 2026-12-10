import type { RiskLevel, RiskScore } from '../types';

export interface RiskBand {
  label: string;
  min: number;
  max: number;
  /** Cor de preenchimento do hexágono (acessível sobre mapa escuro). */
  color: string;
  /** Borda mais escura (contraste com o preenchimento). */
  edge: string;
  /** Texto escuro sobre fundo claro tingido da cor (WCAG AA). */
  text: string;
}

/**
 * Faixas de risco: verde (0–0.3), amarelo (0.3–0.6), laranja (0.6–0.8),
 * vermelho (0.8–1.0). Cores escolhidas para contraste AA nos textos.
 */
export const RISK_BANDS: RiskBand[] = [
  { label: 'Baixo', min: 0, max: 0.3, color: '#16a34a', edge: '#166534', text: '#14532d' },
  { label: 'Médio', min: 0.3, max: 0.6, color: '#ca8a04', edge: '#854d0e', text: '#422006' },
  { label: 'Alto', min: 0.6, max: 0.8, color: '#ea580c', edge: '#9a3412', text: '#431407' },
  { label: 'Muito Alto', min: 0.8, max: Number.POSITIVE_INFINITY, color: '#dc2626', edge: '#991b1b', text: '#450a0a' },
];

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function bandFor(score: number): RiskBand {
  const s = clamp01(score);
  return RISK_BANDS.find((b) => s < b.max) ?? RISK_BANDS[RISK_BANDS.length - 1];
}

export function riskLevel(score: number): RiskLevel {
  const s = clamp01(score);
  if (s < 0.15) return 'Muito Baixo';
  if (s < 0.3) return 'Baixo';
  if (s < 0.6) return 'Médio';
  if (s < 0.8) return 'Alto';
  return 'Muito Alto';
}

export function riskColor(score: number): string {
  return bandFor(score).color;
}

export function classifyRisk(score: number): RiskScore {
  const s = clamp01(score);
  return { score: s, level: riskLevel(s), color: riskColor(s) };
}

export function scorePercent(score: number): string {
  return `${Math.round(clamp01(score) * 100)}%`;
}
