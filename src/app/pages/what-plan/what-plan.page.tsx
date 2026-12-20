import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonPage,
  IonSpinner,
  useIonRouter,
  useIonViewWillEnter,
} from '@ionic/react';
import { searchOutline } from 'ionicons/icons';
import BrandLogo from '../../components/brand-logo/brand-logo';
import RecommendationResults from '../../components/recommendation-results/recommendation-results';
import SurpriseCard, { type SurprisePlace } from '../../components/surprise-card/surprise-card';
import { toCatalogCardPlace } from '../../data/catalog-adapter';
import {
  getConnectivitySnapshot,
  refreshConnectivity,
  subscribeConnectivity,
} from '../../services/connectivity.service';
import {
  describePlanFilters,
  loadPlanPreferences,
  samePlanPreferences,
  toCatalogFilters,
  type PlanPreferences,
} from '../../services/plan-preferences.service';
import {
  applyPlanLocation,
  loadPlanRecommendations,
  type PlanRecommendations,
} from '../../services/plan-recommendations.service';
import { buildSurpriseReason, pickSurprisePlace } from '../../services/surprise.service';
import { describeLocationError, getDeviceLocation, type DeviceLocation } from '../../services/geolocation.service';
import CatalogPlanRequest from './catalog-plan-request';
import styles from './what-plan.module.css';

type PlanStatus = 'loading' | 'error' | 'ready';

const OFFLINE_PLAN_MESSAGE = 'Sin conexión. Guarda la solicitud para enviarla cuando vuelvas a tener red.';
const RECONNECTED_PLAN_MESSAGE = 'Conexión restablecida. Pulsa Reintentar para buscar tu plan.';

