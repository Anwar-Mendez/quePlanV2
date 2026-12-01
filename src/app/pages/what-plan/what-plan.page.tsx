import { useEffect, useMemo, useState } from 'react';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonPage,
  IonSpinner,
  useIonRouter,
  useIonViewWillEnter,
} from '@ionic/react';
import BrandLogo from '../../components/brand-logo/brand-logo';
import RecommendationResults from '../../components/recommendation-results/recommendation-results';
import SurpriseCard, { type SurprisePlace } from '../../components/surprise-card/surprise-card';
import { toCatalogCardPlace } from '../../data/catalog-adapter';
import { companions } from '../../data/plan-options';
import type { CatalogPlace } from '../../services/catalog.service';
import {
  loadPlanPreferences,
  toCatalogFilters,
  type PlanPreferences,
} from '../../services/plan-preferences.service';
import { loadPlanRecommendations, type PlanRecommendations } from '../../services/plan-recommendations.service';
import { buildSurpriseReason, pickSurprisePlace } from '../../services/surprise.service';
import CatalogPlanRequest from './catalog-plan-request';
import styles from './what-plan.module.css';

type PlanStatus = 'loading' | 'error' | 'ready';

function samePreferences(a: PlanPreferences, b: PlanPreferences): boolean {
  return a.profile === b.profile && a.companion === b.companion
    && a.intention === b.intention && a.budget === b.budget;
}

export default function WhatPlanPage() {
  const router = useIonRouter();
  const [preferences, setPreferences] = useState<PlanPreferences | null>(null);
  const [status, setStatus] = useState<PlanStatus>('loading');
  const [data, setData] = useState<PlanRecommendations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [surprise, setSurprise] = useState<CatalogPlace | null>(null);

  // Sin preferencias guardadas se pide primero el contexto en /profile.
  // Ionic cachea la página: solo se consulta de nuevo si cambian las preferencias (cuota global).
  useIonViewWillEnter(() => {
    const saved = loadPlanPreferences();
    if (!saved) {
      router.push('/profile', 'none', 'replace');
      return;
    }
    setPreferences((current) => (current && samePreferences(current, saved) ? current : saved));
  });

  useEffect(() => {
    if (!preferences) return;
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    setData(null);
    setSurprise(null);
    // Sin red no se gasta una llamada: la cola persistente permite guardar el plan.
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('error');
      setError('Sin conexión. Guarda la solicitud para enviarla cuando vuelvas a tener red.');
      return () => controller.abort();
    }
    // Diferido: en StrictMode el primer montaje se cancela antes de gastar cuota híbrida.
    const timer = window.setTimeout(() => {
      loadPlanRecommendations(toCatalogFilters(preferences), controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setData(result);
          setSurprise(pickSurprisePlace(result.pool, result.recommendations.resultados.map(({ id }) => id)));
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

  const recommendedIds = useMemo(
    () => data?.recommendations.resultados.map(({ id }) => id) ?? [],
    [data],
  );
  const surpriseCard = useMemo(() => (surprise ? toCatalogCardPlace(surprise) : null), [surprise]);

  const openPlace = (place: SurprisePlace) => router.push(`/places/${place.id}`, 'forward');
  const editPreferences = () => router.push('/profile', 'forward');
  const shuffleSurprise = () => {
    if (data && surprise) setSurprise(pickSurprisePlace(data.pool, recommendedIds, surprise.id));
  };

  const companionIcon = companions.find((option) => option.label === preferences?.companion)?.icon;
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
          <IonButton size="small" onClick={() => setRetryKey((value) => value + 1)}>
            Reintentar
          </IonButton>
        </div>
      );
    }
    if (isEmpty || !data) {
      return (
        <div className={styles.feedback}>
          <p className={styles.feedbackText}>
            No hay lugares para tu contexto todavía. Prueba con otra compañía, intención o presupuesto.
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
              />
            )}

            <section className={styles.intro}>
              <h2 className={styles.title}>Tus recomendaciones</h2>
              <p className={styles.subtitle}>Hasta tres ideas basadas en tu contexto</p>
            </section>

            <section className={styles.summary} aria-label="Resumen de tu plan">
              <div className={styles.summaryHeader}>
                <p className={styles.summaryContext}>
                  {companionIcon && <IonIcon icon={companionIcon} className={styles.summaryIcon} aria-hidden="true" />}
                  {preferences.companion}
                  <span className={styles.separator} aria-hidden="true">·</span>
                  {preferences.intention}
                </p>
                <IonButton fill="clear" size="small" className={styles.edit} onClick={editPreferences}>
                  Editar
                </IonButton>
              </div>
              <p className={styles.summaryBudget}>Presupuesto: {preferences.budget} MXN</p>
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
