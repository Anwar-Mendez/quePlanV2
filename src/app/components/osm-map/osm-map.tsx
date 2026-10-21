import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { MapDestination } from '../../types/destination';
import styles from './osm-map.module.css';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface OsmMapProps {
  center: [number, number];
  zoom: number;
  markers: MapDestination[];
  className?: string;
}

/** Mapa de OpenStreetMap (capa estándar) con marcadores decorativos. */
export default function OsmMap({ center, zoom, markers, className }: OsmMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const viewRef = useRef({ center, zoom });
  viewRef.current = { center, zoom };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, { center: viewRef.current.center, zoom: viewRef.current.zoom });
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);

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
      map.remove();
      mapRef.current = null;
    };
  }, [markers]);

  const [lat, lng] = center;
  useEffect(() => {
    const map = mapRef.current;
    if (map && !map.getCenter().equals([lat, lng])) {
      map.flyTo([lat, lng], zoom);
    }
  }, [lat, lng, zoom]);

  return <div ref={containerRef} className={`${styles.map} ${className ?? ''}`} />;
}
