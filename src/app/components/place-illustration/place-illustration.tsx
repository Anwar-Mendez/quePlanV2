import type { PlaceIllustration } from '../../types/place';
import styles from './place-illustration.module.css';

interface PlaceIllustrationProps {
  variant: PlaceIllustration;
  className?: string;
}

/** Placeholder de imagen de lugar (solo usa colores de ilustración). */
export default function PlaceIllustrationImage({ variant, className }: PlaceIllustrationProps) {
  return (
    <svg
      className={`${styles[variant]} ${className ?? ''}`}
      viewBox="0 0 200 120"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect className={styles.bg} width="200" height="120" />
      <circle className={styles.light} cx="150" cy="86" r="12" />
      <rect className={styles.far} x="14" y="42" width="52" height="50" rx="14" />
      <rect className={styles.near} x="82" y="24" width="56" height="68" rx="10" />
      <rect className={styles.window} x="94" y="34" width="24" height="40" rx="12" />
      <rect className={styles.far} x="0" y="92" width="200" height="28" />
      <rect className={styles.near} x="30" y="90" width="110" height="4" />
    </svg>
  );
}