export default function WhatPlanPage() {
  const router = useIonRouter();
  const [preferences, setPreferences] = useState<PlanPreferences | null>(null);
  const [status, setStatus] = useState<PlanStatus>('loading');
  const [base, setBase] = useState<PlanRecommendations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [excludedSurpriseId, setExcludedSurpriseId] = useState<string | null>(null);
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const online = useSyncExternalStore(subscribeConnectivity, getConnectivitySnapshot);
  const [locating, setLocating] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [locationError, setLocationError] = useState('');
  const locationPending = useRef(false);

  async function retryPlan() {
    if (retrying) return;
    setRetrying(true);
    try {
      // El evento `online` pudo no llegar al WebView: releer antes de reintentar.
      await refreshConnectivity();
    } finally {
      setRetrying(false);
      setRetryKey((value) => value + 1);
    }
  }

  async function activateLocation() {
    if (locationPending.current) return;
    locationPending.current = true;
    setLocating(true);
    setLocationError('');
    try {
      setLocation(await getDeviceLocation(true));
    } catch (cause) {
      setLocationError(describeLocationError(cause));
    } finally {
      locationPending.current = false;
      setLocating(false);
    }
  }

  // Sin preferencias guardadas se pide primero el contexto en /profile.
  // Ionic cachea la página: solo se consulta de nuevo si cambian las preferencias (cuota global).
  useIonViewWillEnter(() => {
    const saved = loadPlanPreferences();
    if (!saved) {
      router.push('/profile', 'none', 'replace');
      return;
    }
    setPreferences((current) => (current && samePlanPreferences(current, saved) ? current : saved));
  });

  useEffect(() => {
    if (!preferences) return;
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    setBase(null);
    setExcludedSurpriseId(null);
    // Sin red no se gasta una llamada: la cola persistente permite guardar el plan.
    if (!online) {
      setStatus('error');
      setError(OFFLINE_PLAN_MESSAGE);
      return () => controller.abort();
    }
    // Diferido: en StrictMode el primer montaje se cancela antes de gastar cuota híbrida.
    const timer = window.setTimeout(() => {
      // La ubicación no forma parte de la petición: se aplica después, en el dispositivo.
      loadPlanRecommendations(toCatalogFilters(preferences), controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setBase(result);
          setStatus('ready');
        })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          setError(cause instanceof Error ? cause.message : 'No se pudieron cargar tus recomendaciones.');
          setStatus('error');
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [preferences, retryKey]);

  // Al reconectar no se consulta sola (gastaría cuota híbrida): solo se avisa de
  // que el reintento manual ya puede funcionar. Al perder la red se retracta ese
  // aviso para no invitar a reintentar sin conexión. Otros errores no se tocan.
  useEffect(() => {
    setError((current) => {
      if (online && current === OFFLINE_PLAN_MESSAGE) return RECONNECTED_PLAN_MESSAGE;
      if (!online && current === RECONNECTED_PLAN_MESSAGE) return OFFLINE_PLAN_MESSAGE;
      return current;
    });
  }, [online]);

  // Cambiar la ubicación solo reordena candidatos ya cargados; no repite la consulta híbrida.
  const data = useMemo(
    () => (base && preferences ? applyPlanLocation(base, toCatalogFilters(preferences), location) : null),
    [base, preferences, location],
  );
  const recommendedIds = useMemo(
    () => data?.recommendations.resultados.map(({ id }) => id) ?? [],
    [data],
  );
  const surprise = useMemo(
    () => (data ? pickSurprisePlace(data.pool, recommendedIds, excludedSurpriseId) : null),
    [data, recommendedIds, excludedSurpriseId],
  );
  const surpriseCard = useMemo(() => (surprise ? toCatalogCardPlace(surprise) : null), [surprise]);
  // Sin otra alternativa fuera de recomendaciones no se ofrece «Sorpréndeme otra vez».
  const nextSurprise = useMemo(
    () => (data && surprise ? pickSurprisePlace(data.pool, recommendedIds, surprise.id) : null),
    [data, recommendedIds, surprise],
  );

  const openPlace = (place: SurprisePlace) => router.push(`/places/${place.id}`, 'forward');
  const editPreferences = () => router.push('/profile', 'forward');
  const shuffleSurprise = () => {
    if (!surprise || !nextSurprise) return;
    setExcludedSurpriseId(surprise.id);
  };

  const filterLabels = preferences ? describePlanFilters(preferences) : [];
  const isEmpty = status === 'ready' && data !== null
    && data.recommendations.resultados.length === 0 && data.pool.length === 0;

  function renderRecommendations() {
    if (status === 'loading') {
      return (
        <div className={styles.feedback} role="status">
          <IonSpinner name="crescent" aria-hidden="true" />
          <p className={styles.feedbackText}>Buscando lugares para tu plan…</p>
        </div>
      );
    }
    if (status === 'error') {
      return (
        <div className={styles.feedback}>
          <p className={styles.feedbackText} role="alert">
            No pudimos cargar tus recomendaciones. {error}
          </p>
          <IonButton size="small" disabled={retrying} onClick={retryPlan}>
            Reintentar
          </IonButton>
        </div>
      );
    }
    if (isEmpty || !data) {
      return (
        <div className={styles.feedback}>
          <p className={styles.feedbackText}>
            No hay lugares para tu contexto todavía. Prueba quitando algún filtro o con otro presupuesto.
          </p>
          <IonButton size="small" fill="outline" onClick={editPreferences}>
            Editar preferencias
          </IonButton>
        </div>
      );
    }
    return <RecommendationResults result={data.recommendations} flush />;
  }

  return (
    <IonPage>
      <IonContent fullscreen className={styles.content}>
        {preferences && (
          <div className={styles.page}>
            <header className={styles.brand}>
              <BrandLogo className={styles.logoMark} />
              <span className={styles.brandName}>QuePlan!</span>
            </header>

            {status === 'ready' && surpriseCard && (
              <SurpriseCard
                place={surpriseCard}
                reason={buildSurpriseReason(preferences)}
                onViewPlace={openPlace}
                onShuffle={shuffleSurprise}
                canShuffle={Boolean(nextSurprise)}
              />
            )}

            <section className={styles.intro}>
              <h2 className={styles.title}>Tus recomendaciones</h2>
              <p className={styles.subtitle}>Hasta tres ideas basadas en tu contexto</p>
            </section>

            <section className={styles.summary} aria-label="Resumen de tu plan">
              <div className={styles.summaryHeader}>
                <p className={styles.summaryTitle}>Tus filtros</p>
                <IonButton fill="clear" size="small" className={styles.edit} onClick={editPreferences}>
                  Editar
                </IonButton>
              </div>
              {filterLabels.length > 0 || preferences.query ? (
                <ul className={styles.chips}>
                  {filterLabels.map((label) => (
                    <li key={label} className={styles.chip}>{label}</li>
                  ))}
                  {preferences.query && (
                    <li className={`${styles.chip} ${styles.chipQuery}`}>
                      <IonIcon icon={searchOutline} aria-hidden="true" />
                      “{preferences.query}”
                    </li>
                  )}
                </ul>
              ) : (
                <p className={styles.summaryEmpty}>Sin filtros: todo el catálogo</p>
              )}
            </section>

            <section className={styles.summary} aria-label="Cercanía de recomendaciones">
              <IonButton size="small" fill="outline" disabled={locating || status === 'loading'} onClick={() => { void activateLocation(); }}>
                {locating ? 'Buscando tu ubicación…' : location ? 'Actualizar ubicación' : 'Priorizar lugares cercanos'}
              </IonButton>
              {location && (
                <>
                  <p role="status" className={styles.subtitle}>Cercanía activada · precisión aproximada {Math.round(location.accuracyMeters)} m. Distancias en línea recta.</p>
                  <IonButton size="small" fill="clear" disabled={locating} onClick={() => { setLocation(null); setLocationError(''); }}>
                    No usar ubicación
                  </IonButton>
                </>
              )}
              {locationError && <p role="alert" className={styles.subtitle}>{locationError}</p>}
              {!location && <p className={styles.subtitle}>Opcional. Tu ubicación no se guarda ni se envía al servidor.</p>}
            </section>
            <div aria-busy={status === 'loading'}>{renderRecommendations()}</div>
            {status === 'error' && (
              <CatalogPlanRequest key={JSON.stringify(preferences)} preferences={preferences} />
            )}
          </div>
        )}
      </IonContent>
    </IonPage>
  );
}
