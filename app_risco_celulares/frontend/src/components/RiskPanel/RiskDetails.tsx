import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../../contexts/AppContext';
import { PERIODO_OPTIONS, type Periodo } from '../../types';
import { RISK_BANDS } from '../../utils/riskColors';

function Row({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={`text-right text-sm font-medium text-slate-900 dark:text-slate-100 ${mono ? 'font-mono' : ''}`}>
        {value}
      </dd>
    </div>
  );
}

/** Detalhes da consulta: célula H3, coordenadas, período e hora da consulta. */
export default function RiskDetails() {
  const { selected, periodo, periodoSource } = useApp();
  const activePeriodo: Periodo = selected?.periodo ?? periodo;
  const periodoLabel = PERIODO_OPTIONS.find((o) => o.value === activePeriodo)?.label ?? activePeriodo;

  // Relógio do dispositivo, atualizado a cada 30s (período "automático").
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const horaLabel = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return (
    <section aria-label="Detalhes da consulta" className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
        Detalhes da consulta
      </h2>
      <dl className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <Row label="Célula H3" value={selected?.h3Cell ?? '—'} mono />
        <Row label="Latitude" value={selected ? selected.lat.toFixed(5) : '—'} mono />
        <Row label="Longitude" value={selected ? selected.lng.toFixed(5) : '—'} mono />
        <Row
          label="Período"
          value={
            periodoSource === 'auto'
              ? `${periodoLabel} (horário ${horaLabel})`
              : periodoLabel
          }
        />
        <Row
          label="Consultado em"
          value={selected ? new Date(selected.timestamp).toLocaleTimeString('pt-BR') : '—'}
        />
      </dl>

      <p className="rounded-xl bg-slate-100 px-3 py-2 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        O período inicial é definido pelo horário real do seu dispositivo: MADRUGADA
        antes das 6h, MANHÃ 6–12h, TARDE 12–18h e NOITE das 18h às 24h. Você pode
        trocá-lo manualmente nos botões acima.
      </p>

      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Legenda</h3>
        <ul className="mt-2 space-y-1.5">
          {RISK_BANDS.map((band) => (
            <li key={band.label} className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 rounded"
                style={{ backgroundColor: band.color }}
              />
              {band.label}
              <span className="text-xs text-slate-500 dark:text-slate-400">
                ({band.min === 0 ? '0' : band.min}–{band.max === Number.POSITIVE_INFINITY ? '1.0' : band.max})
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
