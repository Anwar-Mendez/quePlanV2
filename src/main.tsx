import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setupIonicReact } from '@ionic/react';
import App from './App';
import { startOfflinePlans } from './app/services/offline-plan.service';
import { startConnectivity } from './app/services/connectivity.service';
import { applyTheme, getInitialTheme } from './app/services/theme.service';

import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/float-elements.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/text-transformation.css';
import '@ionic/react/css/flex-utils.css';

import './app/theme/variables.css';
import './app/theme/form-fields.css';

applyTheme(getInitialTheme());
setupIonicReact({ hardwareBackButton: true });
void startConnectivity();
void startOfflinePlans();

const root = document.getElementById('root');
if (!root) {
  throw new Error('No se encontró el elemento #root');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
