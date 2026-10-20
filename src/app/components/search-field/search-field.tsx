import { IonButton, IonIcon, IonSearchbar } from '@ionic/react';
import { locate } from 'ionicons/icons';
import styles from './search-field.module.css';

interface SearchFieldProps {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  showLocate?: boolean;
  className?: string;
}

export default function SearchField({ value, placeholder, onChange, showLocate = false, className }: SearchFieldProps) {
  return (
    <div className={`${styles.field} ${className ?? ''}`}>
      <IonSearchbar
        className={styles.searchbar}
        value={value}
        placeholder={placeholder}
        onIonInput={(event) => onChange(event.detail.value ?? '')}
      />
      {showLocate && (
        <IonButton fill="clear" className={styles.locate} aria-label="Usar mi ubicación">
          <IonIcon slot="icon-only" icon={locate} />
        </IonButton>
      )}
    </div>
  );
}
