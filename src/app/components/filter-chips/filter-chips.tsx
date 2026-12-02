import type { KeyboardEvent } from 'react';
import { IonChip, IonIcon } from '@ionic/react';
import { star } from 'ionicons/icons';
import styles from './filter-chips.module.css';

interface FilterChipsProps {
  options: string[];
  selected: string;
  onChange?: (option: string) => void;
  className?: string;
  /** Nombre accesible del grupo de chips. */
  label?: string;
}

const STARRED_OPTION = 'Mejor valorados';

/** Chips de selección única con `aria-pressed` y activación por teclado (Enter/Espacio). */
export default function FilterChips({ options, selected, onChange, className, label }: FilterChipsProps) {
  const onKeyDown = (option: string) => (event: KeyboardEvent<HTMLIonChipElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onChange?.(option);
  };

  return (
    <div className={`${styles.row} ${className ?? ''}`} role="group" aria-label={label}>
      {options.map((option) => {
        const isSelected = option === selected;
        return (
          <IonChip
            key={option}
            className={`${styles.chip} ${isSelected ? styles.selected : ''}`}
            role="button"
            tabIndex={0}
            // En un web component React no serializa booleanos de ARIA: se pasa como texto.
            aria-pressed={isSelected ? 'true' : 'false'}
            onClick={() => onChange?.(option)}
            onKeyDown={onKeyDown(option)}
          >
            {option === STARRED_OPTION && <IonIcon icon={star} aria-hidden="true" />}
            {option}
          </IonChip>
        );
      })}
    </div>
  );
}
