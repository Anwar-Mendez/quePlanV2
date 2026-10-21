import { IonIcon } from '@ionic/react';
import { cameraOutline } from 'ionicons/icons';
import styles from './photo-uploader.module.css';

interface PhotoUploaderProps {
  title?: string;
  hint?: string;
  onClick?: () => void;
}

/** Solo UI: la captura real se conectará con camera.service.ts. */
export default function PhotoUploader({
  title = 'Añadir foto del lugar',
  hint = 'Cámara o galería · Capacitor',
  onClick,
}: PhotoUploaderProps) {
  return (
    <button type="button" className={styles.uploader} onClick={onClick}>
      <span className={styles.icon}>
        <IonIcon icon={cameraOutline} aria-hidden="true" />
      </span>
      <span className={styles.texts}>
        <span className={styles.title}>{title}</span>
        <span className={styles.hint}>{hint}</span>
      </span>
    </button>
  );
}
