import { useEffect, useMemo, useRef, useState } from 'react';
import { IonButton, IonContent, useIonRouter, useIonViewWillLeave } from '@ionic/react';
import { getPlaceMarkers } from '../../services/map.service';
import { describeLocationError, getDeviceLocation, type DeviceLocation } from '../../services/geolocation.service';
import OsmMap from '../../components/osm-map/osm-map';
import { MAP_INITIAL_ZOOM, mapDestinations } from '../../data/map';
import type { PlaceMarker } from '../../types/destination';
import styles from './map.module.css';
import BrandLogo from '../../components/brand-logo/brand-logo';
import PlaceThumbnail from '../../components/place-thumbnail/place-thumbnail';
import FilterChips from '../../components/filter-chips/filter-chips';
import LocateIcon from '../../components/locate-icon/locate-icon';

const ALL_CATEGORIES = 'Todas';
const NO_PLACES: PlaceMarker[] = [];
type MapCatalog =
  | { status: 'loading' }
  | { status: 'error'; offline: boolean }
  | { status: 'ready'; places: PlaceMarker[] };

function matchesCategory(place: PlaceMarker, category: string | null) {
  return category === null || place.categories.includes(category);
}

function formatMinPrice(minPrice: number | null) {
  return minPrice === null ? 'Precio no disponible' : `Desde $${minPrice.toLocaleString('es-MX')} MXN`;
}

