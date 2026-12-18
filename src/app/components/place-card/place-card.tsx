import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { IonIcon, useIonRouter } from '@ionic/react';
import { imageOutline } from 'ionicons/icons';
import type { PlaceCardData } from '../../types/place';
import styles from './place-card.module.css';

interface PlaceCardProps {
  place: PlaceCardData;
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

export default function PlaceCard({ place, children }: PlaceCardProps) {
  const router = useIonRouter();
  const detailPath = `/places/${encodeURIComponent(place.id)}`;
  const imageUrl = place.imageUrl?.trim() || null;

  function openDetail(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(detailPath, 'forward');
  }

  return (
    <article className={styles.card}>
      <div className={styles.imageWrap}>
        <PlacePhoto key={imageUrl ?? ''} url={imageUrl} name={place.name} />
      </div>
      <div className={styles.body}>
        <h3 className={styles.name}>{place.name}</h3>
        <p className={styles.category}>{place.category}</p>
        <p className={styles.price}>{place.priceLabel}</p>
        {place.description && <p className={styles.meta}>{place.description}</p>}
        {place.address && <p className={styles.meta}>{place.address}</p>}
        {children}
        <a className={styles.link} href={detailPath} onClick={openDetail} aria-label={`Ver ficha de ${place.name}`}>
          Ver ficha →
        </a>
      </div>
    </article>
  );
}
