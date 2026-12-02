import { IonApp } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import HardwareBackNavigation from './app/components/hardware-back-navigation/hardware-back-navigation';
import AppShell from './app/components/app-shell/app-shell';
import TabsPage from './app/tabs/tabs.page';

export default function App() {
  return (
    <IonApp>
      <IonReactRouter>
        <HardwareBackNavigation />
        <AppShell>
          <TabsPage />
        </AppShell>
      </IonReactRouter>
    </IonApp>
  );
}
