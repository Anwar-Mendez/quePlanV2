import { IonIcon } from '@ionic/react';
import { star, starOutline } from 'ionicons/icons';
import styles from './rating-display.module.css';

interface RatingDisplayProps {
  rating: number;
  reviews?: number;
  /** Versión grande para la pantalla de detalle: "☆ 4.9 (128 opiniones)". */
  large?: boolean;
}

/** En tarjetas las reseñas son "(128)" en móvil y "128 reseñas" en viewport ancho. */
export default function RatingDisplay({ rating, reviews, large = false }: RatingDisplayProps) {
  if (large) {
    return (
      <span className={`${styles.rating} ${styles.large}`}>
        <IonIcon icon={starOutline} className={styles.star} aria-hidden="true" />
        <span className={styles.value}>{rating.toFixed(1)}</span>
        {reviews !== undefined && <span className={styles.reviewsShort}>({reviews} opiniones)</span>}
      </span>
    );
  }

  return (
    <span className={styles.rating}>
      <IonIcon icon={star} className={styles.star} aria-hidden="true" />
      <span className={styles.value}>{rating.toFixed(1)}</span>
      {reviews !== undefined && (
        <>
          <span className={styles.reviewsShort}>({reviews})</span>
          <span className={styles.reviewsLong}>· {reviews} reseñas</span>
        </>
      )}
    </span>
  );
}
