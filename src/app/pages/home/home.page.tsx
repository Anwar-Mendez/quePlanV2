import { useEffect, useMemo, useState } from 'react';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonPage,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
} from '@ionic/react';
import { chevronDown, locationOutline, moonOutline, refreshOutline, sunnyOutline } from 'ionicons/icons';
import { useTheme } from '../../hooks/use-theme';
import {
  getCatalogImageUrl,
  matchesCatalogText,
  type CatalogFilters,
  type CatalogPlace,
} from '../../services/catalog.service';
import FeedbackState from '../../components/feedback-state/feedback-state';
import { CatalogConnectionError, cachedDataNotice, loadHomeCatalog } from '../../services/catalog-cache.service';
import { toCatalogCardPlace } from '../../data/catalog-adapter';
import {
  BUDGET_OPTIONS,
  CATALOG_AUDIENCES,
  CATALOG_CATEGORIES,
  CATALOG_COMPANIONS,
  CATALOG_INTENTIONS,
} from '../../data/catalog-options';
import PlaceCard from '../../components/place-card/place-card';
import BrandLogo from '../../components/brand-logo/brand-logo';
import styles from './home.module.css';

const CITY = 'Cancún';
const HERO_IMAGE = getCatalogImageUrl('cancun.jpeg');

type CatalogStatus = 'loading' | 'offline' | 'error' | 'ready';

/** Valores de los selects; cadena vacía = sin filtro. */
interface HomeFilters {
  category: string;
  intention: string;
  company: string;
  audience: string;
  maxBudget: string;
}

type FilterKey = keyof HomeFilters;
type Options = ReadonlyArray<readonly [value: string | number, label: string]>;

const EMPTY_FILTERS: HomeFilters = { category: '', intention: '', company: '', audience: '', maxBudget: '' };

/** Orden visual de los filtros: placeholder, etiqueta accesible y opciones. */
const FILTER_FIELDS: ReadonlyArray<{ key: FilterKey; placeholder: string; label: string; options: Options }> = [
  { key: 'category', placeholder: 'Categoría', label: 'Filtrar por categoría', options: CATALOG_CATEGORIES },
  { key: 'intention', placeholder: 'Intención', label: 'Filtrar por intención', options: CATALOG_INTENTIONS },
  { key: 'company', placeholder: 'Compañía', label: 'Filtrar por compañía', options: CATALOG_COMPANIONS },
  { key: 'audience', placeholder: 'Perfil', label: 'Filtrar por perfil', options: CATALOG_AUDIENCES },
  {
    key: 'maxBudget',
    placeholder: 'Presupuesto',
    label: 'Filtrar por presupuesto máximo por persona',
    options: BUDGET_OPTIONS,
  },
];

