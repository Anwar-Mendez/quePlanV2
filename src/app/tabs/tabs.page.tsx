import { Component, lazy, Suspense, type ReactNode } from 'react';
import { IonContent, IonIcon, IonLabel, IonPage, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from '@ionic/react';
import { compassOutline, mapOutline, sparklesOutline } from 'ionicons/icons';
import { Redirect, Route, useLocation } from 'react-router-dom';
import PlaceDetailPage from '../pages/place-detail/place-detail.page';
import HomePage from '../pages/home/home.page';
import MyProfilePage from '../pages/my-profile/my-profile.page';
import WhatPlanPage from '../pages/what-plan/what-plan.page';
import FeedbackState from '../components/feedback-state/feedback-state';
import styles from './tabs.module.css';

const MapPage = lazy(() => import('../pages/map/map.page'));
const TestPage = lazy(() => import('../pages/test/test.page'));

const tabs = [
  { tab: 'explore', href: '/explore', label: 'Explorar', icon: compassOutline },
  { tab: 'plan', href: '/plan', label: '¿Qué plan?', icon: sparklesOutline },
  { tab: 'map', href: '/map', label: 'Mapa', icon: mapOutline },
];

interface DeferredPageBoundaryState {
  failed: boolean;
}

class DeferredPageBoundary extends Component<{ children: ReactNode }, DeferredPageBoundaryState> {
  state: DeferredPageBoundaryState = { failed: false };

  static getDerivedStateFromError(): DeferredPageBoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <IonPage>
          <IonContent fullscreen>
            <FeedbackState
              kind="error"
              message="No se pudo abrir esta pantalla."
              action={{ label: 'Recargar la aplicación', onClick: () => window.location.reload() }}
            />
          </IonContent>
        </IonPage>
      );
    }

    return (
      <IonPage>
        <Suspense fallback={<IonContent fullscreen><FeedbackState kind="loading" message="Cargando pantalla…" /></IonContent>}>
          {this.props.children}
        </Suspense>
      </IonPage>
    );
  }
}

function DeferredPage({ children }: { children: ReactNode }) {
  return <DeferredPageBoundary>{children}</DeferredPageBoundary>;
}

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
          <Route exact path="/map" render={() => <DeferredPage><MapPage /></DeferredPage>} />
          <Route exact path="/test" render={() => <DeferredPage><TestPage /></DeferredPage>} />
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
