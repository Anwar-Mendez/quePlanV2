import { IonIcon, IonLabel, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { compassOutline, mapOutline, sparklesOutline } from 'ionicons/icons';
import { Redirect, Route, useLocation } from 'react-router-dom';
import PlaceDetailPage from '../pages/place-detail/place-detail.page';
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
  const { pathname } = useLocation();
  return (
    <div className="ion-page" id="main">
      <IonTabs>
        <IonRouterOutlet>
          <Route exact path="/" render={() => <Redirect to="/explore" />} />
          <Route exact path="/places/:placeId" component={PlaceDetailPage} />
          <Route exact path="/explore" component={HomePage} />
          <Route exact path="/plan" component={WhatPlanPage} />
          <Route exact path="/map" component={MapPage} />
          <Route exact path="/test" component={TestPage} />
          <Route exact path="/profile" component={MyProfilePage} />
        </IonRouterOutlet>
        <IonTabBar slot="bottom" className={pathname.startsWith('/places/') ? styles.hidden : styles.tabBar}>
          {tabs.map(({ tab, href, label, icon }) => (
            <IonTabButton key={tab} tab={tab} href={href} className={styles.tabButton}>
              <IonIcon icon={icon} />
              <IonLabel>{label}</IonLabel>
            </IonTabButton>
          ))}
        </IonTabBar>
      </IonTabs>
    </div>
  );
}
