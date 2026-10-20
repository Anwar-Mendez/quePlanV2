import { IonApp, IonRouterOutlet } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Navigate, Route } from 'react-router-dom';
import PlaceDetailPage from './app/pages/place-detail/place-detail.page';
import TabsPage from './app/tabs/tabs.page';

export default function App() {
  return (
    <IonApp>
      <IonReactRouter>
        <IonRouterOutlet>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="/places/:placeId" element={<PlaceDetailPage />} />
          <Route path="/*" element={<TabsPage />} />
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );
}
