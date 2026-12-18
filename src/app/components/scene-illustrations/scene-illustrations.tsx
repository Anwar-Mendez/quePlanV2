import styles from './scene-illustrations.module.css';

interface IllustrationProps {
  className?: string;
}

/** Cofre del tesoro con rayos de luz (sección "¡Sorpréndeme!"). */
export function TreasureArt({ className }: IllustrationProps) {
  return (
    <svg className={className} viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect className={styles.sky} width="360" height="200" />
      <g className={styles.ray}>
        <path d="M180 92V22" />
        <path d="M150 96l-22-58" />
        <path d="M210 96l22-58" />
        <path d="M124 108L80 62" />
        <path d="M236 108l44-46" />
        <path d="M108 128l-56-22" />
        <path d="M252 128l56-22" />
      </g>
      <circle className={styles.halo} cx="180" cy="126" r="58" />
      <circle className={styles.sunGlow} cx="180" cy="126" r="44" />
      <path className={styles.chestLid} d="M120 120q0-38 60-38t60 38Z" />
      <rect className={styles.chestBand} x="120" y="116" width="120" height="10" rx="3" />
      <rect className={styles.chestBody} x="124" y="126" width="112" height="52" rx="6" />
      <g className={styles.chestBand}>
        <rect x="140" y="84" width="10" height="94" rx="3" />
        <rect x="210" y="84" width="10" height="94" rx="3" />
      </g>
      <rect className={styles.chestLock} x="170" y="118" width="20" height="24" rx="5" />
      <path className={styles.hillFar} d="M0 180q40-26 90-12t60 12V200H0Z" />
      <path className={styles.hillFar} d="M220 182q50-30 90-16t50 6V200H220Z" />
      <path className={styles.palmLeaf} d="M0 190q60-18 120-2t120 0 120-4V200H0Z" />
    </svg>
  );
}
