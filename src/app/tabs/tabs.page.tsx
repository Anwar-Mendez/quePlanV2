import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs, IonSplitPane } from '@ionic/react';
import { compassOutline, mapOutline, sparklesOutline } from 'ionicons/icons';
import { Route } from 'react-router-dom';
import HomePage from '../pages/home/home.page';
import MapPage from '../pages/map/map.page';
import MyProfilePage from '../pages/my-profile/my-profile.page';
import TestPage from '../pages/test/test.page';
import WhatPlanPage from '../pages/what-plan/what-plan.page';
import styles from './tabs.module.css';

const tabs = [
  { tab: 'explore', href: '/explore', label: 'Explorar', icon: compassOutline },
  { tab: 'plan', href: '/plan', label: '¿Qué plan?', icon: sparklesOutline },
  { tab: 'map', href: '/map', label: 'Mapa', icon: mapOutline },
];

/** Barra de tabs inferior (móvil). En viewport ancho la oculta y navega el sidebar de AppShell. */
export default function TabsPage() {
  return (
    <IonSplitPane contentId="main" when="md" className={styles.split}>
      <div className="ion-page" id="main">
        <IonTabs>
          <IonRouterOutlet>
            <Route path="/explore" element={<HomePage />} />
            <Route path="/plan" element={<WhatPlanPage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/test" element={<TestPage />} />
            <Route path="/profile" element={<MyProfilePage />} />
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
