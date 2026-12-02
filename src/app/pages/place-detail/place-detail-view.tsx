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
  coordinates?: { lat: number; lng: number } | null;
  facts: [string, string | null][];
  onBack: () => void;
  cachedNotice?: string;
  onRefresh?: () => void;
}

const DIRECTIONS_URL = 'https://www.google.com/maps/dir/?api=1&destination=';

/** Prefiere las coordenadas del catálogo; si faltan, usa la dirección como texto. */
function buildDirectionsUrl(name: string, address?: string, coordinates?: { lat: number; lng: number } | null) {
  if (coordinates) return DIRECTIONS_URL + encodeURIComponent(`${coordinates.lat},${coordinates.lng}`);
  const destination = address?.trim();
  return destination
    ? DIRECTIONS_URL + encodeURIComponent(`${name}, ${destination}, Cancún, México`)
    : undefined;
}

export default function PlaceDetailView({
  name, categories, photos, description, address, coordinates, facts, onBack, cachedNotice, onRefresh,
}: PlaceDetailViewProps) {
  const directionsUrl = buildDirectionsUrl(name, address, coordinates);

  return (
    <IonPage>
      <IonContent fullscreen>
        <article className={styles.page} aria-label={name}>
          <IonButton className={styles.back} fill="clear" onClick={onBack}>
            <IonIcon slot="start" icon={chevronBack} aria-hidden="true" />Volver
          </IonButton>
          <PhotoCarousel photoUrls={photos} placeName={name} showArrows className={styles.gallery} />
          <header className={styles.heading}>
            <h1>{name}</h1>
            {categories.length > 0 && <p>{categories.join(' · ')}</p>}
          </header>
          {cachedNotice && <div>
            <p role="status">{cachedNotice}</p>
            {onRefresh && <IonButton fill="outline" onClick={onRefresh}>Actualizar ficha</IonButton>}
          </div>}
          <div className={styles.layout}>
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
