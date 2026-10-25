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
import {
  arrowBack,
  call,
  cameraOutline,
  chevronBack,
  heart,
  heartOutline,
  navigate,
  shareOutline,
} from 'ionicons/icons';
import PlaceIllustrationImage from '../../components/place-illustration/place-illustration';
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
            <IonButton routerLink="/explore" routerDirection="back">
              Volver a explorar
            </IonButton>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  // Imágenes 7 y 8; si la galería es más corta, las siguientes disponibles.
  const sideImages = place.gallery.length >= 8 ? place.gallery.slice(6, 8) : place.gallery.slice(1, 3);

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className={styles.page}>
        <IonButton
          fill="clear"
          size="small"
          routerLink="/explore"
          routerDirection="back"
          className={`${styles.backLink} ${styles.desktopOnly}`}
        >
          <IonIcon slot="start" icon={chevronBack} />
          Volver a explorar
        </IonButton>

        <div className={`${styles.gallery} ${styles.desktopOnly}`}>
          <PhotoCarousel slides={place.gallery.slice(0, 6)} showArrows className={styles.galleryCarousel} />
          {sideImages.map((variant, i) => (
            <PlaceIllustrationImage key={i} variant={variant} className={styles.galleryImage} />
          ))}
        </div>

        <div className={`${styles.hero} ${styles.mobileOnly}`}>
          <PhotoCarousel slides={place.gallery} />
          <IonBackButton
            defaultHref="/explore"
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
              className={`${styles.favorite} ${styles.mobileOnly}`}
              aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar'}
              onClick={() => setIsFavorite((value) => !value)}
            >
              <IonIcon slot="icon-only" icon={isFavorite ? heart : heartOutline} />
            </IonButton>
          </div>

          <p className={`${styles.chipsText} ${styles.desktopOnly}`}>{place.chips.join(' • ')}</p>
          <FilterChips className={`${styles.chips} ${styles.mobileOnly}`} options={place.chips} selected={place.chips[0]} />

          <p className={`${styles.meta} ${styles.desktopOnly}`}>
            <RatingDisplay rating={place.rating} />
            <span>({place.reviews} reseñas)</span>
            <span>· {place.distanceKm} km de tu ubicación</span>
          </p>

          <div className={`${styles.ratingRow} ${styles.mobileOnly}`}>
            <RatingDisplay rating={place.rating} reviews={place.reviews} large />
            <IonButton fill="clear" size="small" className={styles.reviewsLink}>
              Ver reseñas →
            </IonButton>
          </div>

          <h2 className={`${styles.sectionTitle} ${styles.mobileOnly}`}>{place.headline}</h2>
          <p className={styles.paragraph}>{place.longDescription}</p>

          <div className={`${styles.actionsPanel} ${styles.desktopOnly}`}>
            <IonButton color="primary" className={styles.directions}>
              <IonIcon slot="start" icon={navigate} />
              Cómo llegar
            </IonButton>
            <IonButton fill="clear" className={styles.call}>
              <IonIcon slot="start" icon={call} />
              Llamar
            </IonButton>
            <IonButton fill="clear" className={styles.call}>
              <IonIcon slot="start" icon={cameraOutline} />
              Añadir foto del lugar
            </IonButton>
          </div>

          <div className={styles.mobileOnly}>
            <PhotoUploader />
          </div>

          <h2 className={`${styles.sectionTitle} ${styles.mobileOnly}`}>Opiniones de la comunidad</h2>
          <h2 className={`${styles.sectionTitle} ${styles.desktopOnly}`}>Reseñas guardadas en este dispositivo</h2>
          <div className={styles.reviews}>
            {place.reviewsList.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
        </div>
        </div>
      </IonContent>

      <IonFooter className={`${styles.footer} ${styles.mobileOnly}`}>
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
