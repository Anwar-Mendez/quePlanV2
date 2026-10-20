import { useRef, useState } from 'react';
import type { UIEvent } from 'react';
import { IonBadge, IonIcon } from '@ionic/react';
import { chevronBack, chevronForward } from 'ionicons/icons';
import type { PlaceIllustration } from '../../types/place';
import PlaceIllustrationImage from '../place-illustration/place-illustration';
import styles from './photo-carousel.module.css';

interface PhotoCarouselProps {
  slides: PlaceIllustration[];
  /** Flechas anterior/siguiente; el contador pasa a la esquina inferior. */
  showArrows?: boolean;
  className?: string;
}

/** Carrusel con scroll-snap (swipe táctil nativo); el contador muestra "n de total". */
export default function PhotoCarousel({ slides, showArrows = false, className = '' }: PhotoCarouselProps) {
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollLeft, clientWidth } = event.currentTarget;
    if (clientWidth > 0) {
      setIndex(Math.round(scrollLeft / clientWidth));
    }
  };

  const scrollBySlide = (direction: 1 | -1) => {
    const track = trackRef.current;
    track?.scrollBy({ left: direction * track.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className={`${styles.carousel} ${className}`}>
      <div ref={trackRef} className={styles.track} onScroll={handleScroll}>
        {slides.map((variant, i) => (
          <PlaceIllustrationImage key={i} variant={variant} className={styles.slide} />
        ))}
      </div>
      {showArrows && index > 0 && (
        <button
          type="button"
          className={`${styles.arrow} ${styles.prev}`}
          onClick={() => scrollBySlide(-1)}
          aria-label="Foto anterior"
        >
          <IonIcon icon={chevronBack} aria-hidden="true" />
        </button>
      )}
      {showArrows && index < slides.length - 1 && (
        <button
          type="button"
          className={`${styles.arrow} ${styles.next}`}
          onClick={() => scrollBySlide(1)}
          aria-label="Foto siguiente"
        >
          <IonIcon icon={chevronForward} aria-hidden="true" />
        </button>
      )}
      <IonBadge className={`${styles.counter} ${showArrows ? styles.counterInset : ''}`}>
        {index + 1} de {slides.length}
      </IonBadge>
    </div>
  );
}
