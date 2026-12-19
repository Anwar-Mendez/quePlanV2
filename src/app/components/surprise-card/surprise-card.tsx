import type { KeyboardEvent } from 'react';
import { IonButton, IonIcon } from '@ionic/react';
import { arrowForward, refreshOutline } from 'ionicons/icons';
import type { PlaceCardData } from '../../types/place';
import { TreasureArt } from '../scene-illustrations/scene-illustrations';
import PlaceThumbnail from '../place-thumbnail/place-thumbnail';
import styles from './surprise-card.module.css';

export type SurprisePlace = Pick<PlaceCardData, 'id' | 'name' | 'imageUrl'>;

interface SurpriseCardProps {
  place: SurprisePlace;
  /** Por qué se eligió el lugar (p. ej. "Coincide con tu perfil…"). */
  reason: string;
  onViewPlace: (place: SurprisePlace) => void;
  onShuffle: () => void;
  /** Si no hay otra alternativa fuera de recomendaciones, desactiva el botón. */
  canShuffle?: boolean;
  className?: string;
}

/** Sección "¡Sorpréndeme!": propone un lugar inesperado. Solo presentación; la elección llega por props. */
export default function SurpriseCard({ place, reason, onViewPlace, onShuffle, canShuffle = true, className }: SurpriseCardProps) {
  const viewPlace = () => onViewPlace(place);
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      viewPlace();
    }
  };

  return (
    <section className={`${styles.surprise} ${className ?? ''}`} aria-labelledby="surprise-title">
      <div>
        <h1 id="surprise-title" className={styles.title}>¡Sorpréndeme!</h1>
        <p className={styles.subtitle}>Una opción inesperada, dentro de tus filtros.</p>
      </div>

      <div className={styles.hero}>
        <TreasureArt className={styles.heroArt} />
        <div className={styles.heroCaption}>
          <p className={styles.heroTitle}>Una sorpresa para ti</p>
          <p className={styles.heroHint}>Elegida según tu plan</p>
        </div>
      </div>

      <h2 className={styles.sectionTitle}>Tu propuesta de hoy</h2>
      <article className={styles.proposal} role="link" tabIndex={0} onClick={viewPlace} onKeyDown={handleKeyDown}>
        <PlaceThumbnail key={place.id + ':' + (place.imageUrl ?? '')}
          url={place.imageUrl} name={place.name} className={styles.proposalArt} />
        <div className={styles.proposalBody}>
          <h3 className={styles.placeName}>{place.name}</h3>
          <p className={styles.reason}>{reason}</p>
          <span className={styles.link}>Ver ficha →</span>
        </div>
      </article>

      <IonButton expand="block" className={styles.primary} onClick={viewPlace}>
        Ver el lugar
        <IonIcon icon={arrowForward} slot="end" aria-hidden="true" />
      </IonButton>
      <IonButton expand="block" className={styles.secondary} onClick={onShuffle} disabled={!canShuffle}>
        Sorpréndeme otra vez
        <IonIcon icon={refreshOutline} slot="end" aria-hidden="true" />
      </IonButton>
    </section>
  );
}
