import { useMemo, useState } from 'react';
import {
  IonButton,
  IonContent,
  IonFooter,
  IonIcon,
  IonInput,
  IonPage,
  useIonRouter,
  useIonViewWillEnter,
} from '@ionic/react';
import { addOutline, sparkles } from 'ionicons/icons';
import BrandLogo from '../../components/brand-logo/brand-logo';
import ChoiceGroup, { type ChoiceOption } from '../../components/choice-group/choice-group';
import {
  BUDGET_OPTIONS,
  CATALOG_AUDIENCES,
  CATALOG_CATEGORIES,
  CATALOG_COMPANIONS,
  CATALOG_INTENTIONS,
} from '../../data/catalog-options';
import {
  CATEGORY_ICONS,
  COMPANION_ICONS,
  INTENTION_ICONS,
  PLAN_QUERY_MAX_LENGTH,
  PLAN_QUERY_SUGGESTIONS,
} from '../../data/plan-options';
import {
  clearPlanPreferences,
  countPlanFilters,
  loadPlanPreferences,
  normalizePlanQuery,
  savePlanPreferences,
  type PlanPreferences,
} from '../../services/plan-preferences.service';
import styles from './my-profile.module.css';

function toChoices(
  options: ReadonlyArray<readonly [value: string | number, label: string]>,
  icons?: Record<string, string>,
): ChoiceOption[] {
  return options.map(([value, label]) => ({ value: String(value), label, icon: icons?.[String(value)] }));
}

const CATEGORY_CHOICES = toChoices(CATALOG_CATEGORIES, CATEGORY_ICONS);
const INTENTION_CHOICES = toChoices(CATALOG_INTENTIONS, INTENTION_ICONS);
const COMPANION_CHOICES = toChoices(CATALOG_COMPANIONS, COMPANION_ICONS);
const AUDIENCE_CHOICES = toChoices(CATALOG_AUDIENCES);
const BUDGET_CHOICES = toChoices(BUDGET_OPTIONS);

type Filters = Omit<PlanPreferences, 'query'>;

/** Hojas decorativas de la esquina superior (solo colores de ilustración). */
function LeavesDecoration() {
  return (
    <svg className={styles.leaves} viewBox="0 0 120 100" aria-hidden="true">
      <path className={styles.leafDark} d="M120 8Q70 6 30 30q48-12 90-8Z" />
      <path className={styles.leafMid} d="M120 30Q80 30 44 58q42-16 76-14Z" />
      <path className={styles.leafLight} d="M120 0Q96 30 92 70q14-36 28-52Z" />
      <path className={styles.leafPale} d="M110 50Q90 70 84 98q16-26 36-36Z" />
    </svg>
  );
}

/** Añade la idea al texto sin repetirla ni superar el máximo. */
function appendSuggestion(current: string, suggestion: string): string {
  const text = current.trim();
  if (!text) return suggestion;
  if (text.toLowerCase().split(/\s*,\s*|\s+/).includes(suggestion.toLowerCase())) return current;
  const next = `${text}, ${suggestion}`;
  return next.length <= PLAN_QUERY_MAX_LENGTH ? next : current;
}

