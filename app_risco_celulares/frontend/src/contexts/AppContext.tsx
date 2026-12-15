import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { latLngToH3Cell } from '../services/h3Service';
import { predictRisk } from '../services/modelService';
import { classifyRisk } from '../utils/riskColors';
import type { LatLng, Periodo, PredictionResult } from '../types';

export type GeoStatus = 'idle' | 'locating' | 'denied' | 'unavailable';
export type Theme = 'light' | 'dark';

interface AppContextValue {
  periodo: Periodo;
  setPeriodo: (periodo: Periodo) => void;
  userLocation: LatLng | null;
  geoStatus: GeoStatus;
  locateUser: () => void;
  /** Local pesquisado por texto (bairro/endereço) — marcado no mapa. */
  searchedLocation: { lat: number; lng: number; label: string } | null;
  searchLocation: (lat: number, lng: number, label: string) => void;
  selected: PredictionResult | null;
  riskCells: PredictionResult[];
  loading: boolean;
  error: string | null;
  clearError: () => void;
  theme: Theme;
  toggleTheme: () => void;
  activeTab: 'mapa' | 'previsao';
  setActiveTab: (tab: 'mapa' | 'previsao') => void;
  /** 'auto' = definido pelo horário do dispositivo; 'manual' = usuário trocou. */
  periodoSource: 'auto' | 'manual';
  predictLocation: (lat: number, lng: number, periodo?: Periodo, switchTab?: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

/** Período inicial sugerido pelo horário atual do usuário. */
function defaultPeriodo(): Periodo {
  const h = new Date().getHours();
  if (h < 6) return 'MADRUGADA';
  if (h < 12) return 'MANHA';
  if (h < 18) return 'TARDE';
  return 'NOITE';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [periodo, setPeriodoState] = useState<Periodo>(defaultPeriodo);
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle');
  const [selected, setSelected] = useState<PredictionResult | null>(null);
  const [riskCells, setRiskCells] = useState<Record<string, PredictionResult>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'mapa' | 'previsao'>('mapa');
  const [periodoSource, setPeriodoSource] = useState<'auto' | 'manual'>('auto');
  const [searchedLocation, setSearchedLocation] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);

  // Tema claro/escuro: padrão segue o sistema; escolha salva no localStorage.
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('theme', theme);
  }, [theme]);
  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  /** Descarta respostas fora de ordem (cliques rápidos / troca de período). */
  const requestSeq = useRef(0);

  const predictLocation = useCallback(
    async (lat: number, lng: number, targetPeriodo?: Periodo, switchTab = true) => {
      const p = targetPeriodo ?? periodo;
      const h3Cell = latLngToH3Cell(lat, lng);
      const key = `${h3Cell}|${p}`;

      const cached = riskCells[key];
      if (cached) {
        setSelected(cached);
        setError(null);
        if (switchTab) setActiveTab('previsao');
        return;
      }

      const seq = ++requestSeq.current;
      setLoading(true);
      setError(null);
      try {
        const score = await predictRisk(h3Cell, p);
        if (seq !== requestSeq.current) return;
        const result: PredictionResult = {
          h3Cell,
          periodo: p,
          lat,
          lng,
          timestamp: Date.now(),
          ...classifyRisk(score),
        };
        setSelected(result);
        setRiskCells((prev) => ({ ...prev, [key]: result }));
        // Clique no mapa ou localização obtida: leva o usuário ao resultado.
        if (switchTab) setActiveTab('previsao');
      } catch (e) {
        if (seq !== requestSeq.current) return;
        setError(e instanceof Error ? e.message : 'Erro inesperado ao consultar o modelo.');
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [periodo, riskCells],
  );

  /** Ao trocar o período, reavalia a célula selecionada no novo período. */
  const setPeriodo = useCallback(
    (next: Periodo) => {
      setPeriodoState(next);
      setPeriodoSource('manual');
      if (selected) {
        void predictLocation(selected.lat, selected.lng, next, false);
      }
    },
    [selected, predictLocation],
  );

  const locateUser = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('unavailable');
      return;
    }
    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc: LatLng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setGeoStatus('idle');
        setUserLocation(loc);
        void predictLocation(loc.lat, loc.lng);
      },
      (err) => {
        setGeoStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }, [predictLocation]);

  const clearError = useCallback(() => setError(null), []);

  /**
   * Busca textual: marca o local no mapa e consulta a previsão em segundo
   * plano — SEM trocar de aba (o resultado aparece no popup do marcador e
   * na aba Previsão quando o usuário a abrir).
   */
  const searchLocation = useCallback(
    (lat: number, lng: number, label: string) => {
      setSearchedLocation({ lat, lng, label });
      void predictLocation(lat, lng, undefined, false);
    },
    [predictLocation],
  );

  const riskCellsList = useMemo(() => Object.values(riskCells), [riskCells]);

  const value = useMemo(
    () => ({
      periodo,
      setPeriodo,
      userLocation,
      geoStatus,
      locateUser,
      searchedLocation,
      searchLocation,
      selected,
      riskCells: riskCellsList,
      loading,
      error,
      clearError,
      theme,
      toggleTheme,
      activeTab,
      setActiveTab,
      periodoSource,
      predictLocation,
    }),
    [
      periodo,
      setPeriodo,
      userLocation,
      geoStatus,
      locateUser,
      searchedLocation,
      searchLocation,
      selected,
      riskCellsList,
      loading,
      error,
      clearError,
      theme,
      toggleTheme,
      activeTab,
      periodoSource,
      predictLocation,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp deve ser usado dentro de AppProvider.');
  }
  return ctx;
}
