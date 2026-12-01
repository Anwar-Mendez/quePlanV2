import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { IonButton, IonContent, IonIcon, IonPage, useIonRouter, useIonViewWillEnter } from '@ionic/react';
import BrandLogo from '../../components/brand-logo/brand-logo';
import { sceneByIllustration } from '../../components/scene-illustrations/scene-illustrations';
import SurpriseCard from '../../components/surprise-card/surprise-card';
import { companionPhrase, companions, intentionPlaces } from '../../data/plan-options';
import { getPlaceById } from '../../data/places';
import { loadPlanPreferences, type PlanPreferences } from '../../services/plan-preferences.service';
import { buildSurpriseReason, pickSurprisePlace } from '../../services/surprise.service';
import type { PlaceCatalog } from '../../types/place';
import CatalogPlanRequest from './catalog-plan-request';
import styles from './what-plan.module.css';

interface Recommendation {
  rank: number;
  reason: string;
  place: PlaceCatalog;
}

function buildRecommendations({ companion, intention, budget }: PlanPreferences): Recommendation[] {
  const reasons = [
    `Por tu intención: ${intention.toLowerCase()}.`,
    `Dentro de tu presupuesto (${budget}).`,
    `Adecuada para ${companionPhrase[companion]}.`,
  ];
  return (intentionPlaces[intention] ?? [])
    .map(getPlaceById)
    .filter((place): place is PlaceCatalog => place !== undefined)
    .map((place, index) => ({ rank: index + 1, reason: reasons[index], place }));
}

function RecommendationCard({ rank, reason, place }: Recommendation) {
  const router = useIonRouter();
  const Art = sceneByIllustration[place.illustration];

  const openPlace = () => router.push(`/places/${place.id}`, 'forward');
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPlace();
    }
  };

  return (
    <article className={styles.card} role="link" tabIndex={0} onClick={openPlace} onKeyDown={handleKeyDown}>
      <div className={styles.media}>
        <Art className={styles.image} />
        <span className={`${styles.rank} ${rank === 1 ? styles.rankFirst : ''}`}>
          {String(rank).padStart(2, '0')}
        </span>
      </div>
      <div className={styles.body}>
        <h2 className={styles.cardTitle}>Opción compatible {rank}</h2>
        <p className={styles.whyLabel}>Por qué encaja</p>
        <p className={styles.reason}>{reason}</p>
        <span className={styles.link}>Ver lugar →</span>
      </div>
    </article>
  );
}

export default function WhatPlanPage() {
  const router = useIonRouter();
  const [preferences, setPreferences] = useState<PlanPreferences | null>(null);
  const [surprise, setSurprise] = useState<PlaceCatalog | null>(null);

  // Sin preferencias guardadas se pide primero el contexto en /profile.
  useIonViewWillEnter(() => {
    const saved = loadPlanPreferences();
    if (!saved) {
      router.push('/profile', 'none', 'replace');
      return;
    }
    setPreferences(saved);
    setSurprise(pickSurprisePlace(saved));
  });

  const openPlace = (place: PlaceCatalog) => router.push(`/places/${place.id}`, 'forward');

  const companionIcon = companions.find((option) => option.label === preferences?.companion)?.icon;

  return (
    <IonPage>
      <IonContent fullscreen className={styles.content}>
        {preferences && (
          <div className={styles.page}>
            <header className={styles.brand}>
              <BrandLogo className={styles.logoMark} />
              <span className={styles.brandName}>QuePlan!</span>
            </header>

            <section className={styles.intro}>
              <h1 className={styles.title}>Tu plan en Cancún</h1>
            </section>

            <section className={styles.summary} aria-label="Resumen de tu plan">
              <div className={styles.summaryHeader}>
                <p className={styles.summaryContext}>
                  {companionIcon && <IonIcon icon={companionIcon} className={styles.summaryIcon} aria-hidden="true" />}
                  {preferences.companion}
                  <span className={styles.separator} aria-hidden="true">·</span>
                  {preferences.intention}
                </p>
                <IonButton
                  fill="clear"
                  size="small"
                  className={styles.edit}
                  onClick={() => router.push('/profile', 'forward')}
                >
                  Editar
                </IonButton>
              </div>
              <p className={styles.summaryBudget}>Presupuesto: {preferences.budget} MXN</p>
              <p className={styles.subtitle}>{preferences.profile}</p>
            </section>

            <CatalogPlanRequest key={JSON.stringify(preferences)} preferences={preferences} />

            <section className={styles.intro}>
              <h2 className={styles.title}>Ideas de ejemplo</h2>
              <p className={styles.subtitle}>Sugerencias locales que puedes explorar sin conexión.</p>
            </section>
            {surprise && (
              <SurpriseCard
                place={surprise}
                reason={buildSurpriseReason(preferences)}
                onViewPlace={openPlace}
                onShuffle={() => setSurprise(pickSurprisePlace(preferences, surprise.id))}
              />
            )}
            <div className={styles.list}>
              {buildRecommendations(preferences).map((recommendation) => (
                <RecommendationCard key={recommendation.place.id} {...recommendation} />
              ))}
            </div>
          </div>
        )}
      </IonContent>
    </IonPage>
  );
}
