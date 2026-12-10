import { useApp } from '../../contexts/AppContext';
import { bandFor, scorePercent } from '../../utils/riskColors';

/** Card principal: score em %, classificação e barra de nível. */
export default function RiskScore() {
  const { selected, loading, error } = useApp();

  if (loading) {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
      >
        <span
          aria-hidden="true"
          className="h-6 w-6 animate-spin rounded-full border-2 border-sky-500 border-t-transparent dark:border-sky-400"
        />
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Consultando o modelo…</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            A primeira chamada pode levar até ~30s (cold start do endpoint).
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-950/60 dark:text-red-200"
      >
        <p className="font-semibold">Não foi possível obter a predição</p>
        <p className="mt-1 break-words text-red-700 dark:text-red-300">{error}</p>
      </div>
    );
  }

  if (!selected) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
        <p className="font-semibold text-slate-900 dark:text-slate-100">Nenhum ponto consultado ainda</p>
        <p className="mt-1">
          Clique em qualquer ponto do mapa ou use sua localização para ver o risco
          estimado de roubo/furto de celular no período selecionado.
        </p>
      </div>
    );
  }

  const band = bandFor(selected.score);
  const pct = scorePercent(selected.score);

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl p-4"
      style={{
        backgroundColor: `${band.color}1a`,
        border: `2px solid ${band.color}`,
      }}
    >
      <p className="text-sm font-bold" style={{ color: band.color }}>
        Risco {selected.level}
      </p>
      {/* Porcentagem na cor forte da faixa, com sombra — legível em claro e escuro. */}
      <p
        className="mt-1 text-5xl font-black tabular-nums drop-shadow-sm"
        style={{ color: band.color }}
      >
        {pct}
      </p>
      <div
        className="mt-3 h-2.5 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: 'rgba(100, 116, 139, 0.25)' }}
      >
        <div
          className="h-full rounded-full transition-all"
          style={{ width: pct, backgroundColor: band.color }}
        />
      </div>
      <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
        Faixa: {band.label} · score {selected.score.toFixed(3)}
      </p>
    </div>
  );
}
