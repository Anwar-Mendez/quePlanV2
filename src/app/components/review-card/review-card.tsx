import { IonIcon } from '@ionic/react';
import { star } from 'ionicons/icons';
import type { Review } from '../../types/review';
import styles from './review-card.module.css';

interface ReviewCardProps {
  review: Review;
}

const MAX_STARS = 5;

export default function ReviewCard({ review }: ReviewCardProps) {
  return (
    <article className={styles.card}>
      <header className={styles.header}>
        <span className={styles.avatar} aria-hidden="true">
          {review.author.charAt(0)}
        </span>
        <span className={styles.author}>{review.author}</span>
        <span className={styles.stars} aria-label={`${review.rating} de ${MAX_STARS} estrellas`}>
          {Array.from({ length: review.rating }, (_, i) => (
            <IonIcon key={i} icon={star} />
          ))}
        </span>
      </header>
      <p className={styles.text}>{review.text}</p>
    </article>
  );
}
