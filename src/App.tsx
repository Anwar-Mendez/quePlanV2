import { IonApp, IonRouterOutlet } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Navigate, Route } from 'react-router-dom';
import AppShell from './app/components/app-shell/app-shell';
import PlaceDetailPage from './app/pages/place-detail/place-detail.page';
import TabsPage from './app/tabs/tabs.page';

export default function App() {
  return (
    <IonApp>
      <IonReactRouter>
        <AppShell>
          <IonRouterOutlet id="main">
            <Route path="/" element={<Navigate to="/explore" replace />} />
            <Route path="/places/:placeId" element={<PlaceDetailPage />} />
            <Route path="/*" element={<TabsPage />} />
          </IonRouterOutlet>
        </AppShell>
      </IonReactRouter>
    </IonApp>
  );
}
