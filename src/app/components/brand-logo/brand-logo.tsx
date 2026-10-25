import { useId } from 'react';
import styles from './brand-logo.module.css';

interface BrandLogoProps {
  className?: string;
}

const PIN_PATH = 'M12 1.5C7.3 1.5 3.5 5.3 3.5 10c0 6 8.5 12.5 8.5 12.5S20.5 16 20.5 10c0-4.7-3.8-8.5-8.5-8.5Z';

/** Marca de QuePlan!: pin de ubicación con los acentos de marca. */
export default function BrandLogo({ className }: BrandLogoProps) {
  const clipId = `logo-pin-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;

  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <path d={PIN_PATH} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect className={styles.orange} x="0" y="0" width="12" height="10" />
        <rect className={styles.turquoise} x="12" y="0" width="12" height="10" />
        <rect className={styles.coral} x="0" y="10" width="12" height="14" />
        <rect className={styles.green} x="12" y="10" width="12" height="14" />
      </g>
      <circle className={styles.pinHole} cx="12" cy="10" r="3.2" />
    </svg>
  );
}
