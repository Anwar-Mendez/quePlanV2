import { IonButton } from '@ionic/react';
import styles from './section-header.module.css';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function SectionHeader({ title, actionLabel = 'Ver todos →', onAction }: SectionHeaderProps) {
  return (
    <div className={styles.header}>
      <h2 className={styles.title}>{title}</h2>
      {onAction && (
        <IonButton fill="clear" size="small" className={styles.action} onClick={onAction}>
          {actionLabel}
        </IonButton>
      )}
    </div>
  );
}
