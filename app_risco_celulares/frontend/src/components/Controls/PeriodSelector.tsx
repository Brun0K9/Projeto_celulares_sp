import { useApp } from '../../contexts/AppContext';
import { PERIODO_OPTIONS } from '../../types';

/** Seletor dos 4 períodos do dia (Madrugada, Manhã, Tarde, Noite). */
export default function PeriodSelector() {
  const { periodo, setPeriodo } = useApp();

  return (
    <div
      role="group"
      aria-label="Período do dia"
      className="flex gap-1 rounded-xl bg-white/90 p-1 shadow-lg ring-1 ring-slate-300 backdrop-blur dark:bg-slate-900/90 dark:ring-slate-700"
    >
      {PERIODO_OPTIONS.map((opt) => {
        const active = periodo === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setPeriodo(opt.value)}
            aria-pressed={active}
            title={`${opt.label} (${opt.hint})`}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 md:text-sm ${
              active
                ? 'bg-sky-500 text-white'
                : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <span aria-hidden="true">{opt.icon}</span> {opt.label}
          </button>
        );
      })}
    </div>
  );
}
