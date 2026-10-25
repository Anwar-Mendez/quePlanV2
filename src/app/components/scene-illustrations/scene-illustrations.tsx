import type { ComponentType } from 'react';
import type { PlaceIllustration } from '../../types/place';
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

/** Ilustración del hero: skyline de Cancún al atardecer frente al mar. */
export function HeroArt({ className }: IllustrationProps) {
  return (
    <svg className={className} viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect className={styles.sky} width="360" height="220" />
      <circle className={styles.sun} cx="258" cy="140" r="36" />
      <g className={styles.skyline}>
        <rect x="40" y="104" width="14" height="36" />
        <rect x="58" y="92" width="12" height="48" />
        <rect x="74" y="110" width="16" height="30" />
        <rect x="94" y="84" width="12" height="56" />
        <rect x="110" y="100" width="18" height="40" />
        <rect x="132" y="94" width="10" height="46" />
        <rect x="146" y="112" width="16" height="28" />
        <rect x="166" y="102" width="12" height="38" />
        <rect x="182" y="116" width="18" height="24" />
      </g>
      <rect className={styles.sea} y="140" width="360" height="80" />
      <g className={styles.sunGlow}>
        <rect x="238" y="146" width="40" height="3" rx="1.5" />
        <rect x="246" y="154" width="24" height="3" rx="1.5" />
        <rect x="252" y="162" width="12" height="3" rx="1.5" />
      </g>
      <path className={styles.seaDeep} d="M0 172q60-10 120 0t120 0 120 0V220H0Z" />
      <path className={styles.seaDark} d="M0 198q70-10 140 0t140 0 80 0V220H0Z" />
      <path className={styles.sand} d="M200 220q70-38 160-44V220Z" />
      <path className={styles.sail} d="M236 214l14-34 12 34Z" />
      <path className={styles.palmTrunk} d="M318 222q4-70-18-150" />
      <g className={styles.palmLeaf}>
        <path d="M300 70q-30-20-64-8 32-2 64 12Z" />
        <path d="M300 70q-20-40-50-48 32 18 48 52Z" />
        <path d="M300 70q18-40 46-46-26 20-42 50Z" />
        <path d="M300 70q36-14 60 2-28-6-58 4Z" />
        <path d="M300 70q-30 10-48 38 24-22 48-32Z" />
        <path d="M300 70q30 14 44 42-20-24-42-36Z" />
      </g>
      <rect className={styles.overlay} width="360" height="220" />
    </svg>
  );
}

/** Parque con palmeras y colinas al atardecer. */
export function ParkArt({ className }: IllustrationProps) {
  return (
    <svg className={className} viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect className={styles.sky} width="360" height="220" />
      <circle className={styles.sun} cx="190" cy="120" r="62" />
      <path className={styles.hillFar} d="M0 160q90-40 180-10t180-10V220H0Z" />
      <path className={styles.hillNear} d="M0 192q100-32 200-7t160-10V220H0Z" />
      <g className={styles.bush}>
        <circle cx="120" cy="190" r="14" />
        <circle cx="250" cy="186" r="12" />
      </g>
      <path className={styles.palmTrunk} d="M74 222q-4-60 12-120" />
      <g className={styles.palmLeaf}>
        <path d="M86 102q-30-20-62-8 30-2 62 12Z" />
        <path d="M86 102q-16-36-44-44 28 18 42 48Z" />
        <path d="M86 102q20-34 48-38-26 16-44 42Z" />
        <path d="M86 102q34-10 58 8-28-4-56 0Z" />
        <path d="M86 102q-28 12-42 40 20-24 42-34Z" />
      </g>
      <path className={styles.palmTrunk} d="M300 222q4-56-10-110" />
      <g className={styles.palmLeaf}>
        <path d="M290 112q-30-18-60-6 30-2 60 12Z" />
        <path d="M290 112q-14-34-40-42 26 18 38 46Z" />
        <path d="M290 112q20-32 46-34-24 14-42 38Z" />
        <path d="M290 112q34-8 56 10-28-4-54-4Z" />
      </g>
    </svg>
  );
}

/** Imagen de tarjeta de lugar: terraza con pérgola al atardecer. */
export function PlaceArt({ className }: IllustrationProps) {
  return (
    <svg
      className={`${styles.placeArt} ${className ?? ''}`}
      viewBox="0 0 360 190"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <circle className={styles.sun} cx="268" cy="118" r="46" />
      <rect className={styles.seaDeep} y="124" width="360" height="18" />
      <rect className={styles.seaDark} y="140" width="360" height="50" />
      <path className={styles.beam} d="M24 52h198l-12-12H36Z" />
      <rect className={styles.beam} x="28" y="52" width="190" height="10" rx="3" />
      <rect className={styles.wood} x="40" y="62" width="8" height="90" />
      <rect className={styles.wood} x="196" y="62" width="8" height="90" />
      <path className={styles.lightString} d="M48 66q38 20 76 0t76 0" />
      <g className={styles.bulb}>
        <circle cx="66" cy="74" r="3" />
        <circle cx="86" cy="76" r="3" />
        <circle cx="106" cy="74" r="3" />
        <circle cx="142" cy="74" r="3" />
        <circle cx="162" cy="76" r="3" />
        <circle cx="182" cy="74" r="3" />
      </g>
      <g className={styles.table}>
        <rect x="70" y="118" width="44" height="6" rx="2" />
        <rect x="89" y="124" width="6" height="26" />
        <rect x="140" y="118" width="44" height="6" rx="2" />
        <rect x="159" y="124" width="6" height="26" />
      </g>
      <path className={styles.palmTrunk} d="M340 192q4-70-14-152" />
      <g className={styles.palmLeaf}>
        <path d="M326 40q-30-20-62-8 30-2 62 12Z" />
        <path d="M326 40q-18-36-46-42 30 16 44 46Z" />
        <path d="M326 40q20-32 40-34-22 16-36 38Z" />
        <path d="M326 40q-28 10-44 36 22-20 44-30Z" />
        <path d="M326 40q28 12 40 38-18-22-38-32Z" />
      </g>
    </svg>
  );
}

/** Ilustración que corresponde a cada variante de lugar. */
export const sceneByIllustration: Record<PlaceIllustration, ComponentType<IllustrationProps>> = {
  warm: PlaceArt,
  cool: HeroArt,
  green: ParkArt,
};
