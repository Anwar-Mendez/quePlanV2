import styles from './locate-icon.module.css';

interface LocateIconProps {
  className?: string;
}

/** Icono de «mi ubicación»: pin con una persona dentro y un aro en la base. Decorativo. */
export default function LocateIcon({ className }: LocateIconProps) {
  return (
    <svg className={`${styles.icon} ${className ?? ''}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <ellipse className={styles.base} cx="24" cy="39.5" rx="16" ry="5.5" />
      <ellipse className={styles.baseRing} cx="24" cy="39.5" rx="10" ry="2.8" />
      <path
        className={styles.pin}
        d="M24 3.5C16 3.5 9.5 10 9.5 18c0 3.1.9 5.9 2.6 8.3L24 41.5l11.9-15.2c1.7-2.4 2.6-5.2 2.6-8.3C38.5 10 32 3.5 24 3.5Z"
      />
      <circle className={styles.hole} cx="24" cy="18" r="9.5" />
      <circle className={styles.head} cx="24" cy="14.4" r="2.7" />
      <path className={styles.body} d="M18.8 24.2c0-3.2 2.3-5.4 5.2-5.4s5.2 2.2 5.2 5.4Z" />
    </svg>
  );
}
