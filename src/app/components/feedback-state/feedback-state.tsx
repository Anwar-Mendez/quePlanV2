import { IonButton, IonSpinner } from '@ionic/react';
import styles from './feedback-state.module.css';

type Action = { label: string; onClick: () => void };
type FeedbackProps = { message: string } & (
  | { kind: 'loading'; action?: never }
  | { kind: 'empty'; action?: Action }
  | { kind: 'error' | 'offline' | 'no-gps'; action: Action }
);

export default function FeedbackState({ kind, message, action }: FeedbackProps) {
  const urgent = kind === 'error' || kind === 'no-gps' || kind === 'offline';
  return (
    <div className={styles.state} data-feedback={kind}>
      {kind === 'loading' && <IonSpinner name="crescent" aria-hidden="true" />}
      <p role={urgent ? 'alert' : 'status'}>{message}</p>
      {action && <IonButton fill="outline" onClick={action.onClick}>{action.label}</IonButton>}
    </div>
  );
}
