import {
  IonApp,
  IonContent,
  IonHeader,
  IonPage,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';

/** Primera pantalla: estructura mínima de Ionic, sin funciones de negocio. */
export default function App() {
  return (
    <IonApp>
      <IonPage>
        <IonHeader>
          <IonToolbar>
            <IonTitle>QuePlan!</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <h1>¡Bienvenido a QuePlan!</h1>
          <IonText color="medium">
            <p>Muy pronto descubrirás lugares locales y joyas ocultas.</p>
          </IonText>
          <p>Primer objetivo: comprobar que Ionic y React funcionan.</p>
        </IonContent>
      </IonPage>
    </IonApp>
  );
}
