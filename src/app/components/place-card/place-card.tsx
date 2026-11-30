import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { IonIcon, useIonRouter } from '@ionic/react';
import { heart, heartOutline, imageOutline } from 'ionicons/icons';
import type { PlaceCatalog } from '../../types/place';
import styles from './place-card.module.css';

/** Contrato visual: compatible con el adaptador de catálogo, sin consultas propias. */
export type PlaceCardData = Pick<PlaceCatalog, 'id' | 'name' | 'category' | 'description' | 'tags'> & {
  imageUrl?: string | null;
  priceLabel?: string;
};

interface PlaceCardProps {
  place: PlaceCardData;
  variant?: 'featured' | 'compact';
  preview?: boolean;
  children?: ReactNode;
}

function PlacePhoto({ url, name }: { url: string | null; name: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const showPhoto = Boolean(url) && status !== 'error';

  return (
    <div className={styles.media} aria-busy={showPhoto && status === 'loading'}>
      {showPhoto && (
        <img
          className={styles.photo}
          data-ready={status === 'ready'}
          src={url ?? undefined}
          alt={`Fotografía de ${name}`}
          loading="lazy"
          decoding="async"
          onLoad={() => setStatus('ready')}
          onError={() => setStatus('error')}
        />
      )}
      {(!showPhoto || status === 'loading') && (
        <div className={styles.placeholder}>
          <IonIcon icon={imageOutline} aria-hidden="true" />
          <span>{showPhoto ? 'Cargando fotografía…' : 'Fotografía no disponible'}</span>
        </div>
      )}
    </div>
  );
}

export default function PlaceCard({ place, variant = 'featured', preview = false, children }: PlaceCardProps) {
  const router = useIonRouter();
  const [isFavorite, setIsFavorite] = useState(false);
  const detailPath = `/places/${encodeURIComponent(place.id)}`;
  const imageUrl = place.imageUrl?.trim() || null;

  function openDetail(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(detailPath, 'forward');
  }

  return (
    <article className={`${styles.card} ${variant === 'compact' ? styles.compact : ''}`}>
      <div className={styles.imageWrap}>
        <PlacePhoto key={imageUrl ?? ''} url={imageUrl} name={place.name} />
        {preview && (
          <button
            type="button"
            className={styles.favorite}
            aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar'}
            aria-pressed={isFavorite}
            onClick={() => setIsFavorite((value) => !value)}
          >
            <IonIcon icon={isFavorite ? heart : heartOutline} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className={styles.body}>
        {preview && <span className={styles.preview}>Datos de ejemplo</span>}
        <h3 className={styles.name}>{place.name}</h3>
        <p className={styles.category}>{place.category}</p>
        <p className={styles.price}>{place.priceLabel ?? 'Precio no disponible'}</p>
        {place.description && <p className={styles.meta}>{place.description}</p>}
        {place.tags && <p className={styles.meta}>{place.tags}</p>}
        {children}
        <a className={styles.link} href={detailPath} onClick={openDetail} aria-label={`Ver ficha de ${place.name}`}>
          Ver ficha →
        </a>
      </div>
    </article>
  );
}
