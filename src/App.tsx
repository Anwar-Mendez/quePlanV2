import { IonApp } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import AppShell from './app/components/app-shell/app-shell';
import TabsPage from './app/tabs/tabs.page';

export default function App() {
  return (
    <IonApp>
      <IonReactRouter>
        <AppShell>
          <TabsPage />
        </AppShell>
      </IonReactRouter>
    </IonApp>
  );
}
