import type { ReactNode } from 'react';
import { IonMenu, IonSplitPane } from '@ionic/react';
import Sidebar from '../sidebar/sidebar';
import styles from './app-shell.module.css';

interface AppShellProps {
  /** Contenido principal; debe tener id="main" (IonRouterOutlet). */
  children: ReactNode;
}

/** Viewport ancho (md): sidebar fija a la izquierda. Móvil: solo el contenido. */
export default function AppShell({ children }: AppShellProps) {
  return (
    <IonSplitPane contentId="main" when="md" className={styles.split}>
      <IonMenu contentId="main" className={styles.menu}>
        <Sidebar />
      </IonMenu>
      {children}
    </IonSplitPane>
  );
}
