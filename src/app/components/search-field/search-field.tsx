import { IonSearchbar } from '@ionic/react';
import { useEffect, useRef } from 'react';
import styles from './search-field.module.css';

interface SearchFieldProps {
  value: string;
  placeholder: string;
  /** Nombre accesible; el placeholder desaparece al escribir y no sirve como etiqueta. */
  label?: string;
  onChange: (value: string) => void;
  className?: string;
}

export default function SearchField({ value, placeholder, label, onChange, className }: SearchFieldProps) {
  const searchbar = useRef<HTMLIonSearchbarElement | null>(null);
  const accessibleName = label ?? placeholder;

  // IonSearchbar no reenvía `aria-label` al input nativo: en Ionic 8.8.21 ese input
  // lleva fijo `aria-label="search text"` y solo hereda `lang` y `dir`. Se aplica el
  // nombre accesible al input real y se sincroniza cuando cambian las props.
  useEffect(() => {
    const element = searchbar.current;
    if (!element) return;
    let active = true;
    void element.getInputElement().then((input) => {
      if (active) input.setAttribute('aria-label', accessibleName);
    });
    return () => { active = false; };
  }, [accessibleName]);

  return (
    <div className={`${styles.field} ${className ?? ''}`}>
      <IonSearchbar
        ref={searchbar}
        className={styles.searchbar}
        value={value}
        placeholder={placeholder}
        aria-label={accessibleName}
        onIonInput={(event) => onChange(event.detail.value ?? '')}
      />
    </div>
  );
}
