import { IonIcon } from '@ionic/react';
import { star } from 'ionicons/icons';
import styles from './rating-display.module.css';

interface RatingDisplayProps {
  rating: number;
  reviews?: number;
}

export default function RatingDisplay({ rating, reviews }: RatingDisplayProps) {
  return (
    <span className={styles.rating}>
      <IonIcon icon={star} className={styles.star} aria-hidden="true" />
      <span className={styles.value}>{rating.toFixed(1)}</span>
      {reviews !== undefined && <span className={styles.reviews}>({reviews})</span>}
    </span>
  );
}