export default function MapPage() {
  const [selected, setSelected] = useState(mapDestinations[0]);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<MapCatalog>({ status: 'loading' });
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [hasTileErrors, setHasTileErrors] = useState(false);
  const router = useIonRouter();

  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const request = useRef(0);
  const pending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setCatalog({ status: 'loading' });
    getPlaceMarkers(controller.signal)
      .then(places => {
        if (!controller.signal.aborted) setCatalog({ status: 'ready', places });
      })
      .catch((cause: unknown) => {
        // `TypeError` es un fallo de transporte; un HTTP o una configuración
        // ausente no deben presentarse como «revisa tu conexión».
        if (!controller.signal.aborted) setCatalog({ status: 'error', offline: cause instanceof TypeError });
      });
    return () => controller.abort();
  }, [retryKey]);

  function clearLocation() {
    // El puente no cancela una lectura puntual. Descarta su resultado y espera a que termine.
    request.current++;
    setLocation(null);
    setLocationError('');
  }

  useIonViewWillLeave(clearLocation);

  async function locate() {
    if (pending.current) return;
    pending.current = true;
    const current = ++request.current;
    setLocating(true);
    setLocationError('');
    try {
      const fix = await getDeviceLocation(true);
      if (current === request.current) setLocation(fix);
    } catch (error) {
      if (current === request.current) {
        setLocation(null);
        setLocationError(describeLocationError(error));
      }
    } finally {
      pending.current = false;
      setLocating(false);
    }
  }

  const places = catalog.status === 'ready' ? catalog.places : NO_PLACES;
  const visiblePlaces = useMemo(
    () => places.filter(place => matchesCategory(place, categoryFilter)),
    [places, categoryFilter],
  );
  const place = visiblePlaces.find(({ id }) => id === placeId) ?? visiblePlaces[0];

  // Solo categorías de lugares con pin: ningún chip deja el mapa vacío.
  const categories = useMemo(
    () => [...new Set(places.flatMap(({ categories }) => categories))].sort((a, b) => a.localeCompare(b, 'es')),
    [places],
  );

  function selectCategory(option: string) {
    // Tocar el chip activo vuelve a mostrar todas las categorías.
    const next = option === ALL_CATEGORIES || option === categoryFilter ? null : option;
    setCategoryFilter(next);
    setPlaceId(place && matchesCategory(place, next) ? place.id : null);
  }

  const openBusiness = () => {
    if (!place?.id) return;
    router.push(`/places/${encodeURIComponent(place.id)}`, 'forward');
  };
  const locateLabel = locating ? 'Buscando tu ubicación…' : locationError ? 'Reintentar ubicación' : 'Ver mi ubicación';
  const business = place
    ? { id: place.id, imageUrl: place.imageUrl, name: place.name, meta: place.category, price: formatMinPrice(place.minPrice) }
    : null;

  return (
    <IonContent fullscreen>
      <div className={styles.page}>

        <header className={styles.header}>
          <div className={styles.brand}>
            <BrandLogo className={styles.logoMark} />
            <span className={styles.brandName}>QuePlan!</span>
          </div>
          <div className={styles.heading}>
            <h1 className={styles.title}>Explora el mapa.</h1>
            <p className={styles.subtitle}>Quintana Roo - selecciona un destino</p>
          </div>
        </header>

        {categories.length > 0 && (
          <FilterChips
            label="Filtrar lugares por categoría"
            options={[ALL_CATEGORIES, ...categories]}
            selected={categoryFilter ?? ALL_CATEGORIES}
            onChange={selectCategory}
          />
        )}

        <div className={styles.mapArea}>
          <OsmMap
            className={styles.map}
            destination={selected}
            location={location}
            zoom={MAP_INITIAL_ZOOM}
            markers={mapDestinations}
            places={visiblePlaces}
            onPlaceSelect={place => setPlaceId(place.id)}
            onTileErrorChange={setHasTileErrors}
          />
          <button
            type="button"
            className={`${styles.locate} ${locating ? styles.locating : ''}`}
            disabled={locating}
            onClick={locate}
            aria-label={locateLabel}
            title={locateLabel}
          >
            <LocateIcon />
          </button>
        </div>

        {location && (
          <p className={styles.legend} role="status">
            Tu ubicación: {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)} · Precisión aproximada: {Math.round(location.accuracyMeters)} m.
            El mapa usa teselas de OpenStreetMap; al centrar tu ubicación se solicita la zona aproximada a ese proveedor.
          </p>
        )}
        {locationError && <p className={styles.legend} role="alert">{locationError}</p>}

        {hasTileErrors && (
          <p className={styles.legend} role="status">
            No se pudo cargar parte del fondo del mapa. Puedes seguir consultando las fichas.
          </p>
        )}

        <p className={styles.legend}>
          {mapDestinations.map((destination, index) => (
            <span key={destination.id}>
              {index > 0 && ' · '}
              <button
                type="button"
                className={`${styles.destination} ${!location && destination.id === selected.id ? styles.active : ''}`}
                aria-pressed={!location && destination.id === selected.id}
                onClick={() => { clearLocation(); setSelected({ ...destination }); }}
              >
                {destination.name}
              </button>
            </span>
          ))}
        </p>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Explora comercios y experiencias</h2>
          {business ? (
            <article className={styles.business}>
              <PlaceThumbnail key={business.id + ':' + (business.imageUrl ?? '')}
                className={styles.thumb} url={business.imageUrl} name={business.name} />
              <div>
                <h3 className={styles.businessName}>{business.name}</h3>
                <p className={styles.businessMeta}>{business.meta}</p>
                <p className={styles.businessPrice}>{business.price}</p>
              </div>
            </article>
          ) : (
            <div>
              <p className={styles.businessMeta} role={catalog.status === 'error' ? 'alert' : 'status'}>
                {catalog.status === 'loading' ? 'Cargando lugares del catálogo…'
                  : catalog.status === 'error'
                    ? (catalog.offline
                      ? 'Sin conexión. Revisa tu red y vuelve a intentar.'
                      : 'No se pudieron cargar los lugares del catálogo. Vuelve a intentar.')
                  : 'No hay lugares disponibles para explorar en el mapa.'}
              </p>
              {catalog.status === 'error' && (
                <IonButton size="small" fill="outline" onClick={() => setRetryKey(key => key + 1)}>
                  Reintentar
                </IonButton>
              )}
            </div>
          )}
          <IonButton expand="block" color="primary" className={styles.cta} onClick={openBusiness} disabled={!place}>
            Ver ficha del comercio
          </IonButton>
        </section>
      </div>
    </IonContent>
  );
}
