import { useEffect, useRef, useState } from 'react';
import { describeLocationError, getDeviceLocation, type DeviceLocation } from '../../services/geolocation.service';
import { IonButton, IonContent, IonInput, IonItem, IonList, IonPage, IonSelect, IonSelectOption, IonSpinner } from '@ionic/react';
import ThemeToggle from '../../components/theme-toggle/theme-toggle';
import LocationSelector from '../../components/location-selector/location-selector';
import SearchField from '../../components/search-field/search-field';
import SectionHeader from '../../components/section-header/section-header';
import { searchCatalog, type CatalogFilters, type CatalogPlace } from '../../services/catalog.service';
import { searchHybrid, type HybridResult } from '../../services/hybrid-search.service';
import { toCatalogCardPlace } from '../../data/catalog-adapter';
import styles from './test.module.css';

const initialFilters: CatalogFilters = {
  audience: 'residente',
  company: 'pareja',
  intention: 'comer-conversar',
  minBudget: 150,
  maxBudget: 400,
};

export default function TestPage() {
  const [filters, setFilters] = useState<CatalogFilters>(initialFilters);
  const [applied, setApplied] = useState<CatalogFilters>(initialFilters);
  const [places, setPlaces] = useState<CatalogPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const locationRequestPending = useRef(false);
  const [hybrid, setHybrid] = useState<HybridResult | null>(null);
  const [hybridLoading, setHybridLoading] = useState(false);
  const [hybridError, setHybridError] = useState<string | null>(null);

  async function runHybrid() {
    setHybridLoading(true);
    setHybrid(null);
    setHybridError(null);
    try {
      setHybrid(await searchHybrid(filters));
    } catch (cause: unknown) {
      setHybridError(cause instanceof Error ? cause.message : 'Error en búsqueda híbrida.');
    } finally {
      setHybridLoading(false);
    }
  }

  async function requestDeviceLocation() {
    if (locationRequestPending.current) return;
    locationRequestPending.current = true;
    setLocating(true);
    setLocation(null);
    setLocationError(null);
    try {
      setLocation(await getDeviceLocation());
    } catch (cause: unknown) {
      setLocation(null);
      setLocationError(describeLocationError(cause));
    } finally {
      locationRequestPending.current = false;
      setLocating(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    searchCatalog(applied, controller.signal)
      .then(setPlaces)
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setPlaces([]);
        setError(cause instanceof Error ? cause.message : 'No se pudo cargar el catálogo.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [applied]);

  const change = (key: keyof CatalogFilters, value: string) =>
    setFilters((current) => ({ ...current, [key]: value || undefined }));
  const budget = (key: 'minBudget' | 'maxBudget', raw: string | number | null | undefined) => {
    const number = Number(raw);
    setFilters((current) => ({
      ...current,
      [key]: raw === '' || raw === null || raw === undefined || !Number.isFinite(number) || number < 0
        ? undefined : Math.round(number),
    }));
  };

  return (
    <IonPage>
      <IonContent fullscreen>
        <header className={`${styles.topbar} ${styles.mobileOnly}`}>
          <span className={styles.logo}>queplan.</span>
          <div className={styles.actions}>
            <LocationSelector
              label={location ? 'Ubicación obtenida' : 'Activar ubicación'}
              disabled={locating}
              onClick={() => { void requestDeviceLocation(); }}
            />
            <ThemeToggle />
          </div>
        </header>
        <header className={`${styles.desktopHeader} ${styles.desktopOnly}`}>
          <div>
            <h1 className={styles.desktopTitle}>Explora lugares increíbles</h1>
            <p className={styles.desktopLocation}>Cancún, Quintana Roo · GPS opcional</p>
          </div>
          <SearchField className={styles.desktopSearch} value={filters.query ?? ''}
            placeholder="Buscar lugares..." onChange={(v) => change('query', v)} />
        </header>
        <div className={styles.body}>
          <section className={styles.hero}>
            <h1 className={`${styles.title} ${styles.mobileOnly}`}>Tu próximo lugar favorito te espera.</h1>
            <h2 className={`${styles.heroTitle} ${styles.desktopOnly}`}>¿Qué quieres descubrir hoy?</h2>
            <p className={styles.subtitle}>Consulta el catálogo actual de QuéPlan! en Cancún.</p>
          </section>
          <SearchField className={`${styles.mobileSearch} ${styles.mobileOnly}`}
            value={filters.query ?? ''} placeholder="¿Qué se te antoja descubrir?"
            onChange={(v) => change('query', v)} />
          <section className={styles.catalogFilters} aria-label="Ubicación opcional">
            <div className={styles.filterActions}>
              <IonButton disabled={locating} onClick={() => { void requestDeviceLocation(); }}>
                {locating ? "Obteniendo ubicación…" : "Usar mi ubicación (GPS)"}
              </IonButton>
              <IonButton fill="outline" routerLink="/map">Elegir zona en el mapa</IonButton>
            </div>
            {location && <p className={styles.catalogFeedback} role="status">GPS obtenido: {location.latitude.toFixed(4)}, {location.longitude.toFixed(4)} (precisión aprox. {Math.round(location.accuracyMeters)} m). No guardamos tu ubicación.</p>}
            {locationError && <p className={styles.catalogFeedback} role="alert">{locationError}</p>}
          </section>
          <section className={styles.catalogFilters} aria-label="Filtros del catálogo">
            <IonList>
              <IonItem><IonSelect label="Perfil" labelPlacement="stacked" value={filters.audience ?? ''}
                onIonChange={(event) => change('audience', event.detail.value)}>
                <IonSelectOption value="">Todos</IonSelectOption>
                <IonSelectOption value="residente">Residente</IonSelectOption>
                <IonSelectOption value="turista">Turista</IonSelectOption>
              </IonSelect></IonItem>
              <IonItem><IonSelect label="Categoría" labelPlacement="stacked" value={filters.category ?? ''}
                onIonChange={(event) => change('category', event.detail.value)}>
                <IonSelectOption value="">Todas</IonSelectOption>
                <IonSelectOption value="cafeterias">Cafeterías</IonSelectOption>
                <IonSelectOption value="restaurantes">Restaurantes</IonSelectOption>
                <IonSelectOption value="playas">Playas</IonSelectOption>
                <IonSelectOption value="experiencias-creativas">Experiencias creativas</IonSelectOption>
                <IonSelectOption value="naturaleza-aventura">Naturaleza y aventura</IonSelectOption>
              </IonSelect></IonItem>
              <IonItem><IonSelect label="Compañía" labelPlacement="stacked" value={filters.company ?? ''}
                onIonChange={(event) => change('company', event.detail.value)}>
                <IonSelectOption value="">Cualquiera</IonSelectOption>
                <IonSelectOption value="pareja">Pareja</IonSelectOption>
                <IonSelectOption value="amigos">Amigos</IonSelectOption>
              </IonSelect></IonItem>
              <IonItem><IonSelect label="Intención" labelPlacement="stacked" value={filters.intention ?? ''}
                onIonChange={(event) => change('intention', event.detail.value)}>
                <IonSelectOption value="">Cualquiera</IonSelectOption>
                <IonSelectOption value="comer-conversar">Comer y conversar</IonSelectOption>
                <IonSelectOption value="relajarse">Relajarse</IonSelectOption>
                <IonSelectOption value="crear-aprender">Crear y aprender</IonSelectOption>
              </IonSelect></IonItem>
              <IonItem><IonInput type="number" min={0} label="Presupuesto mínimo (MXN)"
                labelPlacement="stacked" value={filters.minBudget ?? ''}
                onIonInput={(event) => budget('minBudget', event.detail.value)} /></IonItem>
              <IonItem><IonInput type="number" min={0} label="Presupuesto máximo (MXN)"
                labelPlacement="stacked" value={filters.maxBudget ?? ''}
                onIonInput={(event) => budget('maxBudget', event.detail.value)} /></IonItem>
            </IonList>
            <div className={styles.filterActions}>
              <IonButton onClick={() => setApplied({ ...filters })}>Buscar lugares</IonButton>
              <IonButton fill="outline" onClick={() => { setFilters({}); setApplied({}); }}>
                Restablecer filtros
              </IonButton>
            </div>
          </section>
          <section className={styles.section} aria-label="Prueba de búsqueda híbrida">
            <SectionHeader title="Búsqueda híbrida (QA)" />
            <p className={styles.catalogFeedback}>Usa los filtros actuales y el texto de búsqueda como contexto semántico.</p>
            <IonButton disabled={hybridLoading} onClick={() => { void runHybrid(); }}>Probar búsqueda híbrida</IonButton>
            {hybridLoading && <IonSpinner aria-label="Buscando por similitud" />}
            {hybridError && <p role="alert">{hybridError}</p>}
            {hybrid && <div aria-label="Resultados híbridos">
              <p role="status">{hybrid.modo === 'hibrido' ? 'Similitud vectorial real' : hybrid.modo === 'catalogo' ? 'Solo catálogo (sin similitud vectorial)' : 'Sin coincidencias híbridas'}</p>
              {hybrid.motivo_fallback && <p>{hybrid.motivo_fallback}</p>}
              {hybrid.resultados.map((place) => <article key={place.id} className={styles.catalogCard}>
                <h3>{place.nombre}</h3>
                <p>{toCatalogCardPlace(place).priceLabel}</p>
                <p>{place.similitud === null ? 'Sin puntuación vectorial' : `Similitud coseno: ${place.similitud.toFixed(4)}`}</p>
                {typeof place.score === 'number' && <p>Score híbrido: {place.score.toFixed(4)}</p>}
                {place.razones?.length ? <ul>{place.razones.map((reason) => <li key={reason}>{reason}</li>)}</ul> : null}
              </article>)}
            </div>}
          </section>
          <section className={styles.section} aria-label="Resultados del catálogo">
            <SectionHeader title="Lugares del catálogo" />
            {loading ? <div className={styles.catalogFeedback}><IonSpinner aria-label="Cargando lugares" /></div>
              : error ? <p className={styles.catalogFeedback} role="alert">{error}</p>
              : places.length === 0 ? <p className={styles.catalogFeedback}>No encontramos lugares para estos filtros.</p>
              : <>
                <p className={styles.catalogFeedback}>{places.length} resultado(s) · Datos de Supabase</p>
                <div className={styles.catalogGrid}>
                  {places.map((place) => {
                    const item = toCatalogCardPlace(place);
                    return <article key={item.id} className={styles.catalogCard}>
                      <h3>{item.name}</h3>
                      <p>{item.category}</p>
                      <p>{item.description}</p>
                      <p>{item.priceLabel}</p>
                      <p>{item.tags}</p>
                    </article>;
                  })}
                </div>
              </>
            }
            <p className={styles.catalogFeedback}>Catálogo y filtros del MVP; no son recomendaciones de IA.</p>
          </section>
        </div>
      </IonContent>
    </IonPage>
  );
}
