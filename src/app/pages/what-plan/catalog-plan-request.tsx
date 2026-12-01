import { useState, useSyncExternalStore } from 'react';
import { IonButton } from '@ionic/react';
import RecommendationResults from '../../components/recommendation-results/recommendation-results';
import type { CatalogFilters } from '../../services/catalog.service';
import {
  dismissOfflinePlan, getOfflinePlans, submitOfflinePlan, subscribeOfflinePlans,
} from '../../services/offline-plan.service';
import type { PlanPreferences } from '../../services/plan-preferences.service';
import styles from './what-plan.module.css';

const intentionSlugs: Record<string, string> = {
  'Comer y conversar': 'comer-conversar',
  'Relajarte': 'relajarse',
  'Explorar': 'explorar',
};

function filtersForPlan(preferences: PlanPreferences): CatalogFilters {
  return {
    audience: preferences.profile === 'Visitante' ? 'turista' : 'residente',
    company: preferences.companion.toLowerCase(),
    intention: intentionSlugs[preferences.intention],
    ...(preferences.budget === '$400+' ? { minBudget: 400 } : { minBudget: 150, maxBudget: 400 }),
  };
}

function sameContext(filters: CatalogFilters, other: CatalogFilters) {
  return filters.audience === other.audience && filters.company === other.company &&
    filters.intention === other.intention && filters.category === other.category &&
    filters.minBudget === other.minBudget && filters.maxBudget === other.maxBudget;
}

export default function CatalogPlanRequest({ preferences }: { preferences: PlanPreferences }) {
  const { requests, results, notice, connected } = useSyncExternalStore(subscribeOfflinePlans, getOfflinePlans);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filters = filtersForPlan(preferences);
  const request = requests.find((item) => sameContext(filters, item.filters));
  const result = results.find((item) => sameContext(filters, item.filters) &&
    (!selectedId || item.requestId === selectedId))?.result;

  async function handleAction() {
    setBusy(true);
    setError('');
    try {
      if (request?.status === 'failed') {
        await dismissOfflinePlan(request.requestId);
        setSelectedId(request.requestId);
      } else {
        setSelectedId(await submitOfflinePlan(filters));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio en este dispositivo.');
    } finally {
      setBusy(false);
    }
  }

  let status = connected
    ? 'Consulta hasta tres lugares del catálogo para este plan.'
    : 'Sin conexión. Puedes guardar la solicitud para enviarla cuando vuelvas a tener red.';
  if (request?.status === 'pending') {
    status = connected
      ? 'Solicitud guardada. Pendiente de envío.'
      : 'Solicitud guardada. Se enviará cuando vuelva la conexión.';
  } else if (request?.status === 'sending') {
    status = 'Consultando el catálogo…';
  } else if (request?.status === 'failed') {
    status = request.error || 'No se pudo completar la solicitud. Puedes descartarla y solicitar otro plan.';
  } else if (result) {
    status = connected ? 'Resultado de tu última solicitud.' : 'Sin conexión. Estás viendo el último resultado guardado.';
  }

  return (
    <section className={styles.request} aria-label="Solicitud al catálogo">
      <p className={styles.requestStatus} role="status">{status}</p>
      {notice && <p className={styles.requestStatus} role="status">{notice}</p>}
      {error && <p className={styles.requestStatus} role="alert">{error}</p>}
      <IonButton expand="block" className={styles.submit} onClick={handleAction}
        disabled={busy || request?.status === 'pending' || request?.status === 'sending'}>
        {request?.status === 'failed' ? 'Descartar solicitud' : 'Solicitar plan'}
      </IonButton>
      {result && !request && !busy && <RecommendationResults result={result} />}
    </section>
  );
}
