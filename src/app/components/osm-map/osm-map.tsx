import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { MapDestination, PlaceMarker } from '../../types/destination';
import { getPlaceMarkers } from '../../services/map.service';
import type { DeviceLocation } from '../../services/geolocation.service';
import styles from './osm-map.module.css';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const LOCATION_MAX_ZOOM = 16;

/**
 * Pin de lugar: gota con un hueco circular y un aro en la base. SVG estático (sin datos
 * de la base de datos), por eso puede ir como HTML del `divIcon`. Los colores van en CSS.
 */
const PLACE_PIN_SVG = `<svg class="${styles.placePin}" viewBox="0 0 32 44" aria-hidden="true" focusable="false">
  <ellipse class="${styles.placePinBase}" cx="16" cy="39" rx="7" ry="3" />
  <path class="${styles.placePinBody}" fill-rule="evenodd" d="M16 2C8.3 2 2 8.2 2 15.9c0 2.7.8 5.2 2.1 7.3L16 39l11.9-15.8c1.3-2.1 2.1-4.6 2.1-7.3C30 8.2 23.7 2 16 2Zm0 6.4a7.4 7.4 0 1 1 0 14.8 7.4 7.4 0 0 1 0-14.8Z" />
  <circle class="${styles.placePinHole}" cx="16" cy="15.8" r="7.4" />
</svg>`;

interface OsmMapProps {
  destination: MapDestination;
  location?: DeviceLocation | null;
  zoom: number;
  markers: MapDestination[];
  /** Nombre de categoría: solo se pintan los lugares que la tienen. `null` muestra todos. */
  categoryFilter?: string | null;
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
export default function OsmMap({ destination, location, zoom, markers, categoryFilter = null, className, onPlacesLoad, onPlacesError, onPlaceSelect, onTileErrorChange }: OsmMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const viewRef = useRef({ destination, zoom });
  viewRef.current = { destination, zoom };
  // Callbacks del padre en un ref para no recrear los pines cuando cambian.
  const callbacksRef = useRef({ onPlacesLoad, onPlacesError, onPlaceSelect, onTileErrorChange });
  callbacksRef.current = { onPlacesLoad, onPlacesError, onPlaceSelect, onTileErrorChange };
  const [places, setPlaces] = useState<PlaceMarker[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { destination: initialDestination, zoom: initialZoom } = viewRef.current;
    const map = L.map(container, { center: [initialDestination.lat, initialDestination.lng], zoom: initialZoom });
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
        // No se registran objetos crudos: podrían incluir detalles de la petición.
        console.error('No se pudieron cargar los lugares del mapa:', error instanceof Error ? error.message : 'Error desconocido');
        callbacksRef.current.onPlacesError?.();
      });
    return () => { active = false; };
  }, []);

  // Va después del efecto que crea el mapa para volver a pintarse si este se recrea.
  useEffect(() => {
    const map = mapRef.current;
    const visible = categoryFilter === null
      ? places
      : places.filter(({ categories }) => categories.includes(categoryFilter));
    if (!map || visible.length === 0) return;

    const icon = L.divIcon({
      className: styles.placeMarker,
      html: PLACE_PIN_SVG,
      iconSize: [32, 44],
      // Punta de la gota, centrada sobre la coordenada.
      iconAnchor: [16, 39],
      tooltipAnchor: [0, -38],
    });
    const layer = L.layerGroup(visible.map((place) => {
      // Texto de la base de datos: se asigna como texto, nunca como HTML.
      const label = document.createElement('span');
      label.textContent = `${place.name} · ${place.category}`;
      return L.marker([place.lat, place.lng], { icon, title: place.name })
        .bindTooltip(label, { direction: 'top' })
        .on('click', () => callbacksRef.current.onPlaceSelect?.(place));
    })).addTo(map);

    return () => { layer.remove(); };
  }, [places, categoryFilter, markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !location) return;
    const point: L.LatLngTuple = [location.latitude, location.longitude];
    const radius = L.circle(point, { radius: location.accuracyMeters, color: '#176aa1', weight: 1, fillOpacity: 0.1, interactive: false });
    const marker = L.circleMarker(point, { radius: 8, color: '#fff', weight: 3, fillColor: '#176aa1', fillOpacity: 1, interactive: false })
      .bindTooltip('Tu ubicación', { permanent: true, direction: 'top' });
    const layer = L.layerGroup([radius, marker]).addTo(map);
    return () => { layer.remove(); };
  }, [location, markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (location) {
      const point = L.latLng(location.latitude, location.longitude);
      const bounds = point.toBounds(location.accuracyMeters * 2);
      const fitZoom = map.getBoundsZoom(bounds, false, L.point(32, 32));
      map.setView(point, Math.min(LOCATION_MAX_ZOOM, fitZoom), { animate: false });
    } else {
      map.setView([destination.lat, destination.lng], zoom, { animate: false });
    }
  }, [destination, zoom, location, markers]);

  return <div ref={containerRef} className={`${styles.map} ${className ?? ''}`} />;
}
