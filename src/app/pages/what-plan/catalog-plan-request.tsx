import { useState, useSyncExternalStore } from 'react';
import { IonButton } from '@ionic/react';
import RecommendationResults from '../../components/recommendation-results/recommendation-results';
import type { CatalogFilters } from '../../services/catalog.service';
import {
  dismissOfflinePlan, getOfflinePlans, submitOfflinePlan, subscribeOfflinePlans,
} from '../../services/offline-plan.service';
import { toCatalogFilters, type PlanPreferences } from '../../services/plan-preferences.service';
import styles from './what-plan.module.css';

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
  const source = toCatalogFilters(preferences);
  // El texto libre no se persiste offline (contrato): la cola guarda solo filtros estructurados.
  const filters: CatalogFilters = {
    category: source.category,
    intention: source.intention,
    company: source.company,
    audience: source.audience,
    minBudget: source.minBudget,
    maxBudget: source.maxBudget,
  };
  // Las filas con descarte registrado en sitio solo conservan la protección contra
  // respuestas tardías: para la UI la solicitud ya está descartada.
  const request = requests.find((item) => item.dismissedAt === undefined && sameContext(filters, item.filters));
  const result = results.find((item) => sameContext(filters, item.filters) &&
    (!selectedId || item.requestId === selectedId))?.result;

  async function handleAction() {
    setBusy(true);
    setError('');
    try {
      if (request?.status === 'failed') {
        await dismissOfflinePlan(request.requestId);
        // La solicitud descartada no es un resultado: deja visible el último resultado válido.
        setSelectedId(null);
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
      {preferences.query && (
        <p className={styles.requestStatus}>
          El texto «{preferences.query}» se aplica solo en línea; la solicitud offline conserva los filtros.
        </p>
      )}
      {notice && <p className={styles.requestStatus} role="status">{notice}</p>}
      {error && <p className={styles.requestStatus} role="alert">{error}</p>}
      <IonButton expand="block" className={styles.submit} onClick={handleAction}
        disabled={busy || request?.status === 'pending' || request?.status === 'sending'}>
        {request?.status === 'failed' ? 'Descartar solicitud' : 'Solicitar plan'}
      </IonButton>
      {result && !request && !busy && <RecommendationResults result={result} flush />}
    </section>
  );
}
