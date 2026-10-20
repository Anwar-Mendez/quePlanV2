import { useState } from 'react';
import { IonButton, IonIcon } from '@ionic/react';
import { heart, heartOutline } from 'ionicons/icons';
import type { Place } from '../../types/place';
import PlaceIllustrationImage from '../place-illustration/place-illustration';
import RatingDisplay from '../rating-display/rating-display';
import styles from './place-card.module.css';

interface PlaceCardProps {
  place: Place;
  variant?: 'featured' | 'compact';
}

export default function PlaceCard({ place, variant = 'featured' }: PlaceCardProps) {
  const [isFavorite, setIsFavorite] = useState(false);

  if (variant === 'compact') {
    return (
      <article className={styles.compact}>
        <PlaceIllustrationImage variant={place.illustration} className={styles.thumb} />
        <div className={styles.compactBody}>
          <h3 className={styles.compactName}>{place.name}</h3>
          <p className={styles.compactMeta}>
            <RatingDisplay rating={place.rating} />
            <span className={styles.mobileOnly}>· {place.category} · {place.distanceKm} km</span>
            <span className={styles.desktopOnly}>· Cerca de ti</span>
          </p>
        </div>
      </article>
    );
  }

  return (
    <article className={styles.featured}>
      <div className={styles.imageWrap}>
        <PlaceIllustrationImage variant={place.illustration} className={styles.image} />
        <IonButton
          fill="clear"
          className={styles.favorite}
          aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar'}
          onClick={() => setIsFavorite((value) => !value)}
        >
          <IonIcon slot="icon-only" icon={isFavorite ? heart : heartOutline} />
        </IonButton>
      </div>
      <div className={styles.body}>
        <h3 className={styles.name}>{place.name}</h3>
        <p className={`${styles.description} ${styles.mobileOnly}`}>{place.description}</p>
        <p className={`${styles.description} ${styles.desktopOnly}`}>{place.tags}</p>
        <div className={styles.footer}>
          <RatingDisplay rating={place.rating} reviews={place.reviews} />
          <span className={styles.distance}>{place.distanceKm} km</span>
        </div>
      </div>
    </article>
  );
}
