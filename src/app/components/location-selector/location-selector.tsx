import { IonIcon } from '@ionic/react';
import { locate } from 'ionicons/icons';
import styles from './location-selector.module.css';

interface LocationSelectorProps {
  label?: string;
  onClick?: () => void;
}

export default function LocationSelector({ label = 'Ubicación activa', onClick }: LocationSelectorProps) {
  return (
    <button type="button" className={styles.pill} onClick={onClick}>
      <IonIcon icon={locate} aria-hidden="true" />
      {label}
    </button>
  );
}
