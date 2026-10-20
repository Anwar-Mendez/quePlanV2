import { useState } from 'react';
import type { UIEvent } from 'react';
import { IonBadge } from '@ionic/react';
import type { PlaceIllustration } from '../../types/place';
import PlaceIllustrationImage from '../place-illustration/place-illustration';
import styles from './photo-carousel.module.css';

interface PhotoCarouselProps {
  slides: PlaceIllustration[];
}

/** Carrusel con scroll-snap; el contador muestra "n de total". */
export default function PhotoCarousel({ slides }: PhotoCarouselProps) {
  const [index, setIndex] = useState(0);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollLeft, clientWidth } = event.currentTarget;
    if (clientWidth > 0) {
      setIndex(Math.round(scrollLeft / clientWidth));
    }
  };

  return (
    <div className={styles.carousel}>
      <div className={styles.track} onScroll={handleScroll}>
        {slides.map((variant, i) => (
          <PlaceIllustrationImage key={i} variant={variant} className={styles.slide} />
        ))}
      </div>
      <IonBadge className={styles.counter}>
        {index + 1} de {slides.length}
      </IonBadge>
    </div>
  );
}
