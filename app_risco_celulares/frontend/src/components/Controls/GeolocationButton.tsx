import { useApp } from '../../contexts/AppContext';

/**
 * Botão de geolocalização: pede a localização do usuário e, se disponível,
 * também recentraliza o mapa nela (o marcador dispara o flyTo).
 */
export default function GeolocationButton() {
  const { locateUser, geoStatus, userLocation } = useApp();

  const label =
    geoStatus === 'locating'
      ? 'Localizando…'
      : userLocation
        ? 'Voltar à minha localização'
        : 'Usar minha localização';

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={locateUser}
        disabled={geoStatus === 'locating'}
        aria-label="Usar minha localização e centralizar o mapa"
        className="flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow-lg ring-1 ring-slate-300 backdrop-blur transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-60 dark:bg-slate-900/90 dark:text-white dark:ring-slate-700 dark:hover:bg-slate-800 md:text-sm"
      >
        {geoStatus === 'locating' ? (
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sky-300 border-t-transparent"
          />
        ) : (
          <span aria-hidden="true">📍</span>
        )}
        {label}
      </button>
      {geoStatus === 'denied' && (
        <div className="max-w-56 rounded-lg bg-white/95 px-3 py-2 text-[11px] leading-relaxed text-amber-700 shadow dark:bg-slate-900/95 dark:text-amber-300">
          <p>Localização negada. No navegador: cadeado/ⓘ → Permissões → Localização → Permitir.</p>
          <button
            type="button"
            onClick={locateUser}
            className="mt-1 font-semibold text-sky-600 underline dark:text-sky-300"
          >
            Tentar novamente
          </button>
        </div>
      )}
      {geoStatus === 'unavailable' && (
        <p className="max-w-48 rounded-lg bg-white/95 px-2 py-1 text-[11px] text-amber-700 shadow dark:bg-slate-900/90 dark:text-amber-300">
          Localização indisponível neste dispositivo.
        </p>
      )}
    </div>
  );
}
