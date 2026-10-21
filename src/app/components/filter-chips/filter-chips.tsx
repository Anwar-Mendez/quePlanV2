import { IonChip, IonIcon } from '@ionic/react';
import { star } from 'ionicons/icons';
import styles from './filter-chips.module.css';

interface FilterChipsProps {
  options: string[];
  selected: string;
  onChange?: (option: string) => void;
  className?: string;
}

const STARRED_OPTION = 'Mejor valorados';

export default function FilterChips({ options, selected, onChange, className }: FilterChipsProps) {
  return (
    <div className={`${styles.row} ${className ?? ''}`}>
      {options.map((option) => {
        const isSelected = option === selected;
        return (
          <IonChip
            key={option}
            className={`${styles.chip} ${isSelected ? styles.selected : ''}`}
            onClick={() => onChange?.(option)}
          >
            {option === STARRED_OPTION && <IonIcon icon={star} aria-hidden="true" />}
            {option}
          </IonChip>
        );
      })}
    </div>
  );
}