function toCatalogFilters(filters: HomeFilters): CatalogFilters {
  return {
    category: filters.category || undefined,
    intention: filters.intention || undefined,
    company: filters.company || undefined,
    audience: filters.audience === 'residente' || filters.audience === 'turista' ? filters.audience : undefined,
    maxBudget: filters.maxBudget ? Number(filters.maxBudget) : undefined,
  };
}

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [heroPhotoError, setHeroPhotoError] = useState(false);
  const [filters, setFilters] = useState<HomeFilters>(EMPTY_FILTERS);
  const [places, setPlaces] = useState<CatalogPlace[]>([]);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [status, setStatus] = useState<CatalogStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const { isDark, toggleTheme } = useTheme();

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    setSavedAt(null);
    loadHomeCatalog(toCatalogFilters(filters), controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setPlaces(result.places);
        setSavedAt(result.savedAt);
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setPlaces([]);
        setError(cause instanceof Error ? cause.message : 'No se pudo cargar el catálogo.');
        setStatus(cause instanceof CatalogConnectionError ? 'offline' : 'error');
      });
    return () => controller.abort();
  }, [filters, retryKey]);

  const visiblePlaces = useMemo(
    () => places.filter((place) => matchesCatalogText(place, query)),
    [places, query],
  );

  const hasFilters = Object.values(filters).some((value) => value !== '');
  const hasQuery = query.trim() !== '';

  function setFilter(key: FilterKey, value: string) {
    setFilters((current) => (current[key] === value ? current : { ...current, [key]: value }));
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
  }

  function resetSearch() {
    setFilters(EMPTY_FILTERS);
    setQuery('');
  }

  const retryCatalog = () => setRetryKey((value) => value + 1);

  function renderPlaces() {
    if (status === 'loading') return <FeedbackState kind="loading" message="Cargando lugares…" />;

    if (status === 'error' || status === 'offline') {
      return <FeedbackState kind={status}
        message={status === 'offline' ? error ?? 'Sin conexión.' : `No pudimos cargar los lugares. ${error ?? ''}`.trim()}
        action={{ label: 'Reintentar', onClick: retryCatalog }} />;
    }

    if (places.length === 0) {
      return <FeedbackState kind="empty"
        message={hasFilters ? 'No hay lugares para estos filtros.' : 'Todavía no hay lugares publicados.'}
        action={hasFilters ? { label: 'Quitar filtros', onClick: clearFilters } : undefined} />;
    }

    if (visiblePlaces.length === 0) {
      return <FeedbackState kind="empty"
        message={`No encontramos lugares para «${query.trim()}»${hasFilters ? ' con estos filtros' : ''}.`}
        action={{ label: 'Restablecer búsqueda', onClick: resetSearch }} />;
    }

    return (
      <div className={styles.list}>
        {visiblePlaces.map((place) => (
          <PlaceCard key={place.id} place={toCatalogCardPlace(place)} />
        ))}
      </div>
    );
  }

  return (
    <IonPage>
      <IonContent fullscreen className={styles.content}>
        <div className={styles.page}>
          <header className={styles.header}>
            <div className={styles.brand}>
              <BrandLogo className={styles.logoMark} />
              <span className={styles.brandName}>QuePlan!</span>
            </div>
            <div className={styles.headerActions}>
              <button type="button" className={styles.location}>
                <IonIcon icon={locationOutline} className={styles.locationIcon} aria-hidden="true" />
                {CITY}, Q. Roo
              </button>
              <button
                type="button"
                className={styles.themeToggle}
                onClick={toggleTheme}
                aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}
              >
                <IonIcon icon={isDark ? sunnyOutline : moonOutline} aria-hidden="true" />
              </button>
            </div>
          </header>

          <section className={styles.hero}>
            {HERO_IMAGE && !heroPhotoError && (
              <img className={styles.heroArt} src={HERO_IMAGE} alt="" decoding="async"
                onError={() => setHeroPhotoError(true)} />
            )}
            <div className={styles.heroContent}>
              <p className={styles.heroEyebrow}>Descubre</p>
              <h1 className={styles.heroTitle}>{CITY}</h1>
              <p className={styles.heroSubtitle}>Más que lugares, buenos planes.</p>
            </div>
          </section>

          <div className={styles.searchWrap}>
            <IonSearchbar
              className={styles.search}
              value={query}
              placeholder={`Busca un lugar en ${CITY}`}
              aria-label={`Buscar lugares en ${CITY}`}
              onIonInput={(event) => setQuery(event.detail.value ?? '')}
            />
          </div>

          <div className={styles.filters} role="group" aria-label="Filtros de lugares">
            {FILTER_FIELDS.map(({ key, placeholder, label, options }) => (
              <IonSelect
                key={key}
                className={`${styles.filter} ${styles.filterSelect} ${filters[key] ? styles.filterActive : ''}`}
                aria-label={label}
                interface="popover"
                toggleIcon={chevronDown}
                value={filters[key]}
                onIonChange={(event) => setFilter(key, String(event.detail.value ?? ''))}
              >
                <IonSelectOption value="">{placeholder}</IonSelectOption>
                {options.map(([value, text]) => (
                  <IonSelectOption key={value} value={String(value)}>{text}</IonSelectOption>
                ))}
              </IonSelect>
            ))}
            <button
              type="button"
              className={`${styles.filter} ${styles.reset}`}
              onClick={resetSearch}
              disabled={!hasFilters && !hasQuery}
            >
              <IonIcon icon={refreshOutline} className={styles.resetIcon} aria-hidden="true" />
              Restablecer
            </button>
          </div>
          {filters.maxBudget !== '' && (
            <p className={styles.filterNote}>
              Precio máximo estimado por persona. Solo se muestran lugares con precio registrado.
            </p>
          )}

          <section className={styles.section} aria-busy={status === 'loading'}>
            <h2 className={styles.sectionTitle}>Lugares para descubrir</h2>
            {savedAt !== null && (
              <div className={styles.feedback}>
                <p className={styles.filterNote} role="status">{cachedDataNotice(savedAt)}</p>
                <IonButton size="small" fill="outline" onClick={retryCatalog}>
                  Actualizar catálogo
                </IonButton>
              </div>
            )}
            {status === 'ready' && places.length > 0 && (
              <p className={styles.count} aria-live="polite">
                {visiblePlaces.length} {visiblePlaces.length === 1 ? 'lugar' : 'lugares'}
              </p>
            )}
            {renderPlaces()}
          </section>
        </div>
      </IonContent>
    </IonPage>
  );
}
