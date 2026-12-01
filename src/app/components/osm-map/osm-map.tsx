import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { MapDestination, PlaceMarker } from '../../types/destination';
import { getPlaceMarkers } from '../../services/map.service';
import type { DeviceLocation } from '../../services/geolocation.service';
import styles from './osm-map.module.css';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface OsmMapProps {
  center: [number, number];
  location?: DeviceLocation | null;
  zoom: number;
  markers: MapDestination[];
  className?: string;
  /** Se llama cuando llegan los lugares del catálogo. */
  onPlacesLoad?: (places: PlaceMarker[]) => void;
  /** Se llama cuando no es posible consultar los pines. */
  onPlacesError?: () => void;
  /** Se llama al tocar el pin de un lugar. */
  onPlaceSelect?: (place: PlaceMarker) => void;
  onTileErrorChange?: (hasErrors: boolean) => void;
}

/**
 * Mapa de OpenStreetMap (capa estándar) con marcadores decorativos de destinos
 * y pines de los lugares del catálogo que tienen `ubicacion`.
 */
export default function OsmMap({ center, location, zoom, markers, className, onPlacesLoad, onPlacesError, onPlaceSelect, onTileErrorChange }: OsmMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const viewRef = useRef({ center, zoom });
  viewRef.current = { center, zoom };
  // Callbacks del padre en un ref para no recrear los pines cuando cambian.
  const callbacksRef = useRef({ onPlacesLoad, onPlacesError, onPlaceSelect, onTileErrorChange });
  callbacksRef.current = { onPlacesLoad, onPlacesError, onPlaceSelect, onTileErrorChange };
  const [places, setPlaces] = useState<PlaceMarker[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, { center: viewRef.current.center, zoom: viewRef.current.zoom });
    const failedTiles = new Set<HTMLElement>();
    const clearTileError = ({ tile }: L.TileEvent) => {
      if (failedTiles.delete(tile) && failedTiles.size === 0) {
        callbacksRef.current.onTileErrorChange?.(false);
      }
    };
    const tileEvents: L.LeafletEventHandlerFnMap = {
      tileerror: ({ tile }) => {
        const hadErrors = failedTiles.size > 0;
        failedTiles.add(tile);
        if (!hadErrors) callbacksRef.current.onTileErrorChange?.(true);
      },
      tileload: clearTileError,
      tileunload: clearTileError,
      tileabort: clearTileError,
    };
    const tileLayer = L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION });
    callbacksRef.current.onTileErrorChange?.(false);
    tileLayer.on(tileEvents).addTo(map);

    const icon = L.divIcon({ className: styles.marker, iconSize: [14, 14] });
    markers.forEach(({ name, lat, lng }) => {
      L.marker([lat, lng], { icon, title: name }).bindTooltip(name).addTo(map);
    });

    // Ionic monta la página durante la transición con tamaño 0.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    mapRef.current = map;

    return () => {
      observer.disconnect();
      tileLayer.off(tileEvents);
      map.remove();
      mapRef.current = null;
    };
  }, [markers]);

  useEffect(() => {
    let active = true;
    getPlaceMarkers()
      .then((loaded) => {
        if (!active) return;
        setPlaces(loaded);
        callbacksRef.current.onPlacesLoad?.(loaded);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error('No se pudieron cargar los lugares del mapa:', error);
        callbacksRef.current.onPlacesError?.();
      });
    return () => { active = false; };
  }, []);

  // Va después del efecto que crea el mapa para volver a pintarse si este se recrea.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || places.length === 0) return;

    const icon = L.divIcon({
      className: styles.placeMarker,
      html: `<span class="${styles.placePin}"></span>`,
      iconSize: [28, 28],
      // Punta de la gota girada: 14 + 14·√2 ≈ 34 px desde arriba.
      iconAnchor: [14, 34],
      tooltipAnchor: [0, -40],
    });
    const layer = L.layerGroup(places.map((place) => {
      // Texto de la base de datos: se asigna como texto, nunca como HTML.
      const label = document.createElement('span');
      label.textContent = `${place.name} · ${place.category}`;
      return L.marker([place.lat, place.lng], { icon, title: place.name })
        .bindTooltip(label, { direction: 'top' })
        .on('click', () => callbacksRef.current.onPlaceSelect?.(place));
    })).addTo(map);

    return () => { layer.remove(); };
  }, [places, markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !location) return;
    const point: L.LatLngTuple = [location.latitude, location.longitude];
    const radius = L.circle(point, { radius: location.accuracyMeters, color: '#176aa1', weight: 1, fillOpacity: 0.1, interactive: false });
    const marker = L.circleMarker(point, { radius: 8, color: '#fff', weight: 3, fillColor: '#176aa1', fillOpacity: 1 })
      .bindTooltip('Tu ubicación', { permanent: true, direction: 'top' });
    const layer = L.layerGroup([radius, marker]).addTo(map);
    return () => { layer.remove(); };
  }, [location, markers]);

  const [lat, lng] = center;
  useEffect(() => {
    const map = mapRef.current;
    if (map && (!map.getCenter().equals([lat, lng]) || map.getZoom() !== zoom)) {
      map.flyTo([lat, lng], zoom);
    }
  }, [lat, lng, zoom, location]);

  return <div ref={containerRef} className={`${styles.map} ${className ?? ''}`} />;
}
