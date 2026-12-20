import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { describeLocationError, getDeviceLocation, type DeviceLocation } from '../../services/geolocation.service';
import { IonButton, IonContent, IonInput, IonItem, IonList, IonSelect, IonSelectOption } from '@ionic/react';
import FeedbackState from '../../components/feedback-state/feedback-state';
import PlaceCard from '../../components/place-card/place-card';
import RecommendationResults from '../../components/recommendation-results/recommendation-results';
import ThemeToggle from '../../components/theme-toggle/theme-toggle';
import LocationSelector from '../../components/location-selector/location-selector';
import SearchField from '../../components/search-field/search-field';
import SectionHeader from '../../components/section-header/section-header';
import { searchCatalog, type CatalogFilters, type CatalogPlace } from '../../services/catalog.service';
import { searchHybrid, type HybridResult } from '../../services/hybrid-search.service';
import { getConnectivitySnapshot, subscribeConnectivity } from '../../services/connectivity.service';
import { toCatalogCardPlace } from '../../data/catalog-adapter';
import { CATALOG_CATEGORIES } from '../../data/catalog-options';
import styles from './test.module.css';

const initialFilters: CatalogFilters = {
  audience: 'residente',
  company: 'pareja',
  intention: 'comer-conversar',
  minBudget: 150,
  maxBudget: 400,
};

interface ChipGroupProps {
  label: string;
  name: string;
  options: ReadonlyArray<readonly [string, string]>;
  value: string;
  onChange: (value: string) => void;
}

function ChipGroup({ label, name, options, value, onChange }: ChipGroupProps) {
  return (
    <fieldset className={styles.chipGroup}>
      <legend>{label}</legend>
      <div className={styles.chipRow}>
        {options.map(([key, text]) => (
          <label key={key} className={styles.chip}>
            <input type="radio" name={name} value={key} checked={value === key}
              onChange={() => onChange(key)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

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
  const online = useSyncExternalStore(subscribeConnectivity, getConnectivitySnapshot);
  const hybridRequest = useRef<AbortController | null>(null);
  useEffect(() => () => hybridRequest.current?.abort(), []);

  async function runHybrid() {
    hybridRequest.current?.abort();
    const controller = new AbortController();
    hybridRequest.current = controller;
    const timeout = setTimeout(
      () => controller.abort(new DOMException('La búsqueda agotó el tiempo de espera.', 'TimeoutError')),
      10_000,
    );
    setHybridLoading(true);
    setHybrid(null);
    setHybridError(null);
    try {
      const result = await searchHybrid(filters, 3, controller.signal);
      if (controller.signal.aborted) throw controller.signal.reason;
      if (hybridRequest.current === controller) setHybrid(result);
    } catch (cause: unknown) {
      if (hybridRequest.current === controller) {
        setHybridError(cause instanceof Error ? cause.message : 'Error en búsqueda híbrida.');
      }
    } finally {
      clearTimeout(timeout);
      if (hybridRequest.current === controller) setHybridLoading(false);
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
          label="Buscar lugares en el catálogo" placeholder="Buscar lugares..."
          onChange={(v) => change('query', v)} />
      </header>
      <div className={styles.body}>
        <section className={styles.hero}>
          <h1 className={`${styles.title} ${styles.mobileOnly}`}>Tu próximo lugar favorito te espera.</h1>
          <h2 className={`${styles.heroTitle} ${styles.desktopOnly}`}>¿Qué quieres descubrir hoy?</h2>
          <p className={styles.subtitle}>Consulta el catálogo actual de QuéPlan! en Cancún.</p>
        </section>
        <SearchField className={`${styles.mobileSearch} ${styles.mobileOnly}`}
          label="Buscar lugares en el catálogo"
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
          {locationError && <FeedbackState kind="no-gps" message={locationError}
            action={{ label: 'Reintentar ubicación', onClick: requestDeviceLocation }} />}
        </section>
        <section className={styles.catalogFilters} aria-label="Filtros del catálogo">
          <IonList>
            <ChipGroup label="Perfil" name="audience" value={filters.audience ?? ''}
              options={[["","Todos"],["residente","Residente"],["turista","Turista"]]} onChange={(value) => change('audience', value)} />
            <IonItem><IonSelect label="Categoría" labelPlacement="stacked" value={filters.category ?? ''}
              onIonChange={(event) => change('category', event.detail.value)}>
              <IonSelectOption value="">Todas</IonSelectOption>
              {CATALOG_CATEGORIES.map(([slug, label]) => (
                <IonSelectOption key={slug} value={slug}>{label}</IonSelectOption>
              ))}
            </IonSelect></IonItem>
            <ChipGroup label="Compañía" name="company" value={filters.company ?? ''}
              options={[["","Cualquiera"],["pareja","Pareja"],["amigos","Amigos"]]} onChange={(value) => change('company', value)} />
            <IonItem><IonSelect label="Intención" labelPlacement="stacked" value={filters.intention ?? ''}
              onIonChange={(event) => change('intention', event.detail.value)}>
              <IonSelectOption value="">Cualquiera</IonSelectOption>
              <IonSelectOption value="comer-conversar">Comer y conversar</IonSelectOption>
              <IonSelectOption value="relajarse">Relajarse</IonSelectOption>
              <IonSelectOption value="crear-aprender">Crear y aprender</IonSelectOption>
            </IonSelect></IonItem>
            <IonItem className={styles.budgetField} lines="none"><IonInput inputmode="numeric" type="number" min={0} label="Presupuesto mínimo (MXN)"
              labelPlacement="stacked" value={filters.minBudget ?? ''}
              onIonInput={(event) => budget('minBudget', event.detail.value)} /></IonItem>
            <IonItem className={styles.budgetField} lines="none"><IonInput inputmode="numeric" type="number" min={0} label="Presupuesto máximo (MXN)"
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
          {hybridLoading && <FeedbackState kind="loading" message="Buscando por similitud…" />}
          {hybridError && <FeedbackState kind="error" message={hybridError}
            action={{ label: 'Reintentar búsqueda híbrida', onClick: runHybrid }} />}
          {hybrid && <RecommendationResults result={hybrid} showDiagnostics />}
        </section>
        <section className={styles.section} aria-label="Resultados del catálogo">
          <SectionHeader title="Lugares del catálogo" />
          {loading ? <FeedbackState kind="loading" message="Cargando lugares…" />
            : error ? <FeedbackState kind={online ? 'error' : 'offline'}
              message={online ? error : 'Sin conexión. Vuelve a intentar cuando tengas red.'}
              action={{ label: 'Reintentar catálogo', onClick: () => setApplied({ ...applied }) }} />
            : places.length === 0 ? <FeedbackState kind="empty" message="No encontramos lugares para estos filtros." />
            : <>
              <p className={styles.catalogFeedback}>{places.length} resultado(s) · Datos de Supabase</p>
              <div className={styles.catalogGrid}>
                {places.map((place) => <PlaceCard key={place.id} place={toCatalogCardPlace(place)} />)}
              </div>
            </>
          }
          <p className={styles.catalogFeedback}>Catálogo y filtros del MVP; no son recomendaciones de IA.</p>
        </section>
      </div>
    </IonContent>
  );
}
