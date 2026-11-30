import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, UIEvent } from 'react';
import { IonBadge, IonIcon } from '@ionic/react';
import { chevronBack, chevronForward, imageOutline } from 'ionicons/icons';
import type { PlaceIllustration } from '../../types/place';
import PlaceIllustrationImage from '../place-illustration/place-illustration';
import styles from './photo-carousel.module.css';

type PhotoCarouselProps = {
  showArrows?: boolean;
  className?: string;
} & (
  { slides: PlaceIllustration[]; photoUrls?: never; placeName?: never }
  | { photoUrls: string[]; placeName: string; slides?: never }
);

type Slide = { kind: 'illustration'; variant: PlaceIllustration } | { kind: 'photo'; url: string };

function PhotoPlaceholder({ loading = false }: { loading?: boolean }) {
  return (
    <div className={styles.placeholder}>
      <IonIcon icon={imageOutline} aria-hidden="true" />
      <span>{loading ? 'Cargando fotografía…' : 'Fotografía no disponible'}</span>
    </div>
  );
}

function RealPhoto({ url, name, index, active }: { url: string; name: string; index: number; active: boolean }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  return (
    <>
      {status !== 'error' && (
        <img
          className={styles.photo}
          data-ready={status === 'ready'}
          src={url}
          alt={`Fotografía ${index + 1} de ${name}`}
          loading={active ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setStatus('ready')}
          onError={() => setStatus('error')}
        />
      )}
      {status !== 'ready' && <PhotoPlaceholder loading={status === 'loading'} />}
    </>
  );
}

function CarouselTrack({ items, name, showArrows, className }: {
  items: Slide[];
  name: string;
  showArrows: boolean;
  className: string;
}) {
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const activeIndex = useRef(0);

  function goTo(next: number) {
    const track = trackRef.current;
    if (!track || items.length === 0) return;
    const target = Math.max(0, Math.min(items.length - 1, next));
    track.scrollTo({
      left: target * track.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const { scrollLeft, clientWidth } = event.currentTarget;
    if (clientWidth > 0 && items.length > 0) {
      const next = Math.max(0, Math.min(items.length - 1, Math.round(scrollLeft / clientWidth)));
      activeIndex.current = next;
      setIndex(next);
    }
  }

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (track.clientWidth > 0) track.scrollLeft = activeIndex.current * track.clientWidth;
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      goTo(event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  }

  return (
    <section className={`${styles.carousel} ${className}`} aria-label={`Galería de ${name}`}>
      {items.length === 0 ? <PhotoPlaceholder /> : (
        <>
          <div ref={trackRef} className={styles.track} onScroll={handleScroll}
            onKeyDown={handleKeyDown} tabIndex={items.length > 1 ? 0 : undefined}
            aria-label="Fotografías; usa las flechas para navegar">
            {items.map((item, i) => (
              <div key={i} className={styles.slide} aria-hidden={i !== index}>
                {item.kind === 'photo'
                  ? <RealPhoto url={item.url} name={name} index={i} active={i === index} />
                  : <PlaceIllustrationImage variant={item.variant} className={styles.illustration} />}
              </div>
            ))}
          </div>
          {showArrows && items.length > 1 && (
            <>
              <button type="button" className={`${styles.arrow} ${styles.prev}`}
                onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Foto anterior">
                <IonIcon icon={chevronBack} aria-hidden="true" />
              </button>
              <button type="button" className={`${styles.arrow} ${styles.next}`}
                onClick={() => goTo(index + 1)} disabled={index === items.length - 1} aria-label="Foto siguiente">
                <IonIcon icon={chevronForward} aria-hidden="true" />
              </button>
            </>
          )}
          <IonBadge role="status" aria-live="polite" className={`${styles.counter} ${showArrows ? styles.counterInset : ''}`}>
            {index + 1} de {items.length}
          </IonBadge>
        </>
      )}
    </section>
  );
}

/** Galería real de Storage; las ilustraciones se reservan para fichas locales de ejemplo. */
export default function PhotoCarousel(props: PhotoCarouselProps) {
  const items: Slide[] = props.photoUrls !== undefined
    ? [...new Set(props.photoUrls.map((url) => url.trim()).filter(Boolean))].map((url) => ({ kind: 'photo', url }))
    : props.slides.map((variant) => ({ kind: 'illustration', variant }));
  return <CarouselTrack key={JSON.stringify(items)} items={items} name={props.placeName ?? 'ejemplo'}
    showArrows={props.showArrows ?? false} className={props.className ?? ''} />;
}
