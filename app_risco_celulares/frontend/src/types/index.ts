export type Periodo = 'MADRUGADA' | 'MANHA' | 'TARDE' | 'NOITE';

export interface PeriodoOption {
  value: Periodo;
  label: string;
  icon: string;
  hint: string;
}

export const PERIODO_OPTIONS: PeriodoOption[] = [
  { value: 'MADRUGADA', label: 'Madrugada', icon: '🌃', hint: '00h–06h' },
  { value: 'MANHA', label: 'Manhã', icon: '🌅', hint: '06h–12h' },
  { value: 'TARDE', label: 'Tarde', icon: '☀️', hint: '12h–18h' },
  { value: 'NOITE', label: 'Noite', icon: '🌙', hint: '18h–00h' },
];

export function isPeriodo(value: unknown): value is Periodo {
  return value === 'MADRUGADA' || value === 'MANHA' || value === 'TARDE' || value === 'NOITE';
}

export type RiskLevel = 'Muito Baixo' | 'Baixo' | 'Médio' | 'Alto' | 'Muito Alto';

export interface RiskScore {
  /** Score entre 0 e 1. */
  score: number;
  level: RiskLevel;
  color: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PredictionResult extends RiskScore {
  /** Índice H3 resolução 8 (15 caracteres hex, minúsculo). */
  h3Cell: string;
  periodo: Periodo;
  lat: number;
  lng: number;
  timestamp: number;
}
