import { IonButton, IonContent, IonIcon, IonPage } from '@ionic/react';
import { chevronBack, navigateOutline } from 'ionicons/icons';
import PhotoCarousel from '../../components/photo-carousel/photo-carousel';
import styles from './place-detail.module.css';

interface PlaceDetailViewProps {
  name: string;
  categories: string[];
  photos: string[];
  description: string;
  address?: string;
  facts: [string, string | null][];
  onBack: () => void;
  preview?: boolean;
  cachedNotice?: string;
  onRefresh?: () => void;
}

export default function PlaceDetailView({
  name, categories, photos, description, address, facts, onBack, preview, cachedNotice, onRefresh,
}: PlaceDetailViewProps) {
  const destination = address?.trim();
  const directionsUrl = destination
    ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(`${name}, ${destination}, Cancún, México`)
    : undefined;

  return (
    <IonPage>
      <IonContent fullscreen>
        <article className={styles.page} aria-label={name}>
          <IonButton className={styles.back} fill="clear" onClick={onBack}>
            <IonIcon slot="start" icon={chevronBack} aria-hidden="true" />Volver
          </IonButton>
          <header className={styles.heading}>
            {preview && <p>Ficha de ejemplo</p>}
            <h1>{name}</h1>
            {categories.length > 0 && <p>{categories.join(' · ')}</p>}
          </header>
          {cachedNotice && <div>
            <p role="status">{cachedNotice}</p>
            {onRefresh && <IonButton fill="outline" onClick={onRefresh}>Actualizar ficha</IonButton>}
          </div>}
          <div className={styles.layout}>
            <PhotoCarousel photoUrls={photos} placeName={name} showArrows className={styles.gallery} />
            <div className={styles.details}>
              {description && <p className={styles.paragraph}>{description}</p>}
              {directionsUrl
                ? <a className={styles.directions} href={directionsUrl} target="_blank" rel="noopener noreferrer">
                    <IonIcon icon={navigateOutline} aria-hidden="true" />Cómo llegar en Google Maps
                  </a>
                : <button type="button" className={styles.directions} disabled>Cómo llegar · Sin dirección</button>}
              {facts.some(([, value]) => value) && <dl className={styles.facts}>
                {facts.map(([label, value]) => value && (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>}
            </div>
          </div>
        </article>
      </IonContent>
    </IonPage>
  );
}
