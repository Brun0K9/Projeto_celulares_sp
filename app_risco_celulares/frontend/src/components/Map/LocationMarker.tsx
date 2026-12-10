import { useEffect, useRef } from 'react';
import { CircleMarker, Tooltip, useMap } from 'react-leaflet';
import { useApp } from '../../contexts/AppContext';

/**
 * Localização do usuário (detectada na carga, círculo azul) e local pesquisado
 * por texto (marcador laranja com o nome). A centralização segue o último
 * ponto definido.
 */
export default function LocationMarker() {
  const { userLocation, locateUser, searchedLocation } = useApp();
  const map = useMap();
  const didInit = useRef(false);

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

  // Local pesquisado por texto: centraliza com zoom de bairro.
  useEffect(() => {
    if (searchedLocation) {
      map.flyTo([searchedLocation.lat, searchedLocation.lng], 14, { duration: 1 });
    }
  }, [searchedLocation, map]);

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
          center={[searchedLocation.lat, searchedLocation.lng]}
          radius={8}
          pathOptions={{ color: '#ffffff', fillColor: '#f59e0b', fillOpacity: 1, weight: 3 }}
        >
          <Tooltip>{searchedLocation.label}</Tooltip>
        </CircleMarker>
      )}
    </>
  );
}