export default function MyProfilePage() {
  const router = useIonRouter();
  const [filters, setFilters] = useState<Filters>({});
  const [query, setQuery] = useState('');
  const [storageError, setStorageError] = useState('');
  const [hasSavedPreferences, setHasSavedPreferences] = useState(false);

  // Ionic cachea la página: se recargan las preferencias guardadas cada vez que se entra.
  useIonViewWillEnter(() => {
    const saved = loadPlanPreferences();
    const { query: savedQuery, ...savedFilters } = saved ?? {};
    setFilters(savedFilters);
    setQuery(savedQuery ?? '');
    setHasSavedPreferences(
      saved !== null && (countPlanFilters(saved) > 0 || normalizePlanQuery(saved.query) !== undefined),
    );
    setStorageError('');
  });

  const filterCount = countPlanFilters(filters);
  const hasQuery = normalizePlanQuery(query) !== undefined;
  const hasSelection = filterCount > 0 || hasQuery;

  const summary = useMemo(() => {
    if (!hasSelection) return 'Sin filtros: todo el catálogo';
    const parts = [];
    if (filterCount > 0) parts.push(`${filterCount} ${filterCount === 1 ? 'filtro' : 'filtros'}`);
    if (hasQuery) parts.push('texto');
    return `${parts.join(' + ')} ${filterCount + (hasQuery ? 1 : 0) === 1 ? 'elegido' : 'elegidos'}`;
  }, [filterCount, hasQuery, hasSelection]);

  function setFilter<K extends keyof Filters>(key: K, value: Filters[K] | undefined) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function clearAll() {
    // Limpiar borra la clave persistida, aunque no se pulse «Descubrir mi plan».
    // Si el almacenamiento rechaza el borrado, no se presenta el formulario como limpio.
    if (!clearPlanPreferences()) {
      setStorageError('No se pudieron borrar las preferencias guardadas en este dispositivo. Revisa el almacenamiento e inténtalo de nuevo.');
      return;
    }
    setStorageError('');
    setFilters({});
    setQuery('');
    setHasSavedPreferences(false);
  }

  function discoverPlan() {
    if (!savePlanPreferences({ ...filters, query })) {
      setStorageError('No se pudieron guardar las preferencias en este dispositivo. Revisa el almacenamiento e inténtalo de nuevo.');
      return;
    }
    setStorageError('');
    setHasSavedPreferences(hasSelection);
    router.push('/plan', 'forward');
  }

  return (
    <IonPage>
      <IonContent fullscreen className={styles.content}>
        <div className={styles.page}>
          <LeavesDecoration />

          <header className={styles.brand}>
            <BrandLogo className={styles.logoMark} />
            <span className={styles.brandName}>QuePlan!</span>
          </header>

          <section className={styles.intro}>
            <h1 className={styles.title}>
              ¿Qué plan
              <span className={styles.titleAccent}>tienes hoy?</span>
            </h1>
            <p className={styles.subtitle}>Elige solo lo que te importe; todo es opcional.</p>
          </section>

          <ChoiceGroup
            legend="Categoría"
            options={CATEGORY_CHOICES}
            value={filters.category}
            onChange={(value) => setFilter('category', value)}
            columns={3}
          />

          <ChoiceGroup
            legend="¿Qué te gustaría hacer?"
            options={INTENTION_CHOICES}
            value={filters.intention}
            onChange={(value) => setFilter('intention', value)}
            columns={2}
            wideColumns={4}
          />

          <ChoiceGroup
            legend="¿Con quién vas?"
            options={COMPANION_CHOICES}
            value={filters.company}
            onChange={(value) => setFilter('company', value)}
            columns={4}
          />

          <ChoiceGroup
            legend="Tu perfil"
            options={AUDIENCE_CHOICES}
            value={filters.audience}
            onChange={(value) => setFilter('audience', value === 'residente' || value === 'turista' ? value : undefined)}
            variant="pill"
            columns={2}
          />

          <div className={styles.budget}>
            <ChoiceGroup
              legend="Presupuesto máximo por persona"
              options={BUDGET_CHOICES}
              value={filters.maxBudget === undefined ? undefined : String(filters.maxBudget)}
              onChange={(value) => setFilter('maxBudget', value === undefined ? undefined : Number(value))}
              variant="pill"
              columns={3}
            />
            <p className={styles.hint}>Precio estimado. Solo se muestran lugares con precio registrado.</p>
          </div>

          <section className={styles.querySection} aria-labelledby="plan-query-title">
            <div className={styles.queryHeader}>
              <h2 id="plan-query-title" className={styles.groupLabel}>¿Algo en mente?</h2>
              <span className={styles.optional}>Opcional</span>
            </div>
            <IonInput
              className={styles.queryInput}
              fill="outline"
              label="Describe tu plan con tus palabras"
              labelPlacement="stacked"
              placeholder="Ej. playa al atardecer, desayuno con vista al mar"
              maxlength={PLAN_QUERY_MAX_LENGTH}
              counter
              clearInput
              enterkeyhint="search"
              value={query}
              onIonInput={(event) => setQuery(String(event.detail.value ?? ''))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') discoverPlan();
              }}
            />
            <div className={styles.suggestions} role="group" aria-label="Ideas para tu búsqueda">
              <span className={styles.suggestionsLabel} aria-hidden="true">Ideas:</span>
              {PLAN_QUERY_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className={styles.suggestion}
                  aria-label={`Añadir «${suggestion}» a tu búsqueda`}
                  onClick={() => setQuery((current) => appendSuggestion(current, suggestion))}
                >
                  <IonIcon icon={addOutline} aria-hidden="true" />
                  {suggestion}
                </button>
              ))}
            </div>
            <p className={styles.hint}>
              Guardamos este texto en este dispositivo y lo enviamos a la búsqueda semántica para
              ordenar tus recomendaciones. «Limpiar» lo borra también del almacenamiento local.
            </p>
          </section>
        </div>
      </IonContent>

      <IonFooter className={styles.footer}>
        <div className={styles.actionBar}>
          {storageError && <p className={styles.hint} role="alert">{storageError}</p>}
          <div className={styles.actionSummary}>
            <p className={styles.summaryText} aria-live="polite">{summary}</p>
            <IonButton
              fill="clear"
              size="small"
              className={styles.clear}
              disabled={!hasSelection && !hasSavedPreferences}
              onClick={clearAll}
            >
              Limpiar
            </IonButton>
          </div>
          <IonButton expand="block" className={styles.cta} onClick={discoverPlan}>
            Descubrir mi plan
            <IonIcon icon={sparkles} slot="end" aria-hidden="true" />
          </IonButton>
        </div>
      </IonFooter>
    </IonPage>
  );
}
