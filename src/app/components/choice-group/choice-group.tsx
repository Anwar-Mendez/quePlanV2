import { IonIcon } from '@ionic/react';
import { checkmarkCircle } from 'ionicons/icons';
import styles from './choice-group.module.css';

export interface ChoiceOption {
  value: string;
  label: string;
  icon?: string;
}

type Columns = 2 | 3 | 4 | 5;

interface ChoiceGroupProps {
  legend: string;
  options: readonly ChoiceOption[];
  /** Valor elegido; `undefined` = «Cualquiera». */
  value?: string;
  onChange: (value: string | undefined) => void;
  variant?: 'card' | 'pill';
  columns?: Columns;
  /** Columnas en viewport ancho (≥ 768 px). */
  wideColumns?: Columns;
  className?: string;
}

const columnClass: Record<Columns, string> = {
  2: styles.cols2,
  3: styles.cols3,
  4: styles.cols4,
  5: styles.cols5,
};

const wideColumnClass: Record<Columns, string> = {
  2: styles.wide2,
  3: styles.wide3,
  4: styles.wide4,
  5: styles.wide5,
};

/**
 * Selección única y opcional: tocar la opción elegida la quita.
 * Botones con `aria-pressed` para que lectores de pantalla y teclado indiquen el estado.
 */
export default function ChoiceGroup({
  legend,
  options,
  value,
  onChange,
  variant = 'card',
  columns = 2,
  wideColumns,
  className,
}: ChoiceGroupProps) {
  const selected = options.find((option) => option.value === value);

  return (
    <fieldset className={`${styles.group} ${className ?? ''}`}>
      <legend className={styles.legend}>
        <span className={styles.title}>{legend}</span>
        <span className={`${styles.status} ${selected ? styles.statusActive : ''}`} aria-live="polite">
          {selected ? selected.label : 'Cualquiera'}
        </span>
      </legend>
      <div
        className={`${styles.options} ${columnClass[columns]} ${wideColumns ? wideColumnClass[wideColumns] : ''}`}
      >
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isSelected}
              className={`${variant === 'card' ? styles.card : styles.pill} ${isSelected ? styles.selected : ''}`}
              onClick={() => onChange(isSelected ? undefined : option.value)}
            >
              {variant === 'card' && option.icon && (
                <IonIcon icon={option.icon} className={styles.icon} aria-hidden="true" />
              )}
              <span className={styles.label}>{option.label}</span>
              {variant === 'card' && isSelected && (
                <IonIcon icon={checkmarkCircle} className={styles.check} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
