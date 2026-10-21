import { IonIcon, IonLabel, IonMenu, IonRouterOutlet, IonSplitPane, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { heartOutline, homeOutline, mapOutline, personOutline } from 'ionicons/icons';
import { Route } from 'react-router-dom';
import Sidebar from '../components/sidebar/sidebar';
import HomePage from '../pages/home/home.page';
import MapPage from '../pages/map/map.page';
import styles from './tabs.module.css';

const tabs = [
  { tab: 'home', href: '/home', label: 'Inicio', icon: homeOutline },
  { tab: 'map', href: '/map', label: 'Mapa', icon: mapOutline },
  { tab: 'saved', href: '/saved', label: 'Guardados', icon: heartOutline },
  { tab: 'profile', href: '/profile', label: 'Perfil', icon: personOutline },
];

/** Barra de tabs inferior (móvil). En viewport ancho la oculta y navega el sidebar de AppShell. */
export default function TabsPage() {
  return (
    <IonSplitPane contentId="main" when="md" className={styles.split}>
      <IonMenu contentId="main" className={styles.menu}>
        <Sidebar />
      </IonMenu>
      <div className="ion-page" id="main">
        <IonTabs>
          <IonRouterOutlet>
            <Route path="/home" element={<HomePage />} />
        <Route path="/map" element={<MapPage />} />
          </IonRouterOutlet>
          <IonTabBar slot="bottom" className={styles.tabBar}>
            {tabs.map(({ tab, href, label, icon }) => (
              <IonTabButton key={tab} tab={tab} href={href} className={styles.tabButton}>
                <IonIcon icon={icon} />
                <IonLabel>{label}</IonLabel>
              </IonTabButton>
            ))}
          </IonTabBar>
        </IonTabs>
      </div>
    </IonSplitPane>
  );
}
