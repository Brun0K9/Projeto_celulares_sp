import { useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './contexts/AppContext';
import MapView from './components/Map/MapView';
import PeriodSelector from './components/Controls/PeriodSelector';
import GeolocationButton from './components/Controls/GeolocationButton';
import RiskScore from './components/RiskPanel/RiskScore';
import RiskDetails from './components/RiskPanel/RiskDetails';
import { searchPlaces, type GeocodeResult } from './services/modelService';

type Tab = 'mapa' | 'previsao';

/** Navegação inferior fixa (mobile-first, com safe-area) + alternador de tema. */
function TabNav() {
  const { activeTab, setActiveTab, theme, toggleTheme } = useApp();
  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'mapa', label: 'Mapa', icon: '🗺️' },
    { id: 'previsao', label: 'Previsão', icon: '📊' },
  ];
  return (
    <nav
      aria-label="Navegação principal"
      className="flex shrink-0 items-stretch border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => setActiveTab(t.id)}
          aria-current={activeTab === t.id ? 'page' : undefined}
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
            activeTab === t.id
              ? 'bg-slate-100 text-sky-600 dark:bg-slate-800 dark:text-sky-300'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <span aria-hidden="true" className="text-lg leading-none">
            {t.icon}
          </span>
          {t.label}
        </button>
      ))}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
        title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
        className="flex w-14 items-center justify-center text-lg text-slate-500 transition hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 dark:text-slate-300 dark:hover:text-white"
      >
        <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span>
      </button>
    </nav>
  );
}

/** Busca por bairro/endereço (geocoding limitado ao estado de SP). */
function SearchBox() {
  const { searchLocation } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const seq = useRef(0);

  // Debounce de ~450ms: consulta enquanto digita.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setOpen(false);
      setMsg(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    setMsg(null);
    const timer = setTimeout(async () => {
      const s = ++seq.current;
      try {
        const res = await searchPlaces(q);
        if (s !== seq.current) return;
        setResults(res);
        setOpen(true);
        if (!res.length) setMsg('Nenhum local encontrado no estado de SP. Tente outro termo.');
      } catch (e) {
        if (s !== seq.current) return;
        setResults([]);
        setOpen(false);
        setMsg(e instanceof Error ? e.message : 'Erro na busca.');
      } finally {
        if (s === seq.current) setSearching(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 shadow-lg ring-1 ring-slate-300 backdrop-blur dark:bg-slate-900/90 dark:ring-slate-700">
        <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">🔍</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          placeholder="Buscar bairro ou endereço (ex.: Madalena)"
          aria-label="Buscar bairro ou endereço"
          className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-white"
        />
        {searching && (
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sky-500 border-t-transparent"
          />
        )}
        {query && !searching && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
              setOpen(false);
              setMsg(null);
            }}
            aria-label="Limpar busca"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            ✕
          </button>
        )}
      </div>

      {msg && (
        <p className="mt-1 rounded-lg bg-white/95 px-3 py-1.5 text-[11px] text-slate-500 shadow dark:bg-slate-900/90 dark:text-slate-400">
          {msg}
        </p>
      )}

      {open && results.length > 0 && (
        <ul className="absolute z-[1200] mt-1 max-h-60 w-full overflow-y-auto rounded-xl bg-white shadow-lg ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  searchLocation(r.lat, r.lng, r.label);
                }}
                className="w-full px-3 py-2 text-left text-xs leading-snug text-slate-700 transition hover:bg-sky-50 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {r.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Chamada para usar a localização atual — sempre visível até obter sucesso. */
function LocationCta() {
  const { geoStatus, locateUser, userLocation } = useApp();

  if (userLocation && geoStatus === 'idle') {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
        📍 Localização atual em uso.
        <button
          type="button"
          onClick={locateUser}
          className="ml-2 font-semibold text-sky-600 underline dark:text-sky-300"
        >
          Atualizar localização
        </button>
      </div>
    );
  }

  if (geoStatus === 'locating') {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-2xl border border-sky-500/40 bg-sky-50 p-4 text-sm text-sky-900 dark:bg-sky-950/40 dark:text-sky-100"
      >
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-sky-500 border-t-transparent dark:border-sky-300"
        />
        Obtendo sua localização atual…
      </div>
    );
  }

  if (geoStatus === 'denied') {
    return (
      <div className="rounded-2xl border border-amber-500/40 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <p className="font-semibold">Localização não autorizada</p>
        <p className="mt-1 text-xs leading-relaxed">
          Libere a permissão no navegador: toque no <strong>cadeado/ⓘ</strong> na barra de
          endereço → <strong>Permissões → Localização → Permitir</strong>. Depois:
        </p>
        <button
          type="button"
          onClick={locateUser}
          className="mt-3 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-900 transition hover:bg-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          📍 Tentar novamente
        </button>
        <p className="mt-2 text-[11px] text-amber-700/90 dark:text-amber-300/80">
          Enquanto isso, toque em qualquer ponto do mapa (aba Mapa) para consultar o risco.
        </p>
      </div>
    );
  }

  if (geoStatus === 'unavailable') {
    return (
      <div className="rounded-2xl border border-amber-500/40 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <p className="font-semibold">Localização indisponível neste dispositivo</p>
        <p className="mt-1 text-xs">
          Use a aba Mapa e toque no ponto desejado para consultar o risco.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-sky-500/40 bg-sky-50 p-4 text-sm text-sky-900 dark:bg-sky-950/40 dark:text-sky-100">
      <p className="font-semibold">Adicione sua localização atual</p>
      <p className="mt-1 text-xs">
        O app calcula o risco no ponto onde você está, para o período definido pelo
        horário real do seu dispositivo.
      </p>
      <button
        type="button"
        onClick={locateUser}
        className="mt-3 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
      >
        📍 Usar minha localização
      </button>
    </div>
  );
}

function PredictionPanel() {
  const { error, clearError, setActiveTab } = useApp();
  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-slate-50 p-4 pb-8 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <header>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Previsão de Risco</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Roubo/furto de celulares em SP. O período é definido pelo horário real do
            dispositivo, mas você pode trocá-lo abaixo.
          </p>
        </header>

        <SearchBox />
        <LocationCta />
        <PeriodSelector />
        <RiskScore />
        <RiskDetails />

        <button
          type="button"
          onClick={() => setActiveTab('mapa')}
          className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700"
        >
          🗺️ Ver no mapa
        </button>

        {error && (
          <button
            type="button"
            onClick={clearError}
            className="self-start rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700"
          >
            Fechar aviso
          </button>
        )}

        <footer className="mt-auto pt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-500">
          Estimativas geradas por modelo de machine learning a partir de dados
          históricos de ocorrências. Não substituem orientações de segurança.
        </footer>
      </div>
    </div>
  );
}

function MapPane() {
  return (
    // h-full garante que o Leaflet receba altura definida (causa do "mapa sumido").
    <main className="relative h-full min-h-0 flex-1">
      <MapView />

      <div className="absolute left-1/2 top-3 z-[1000] flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 flex-col gap-2">
        <SearchBox />
        <PeriodSelector />
      </div>

      <div className="absolute bottom-3 left-3 z-[1000]">
        <GeolocationButton />
      </div>
    </main>
  );
}

function Layout() {
  const { activeTab } = useApp();
  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="min-h-0 flex-1">
        {activeTab === 'mapa' ? <MapPane /> : <PredictionPanel />}
      </div>
      <TabNav />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Layout />
    </AppProvider>
  );
}
