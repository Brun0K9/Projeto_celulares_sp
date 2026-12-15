import { useEffect, useRef } from 'react';
import { CircleMarker, Popup, Tooltip, useMap } from 'react-leaflet';
import type { CircleMarker as LeafletCircleMarker } from 'leaflet';
import { useApp } from '../../contexts/AppContext';

/**
 * Localização do usuário (detectada na carga, círculo azul) e local pesquisado
 * por texto (marcador laranja com o nome). A centralização segue o último
 * ponto definido.
 */
export default function LocationMarker() {
  const { userLocation, locateUser, searchedLocation, selected, loading, error, setActiveTab } = useApp();
  const map = useMap();
  const didInit = useRef(false);
  const searchedRef = useRef<LeafletCircleMarker | null>(null);

  // Detecção automática na primeira carga.
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    locateUser();
  }, [locateUser]);

  // Recentraliza (também serve de "voltar à minha localização").
  useEffect(() => {
    if (userLocation) {
      map.flyTo([userLocation.lat, userLocation.lng], 13, { duration: 1.2 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation, map]);

  // Local pesquisado por texto: centraliza com zoom de bairro e abre o popup.
  useEffect(() => {
    if (searchedLocation) {
      map.flyTo([searchedLocation.lat, searchedLocation.lng], 14, { duration: 1 });
      searchedRef.current?.openPopup();
    }
  }, [searchedLocation, map]);

  // Previsão do local pesquisado (o resultado fica no contexto quando é a última consulta).
  const resultHere =
    selected && searchedLocation && selected.lat === searchedLocation.lat && selected.lng === searchedLocation.lng
      ? selected
      : null;

  return (
    <>
      {userLocation && (
        <>
          <CircleMarker
            center={[userLocation.lat, userLocation.lng]}
            radius={24}
            pathOptions={{ color: '#1d4ed8', fillColor: '#3b82f6', fillOpacity: 0.15, weight: 1 }}
          >
            <Tooltip>Área aproximada da sua localização</Tooltip>
          </CircleMarker>
          <CircleMarker
            center={[userLocation.lat, userLocation.lng]}
            radius={9}
            pathOptions={{ color: '#ffffff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }}
          >
            <Tooltip>Você está aqui</Tooltip>
          </CircleMarker>
        </>
      )}
      {searchedLocation && (
        <CircleMarker
          ref={searchedRef}
          center={[searchedLocation.lat, searchedLocation.lng]}
          radius={8}
          pathOptions={{ color: '#ffffff', fillColor: '#f59e0b', fillOpacity: 1, weight: 3 }}
        >
          <Tooltip>{searchedLocation.label}</Tooltip>
          <Popup minWidth={190}>
            <div className="text-xs space-y-1.5">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {searchedLocation.label}
              </div>
              {resultHere ? (
                <>
                  <div className="text-base font-bold" style={{ color: resultHere.color }}>
                    {Math.round(resultHere.score * 100)}% · {resultHere.level}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">Período: {resultHere.periodo}</div>
                </>
              ) : loading ? (
                <div className="text-slate-500 dark:text-slate-400">⏳ Calculando risco…</div>
              ) : (
                error && (
                  <div className="text-red-600 dark:text-red-400">⚠️ Falha na consulta</div>
                )
              )}
              <button
                type="button"
                onClick={() => setActiveTab('previsao')}
                className="text-sky-600 dark:text-sky-300 underline hover:no-underline"
              >
                Ver detalhes →
              </button>
            </div>
          </Popup>
        </CircleMarker>
      )}
    </>
  );
}
