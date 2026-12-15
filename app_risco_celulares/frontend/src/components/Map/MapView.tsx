import { MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import { useApp } from '../../contexts/AppContext';
import H3Layer from './H3Layer';
import LocationMarker from './LocationMarker';

/** Centro de São Paulo capital. */
export const SP_CENTER = { lat: -23.5505, lng: -46.6333 };
export const SP_INITIAL_ZOOM = 11;

/** Limites aproximados do estado de São Paulo ([SW], [NE]) — o mapa não sai daqui. */
export const SP_STATE_BOUNDS: [[number, number], [number, number]] = [
  [-25.6, -53.4],
  [-19.4, -44.0],
];

function MapClickHandler() {
  const { predictLocation, loading } = useApp();
  useMapEvents({
    click(e) {
      if (!loading) {
        // Calcula em segundo plano — o usuário permanece no mapa
        // (a célula clicada fica colorida; detalhes na aba Previsão).
        void predictLocation(e.latlng.lat, e.latlng.lng, undefined, false);
      }
    },
  });
  return null;
}

export default function MapView() {
  return (
    <MapContainer
      center={[SP_CENTER.lat, SP_CENTER.lng]}
      zoom={SP_INITIAL_ZOOM}
      minZoom={6}
      maxBounds={SP_STATE_BOUNDS}
      maxBoundsViscosity={1.0}
      scrollWheelZoom
      className="z-0 h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapClickHandler />
      <H3Layer />
      <LocationMarker />
    </MapContainer>
  );
}
