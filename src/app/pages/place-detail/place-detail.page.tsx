import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  IonBackButton,
  IonButton,
  IonContent,
  IonFooter,
  IonIcon,
  IonPage,
} from '@ionic/react';
import { arrowBack, call, heart, heartOutline, navigate, shareOutline } from 'ionicons/icons';
import PhotoCarousel from '../../components/photo-carousel/photo-carousel';
import FilterChips from '../../components/filter-chips/filter-chips';
import RatingDisplay from '../../components/rating-display/rating-display';
import PhotoUploader from '../../components/photo-uploader/photo-uploader';
import ReviewCard from '../../components/review-card/review-card';
import { getPlaceById } from '../../data/places';
import styles from './place-detail.module.css';

export default function PlaceDetailPage() {
  const { placeId } = useParams<{ placeId: string }>();
  const place = placeId ? getPlaceById(placeId) : undefined;
  const [isFavorite, setIsFavorite] = useState(false);

  if (!place) {
    return (
      <IonPage>
        <IonContent>
          <div className={styles.notFound}>
            <h1 className={styles.notFoundTitle}>Lugar no encontrado</h1>
            <p className={styles.paragraph}>Es posible que el lugar ya no exista.</p>
            <IonButton routerLink="/home" routerDirection="back">
              Volver al inicio
            </IonButton>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className={styles.hero}>
          <PhotoCarousel slides={place.gallery} />
          <IonBackButton
            defaultHref="/home"
            text=""
            icon={arrowBack}
            className={`${styles.circle} ${styles.back}`}
            aria-label="Volver"
          />
          <IonButton fill="clear" className={`${styles.circle} ${styles.share}`} aria-label="Compartir">
            <IonIcon slot="icon-only" icon={shareOutline} />
          </IonButton>
        </div>

        <div className={styles.sheet}>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>{place.name}</h1>
            <IonButton
              fill="clear"
              className={styles.favorite}
              aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar'}
              onClick={() => setIsFavorite((value) => !value)}
            >
              <IonIcon slot="icon-only" icon={isFavorite ? heart : heartOutline} />
            </IonButton>
          </div>

          <FilterChips className={styles.chips} options={place.chips} selected={place.chips[0]} />

          <div className={styles.ratingRow}>
            <RatingDisplay rating={place.rating} reviews={place.reviews} large />
            <IonButton fill="clear" size="small" className={styles.reviewsLink}>
              Ver reseñas →
            </IonButton>
          </div>

          <h2 className={styles.sectionTitle}>{place.headline}</h2>
          <p className={styles.paragraph}>{place.longDescription}</p>

          <PhotoUploader />

          <h2 className={styles.sectionTitle}>Opiniones de la comunidad</h2>
          <div className={styles.reviews}>
            {place.reviewsList.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
        </div>
      </IonContent>

      <IonFooter className={styles.footer}>
        <div className={styles.actions}>
          <IonButton fill="clear" className={styles.call}>
            <IonIcon slot="start" icon={call} />
            Llamar
          </IonButton>
          <IonButton color="primary" className={styles.directions}>
            <IonIcon slot="start" icon={navigate} />
            Cómo llegar
          </IonButton>
        </div>
      </IonFooter>
    </IonPage>
  );
}
