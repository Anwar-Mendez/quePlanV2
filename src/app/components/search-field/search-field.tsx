import { IonSearchbar } from '@ionic/react';
import styles from './search-field.module.css';

interface SearchFieldProps {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  className?: string;
}

export default function SearchField({ value, placeholder, onChange, className }: SearchFieldProps) {
  return (
    <div className={`${styles.field} ${className ?? ''}`}>
      <IonSearchbar
        className={styles.searchbar}
        value={value}
        placeholder={placeholder}
        onIonInput={(event) => onChange(event.detail.value ?? '')}
      />
    </div>
  );
}
