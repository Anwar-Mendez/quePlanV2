import type { CatalogFilters } from './catalog.service';
import { HybridSearchError, type HybridResult } from './hybrid-search.service';
import { OfflinePlanLockLostError } from './offline-plan-lock';
import { ATTEMPT_LEASE_MS, MAX_ATTEMPTS, MAX_DISMISSED, MAX_REQUESTS, PLAN_TTL, normalizePlan, restorePlans, type PendingPlan, type PlanResult, type StoredPlans } from './offline-plan-state';
import { createUuid } from './uuid';

interface QueueDependencies {
  load(): Promise<string | null>;
  save(serialized: string): Promise<void>;
  send(filters: CatalogFilters, signal: AbortSignal): Promise<HybridResult>;
  runExclusive?<T>(action: (fence: () => Promise<void>) => Promise<T>): Promise<T>;
}

interface SuccessfulDelivery {
  kind: 'success';
  requestId: string;
  sequence: number;
  attemptId: string;
  filters: CatalogFilters;
  result: HybridResult;
  createdAt: number;
}

interface FailedDelivery {
  kind: 'failure';
  requestId: string;
  attemptId: string;
  request: PendingPlan;
}

type Delivery = SuccessfulDelivery | FailedDelivery;
type ActiveAttempt = PendingPlan & { attemptId: string; leaseExpiresAt: number };

const backoff = [5000, 15000, 60000, 120000];
const storageFailure = 'No se pudo acceder al almacenamiento de planes. Revisa el espacio disponible.';
const lockContentionNotice = 'Otra pestaña está actualizando tus planes. Se reintentará.';
const sameFilters = (left: CatalogFilters, right: CatalogFilters) => JSON.stringify(left) === JSON.stringify(right);
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record).filter(key => record[key] !== undefined).sort();
    return `{${entries.map(key => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
};
const rawMatchesState = (raw: string, state: StoredPlans) => {
  try { return stableJson(JSON.parse(raw)) === stableJson(state); }
  catch { return false; }
};

export class OfflinePlanQueue {
  private state: StoredPlans = { version: 1, nextSequence: 0, requests: [], results: [] };
  private connected = false;
  private notice: string | null = null;
  private snapshot = this.view();
  private listeners = new Set<() => void>();
  private operations: Promise<void> = Promise.resolve();
  private running = false;
  private delivered?: Delivery;
  private fence?: () => Promise<void>;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly io: QueueDependencies) {}

  private view() {
    return { requests: this.state.requests as readonly PendingPlan[], results: this.state.results, latest: this.state.results[0] ?? null,
      connected: this.connected, notice: this.notice };
  }

  readonly getSnapshot = () => this.snapshot;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private publish() {
    this.snapshot = this.view();
    this.listeners.forEach(listener => listener());
  }

  report(message: string) {
    this.notice = message;
    this.publish();
  }

  private async assertWritable() {
    if (this.fence) await this.fence();
  }

  private async commit(next: StoredPlans) {
    await this.assertWritable();
    await this.io.save(JSON.stringify(next));
    this.state = next;
    this.publish();
  }

  private async refresh() {
    const raw = await this.io.load();
    const { state, discarded } = restorePlans(raw);
    if (discarded) this.notice = 'Se descartaron datos de planes vencidos o ilegibles.';
    const serialized = JSON.stringify(state);
    if (raw !== null && !rawMatchesState(raw, state)) {
      await this.assertWritable();
      await this.io.save(serialized);
    }
    const changed = stableJson(this.state) !== stableJson(state);
    this.state = state;
    if (changed || discarded) this.publish();
  }

  // La recarga y cada transición de disco se serializan entre pestañas; la red queda fuera del bloqueo.
  private serialize<T>(action: () => Promise<T>): Promise<T> {
    const execute = async (fence?: () => Promise<void>) => {
      this.fence = fence;
      try {
        await this.refresh();
        const now = Date.now();
        const requests = this.state.requests.filter(r => (r.dismissedAt ?? r.createdAt) + PLAN_TTL > now);
        const results = this.state.results.filter(r => r.createdAt + PLAN_TTL > now);
        if (requests.length !== this.state.requests.length || results.length !== this.state.results.length) {
          this.notice = 'Los datos de planes de hace más de 24 horas caducaron.';
          await this.commit({ ...this.state, requests, results });
        }
        return await action();
      } finally {
        this.fence = undefined;
      }
    };
    const run = async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          return this.io.runExclusive
            ? await this.io.runExclusive(fence => execute(fence))
            : await execute();
        } catch (error) {
          if (!(error instanceof OfflinePlanLockLostError) || attempt >= 2) throw error;
        }
      }
    };
    const task = this.operations.then(run);
    this.operations = task.then(() => {}, () => {});
    return task;
  }

  setConnected(value: boolean) {
    this.connected = value;
    this.publish();
    this.wake();
  }

  async submit(input: CatalogFilters) {
    const filters = normalizePlan(input);
    if (!filters) throw new Error('Revisa el contexto y el presupuesto del plan.');
    const id = await this.serialize(async () => {
      const existing = this.state.requests.find(r => r.status !== 'failed' && JSON.stringify(filters) === JSON.stringify(r.filters));
      if (existing) return existing.requestId;
      const now = Date.now();
      let requests = this.state.requests;
      let dismissed = (this.state.dismissed ?? [])
        .filter(entry => entry.dismissedAt + PLAN_TTL > now);
      // Las filas con descarte en sitio están inertes: no se envían ni ocupan cupo.
      const active = requests.filter(r => r.dismissedAt === undefined);
      if (active.length >= MAX_REQUESTS) {
        // Una solicitud fallida ya no se enviará: libera su cupo antes de rechazar
        // una nueva, en vez de dejar la cola bloqueada hasta que caduque. Solo se
        // expulsa una fallida sin intento en vuelo: si conserva leaseExpiresAt, otra
        // pestaña puede tener ya su resultado y expulsarla perdería esa respuesta.
        const oldestFailed = active
          .filter(r => r.status === 'failed' && r.leaseExpiresAt === undefined)
          .sort((left, right) => left.createdAt - right.createdAt)[0];
        if (!oldestFailed) throw new Error('La cola está llena. Revisa las solicitudes pendientes.');
        if (dismissed.length >= MAX_DISMISSED) {
          // Sin cupo para otro tombstone no se borra ningún descarte vigente: la
          // fallida queda inerte con la marca en su propia fila y saveDelivery sigue
          // rechazando su respuesta tardía. La solicitud nueva no se bloquea por
          // descartes antiguos y ninguna protección se pierde.
          requests = requests.map(r => r.requestId === oldestFailed.requestId ? { ...r, dismissedAt: now } : r);
        } else {
          requests = requests.filter(r => r.requestId !== oldestFailed.requestId);
          // Tombstone: una respuesta vieja de esa solicitud no debe guardarse después.
          dismissed = dismissed.filter(entry => entry.requestId !== oldestFailed.requestId);
          dismissed.push({ requestId: oldestFailed.requestId, dismissedAt: now });
        }
      }
      const sequence = this.state.nextSequence + 1;
      const request: PendingPlan = { requestId: createUuid(), sequence, createdAt: now, nextAttemptAt: now,
        attempts: 0, filters, status: 'pending' };
      const next: StoredPlans = { ...this.state, nextSequence: sequence, requests: [...requests, request] };
      if (dismissed.length) next.dismissed = dismissed;
      else delete next.dismissed;
      await this.commit(next);
      return request.requestId;
    });
    this.wake();
    return id;
  }

  async dismiss(id: string) {
    await this.serialize(async () => {
      const failed = this.state.requests.some(r => r.requestId === id && r.status === 'failed');
      const now = Date.now();
      const requests = this.state.requests.filter(r => r.requestId !== id || r.status !== 'failed');
      // Solo se reemplaza el tombstone cuando esta pestaña descarta la fallida: si
      // otra pestaña ya la expulsó, su descarte debe sobrevivir a este dismiss.
      const dismissed = (this.state.dismissed ?? []).filter(entry =>
        entry.dismissedAt + PLAN_TTL > now && (!failed || entry.requestId !== id));
      if (failed && dismissed.length >= MAX_DISMISSED) {
        // Sin cupo para otro tombstone el descarte se registra en la propia fila:
        // la acción del usuario nunca se bloquea y saveDelivery sigue rechazando una
        // respuesta tardía mediante dismissedAt. La fila queda inerte (no se envía ni
        // ocupa cupo de la cola) hasta 24 horas después del descarte.
        await this.commit({
          ...this.state,
          requests: this.state.requests.map(r => r.requestId === id ? { ...r, dismissedAt: now } : r),
        });
        return;
      }
      if (failed) dismissed.push({ requestId: id, dismissedAt: now });
      const next: StoredPlans = { ...this.state, requests };
      if (dismissed.length) next.dismissed = dismissed;
      else delete next.dismissed;
      await this.commit(next);
    });
    this.wake();
  }

  private replace(request: PendingPlan) {
    return this.commit({ ...this.state, requests: this.state.requests.map(r => r.requestId === request.requestId ? request : r) });
  }

  private async take() {
    // La respuesta ya recibida se guarda antes de que la cola pueda volver a enviar.
    await this.saveDelivery();
    const pending = this.connected && this.state.requests.find(r => r.status === 'pending' && r.nextAttemptAt <= Date.now());
    if (!pending) return null;
    const sending: ActiveAttempt = { ...pending, status: 'sending', attempts: pending.attempts + 1, error: undefined,
      attemptId: createUuid(), leaseExpiresAt: Date.now() + ATTEMPT_LEASE_MS };
    await this.replace(sending);
    return sending;
  }

  private async deliver(request: ActiveAttempt) {
    const controller = new AbortController();
    // En WebViews que no conservan `reason`, el transporte no puede distinguir
    // este deadline de una cancelación: la cola sí sabe que lo provocó ella.
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException('Tiempo agotado', 'TimeoutError'));
    }, 60000);
    try {
      const result = await this.io.send(request.filters, controller.signal);
      this.delivered = { kind: 'success', requestId: request.requestId, sequence: request.sequence,
        attemptId: request.attemptId, filters: request.filters, result, createdAt: Date.now() };
    } catch (error) {
      const failure = error instanceof HybridSearchError ? error : null;
      // Un 429 aplaza la solicitud: no es un fallo de transporte ni consume
      // uno de los cinco intentos. La caducidad original de 24 h sigue vigente.
      const quotaDeferred = failure?.status === 429;
      const retryable = failure?.retryable || (timedOut && failure?.kind === 'aborted');
      const retry = quotaDeferred || (retryable && request.attempts < MAX_ATTEMPTS);
      const delay = quotaDeferred
        ? Math.max(60000, failure?.retryAfterMs ?? 0)
        : Math.max(backoff[Math.min(request.attempts - 1, backoff.length - 1)] + Math.random() * 1000,
          failure?.retryAfterMs ?? 0);
      this.delivered = {
        kind: 'failure', requestId: request.requestId, attemptId: request.attemptId,
        request: {
          requestId: request.requestId, sequence: request.sequence, filters: request.filters, createdAt: request.createdAt,
          status: retry ? 'pending' : 'failed', attempts: quotaDeferred ? request.attempts - 1 : request.attempts,
          attemptId: request.attemptId,
          error: failure?.message ?? 'No se pudo enviar el plan.', nextAttemptAt: Date.now() + Math.ceil(delay),
        },
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  private finishDelivery() {
    this.delivered = undefined;
    // Solo se resuelven los avisos de almacenamiento recuperado y contención;
    // caducidad y descarte siguen siendo ciertos aunque otra entrega termine bien.
    if (this.notice === storageFailure || this.notice === lockContentionNotice) {
      this.notice = null;
      this.publish();
    }
  }

  private async saveDelivery() {
    const delivery = this.delivered;
    if (!delivery) {
      // Se pudo tomar el lock y drenar: el aviso de contención ya no aplica, aunque
      // no haya ninguna entrega que guardar. Los demás avisos se conservan.
      if (this.notice === lockContentionNotice) {
        this.notice = null;
        this.publish();
      }
      return;
    }

    if (delivery.kind === 'success') {
      const request = this.state.requests.find(item => item.requestId === delivery.requestId);
      const dismissed = request?.dismissedAt !== undefined ||
        (this.state.dismissed?.some(entry => entry.requestId === delivery.requestId) ?? false);
      const ownsAttempt = request !== undefined && request.attemptId === delivery.attemptId;
      const alreadySaved = this.state.results.some(result => result.requestId === delivery.requestId);
      const newerResult = this.state.results.some(result => sameFilters(result.filters, delivery.filters) &&
        result.sequence >= delivery.sequence);
      const newerRequest = this.state.requests.some(item => item.requestId !== delivery.requestId &&
        item.sequence > delivery.sequence && sameFilters(item.filters, delivery.filters));
      if (dismissed || alreadySaved || (request !== undefined && !ownsAttempt) || newerResult || newerRequest) {
        this.finishDelivery();
        return;
      }

      const now = Date.now();
      // Si el reloj retrocede tras recibir la respuesta, ancla su TTL al momento de guardarla.
      const createdAt = Math.min(delivery.createdAt, now);
      const resultIsFresh = createdAt + PLAN_TTL > now;
      if (resultIsFresh) {
        const requests = this.state.requests.filter(request => request.requestId !== delivery.requestId);
        const previous = this.state.results.filter(result =>
          result.createdAt + PLAN_TTL > now &&
          !sameFilters(result.filters, delivery.filters));
        const resultToSave: PlanResult = { requestId: delivery.requestId, sequence: delivery.sequence,
          filters: delivery.filters, result: delivery.result, createdAt };
        const results = [resultToSave, ...previous]
          .sort((left, right) => right.createdAt - left.createdAt)
          .slice(0, MAX_REQUESTS);
        await this.commit({ ...this.state, requests, results });
      }
    } else {
      const current = this.state.requests.find(request => request.requestId === delivery.requestId);
      // Un fallo tardío tampoco debe reabrir un descarte: reemplazar la fila borraría
      // su dismissedAt y la solicitud volvería a mostrarse como pendiente de descartar.
      const dismissed = current?.dismissedAt !== undefined ||
        (this.state.dismissed?.some(entry => entry.requestId === delivery.requestId) ?? false);
      const ownsAttempt = current !== undefined && !dismissed && current.attemptId === delivery.attemptId;
      if (ownsAttempt) {
        await this.replace(delivery.request);
      }
    }
    this.finishDelivery();
  }

  private schedule() {
    const deadlines = this.state.requests.map(r => (r.dismissedAt ?? r.createdAt) + PLAN_TTL);
    for (const result of this.state.results) deadlines.push(result.createdAt + PLAN_TTL);
    if (this.connected) {
      for (const r of this.state.requests) if (r.status === 'pending') deadlines.push(r.nextAttemptAt);
    }
    for (const r of this.state.requests) if (r.status === 'sending' && r.leaseExpiresAt !== undefined) deadlines.push(r.leaseExpiresAt);
    if (deadlines.length) this.timer = setTimeout(() => this.wake(), Math.max(0, Math.min(...deadlines) - Date.now()));
  }

  wake() {
    clearTimeout(this.timer);
    if (this.running) return;
    this.running = true;
    void this.drain();
  }

  private async drain() {
    try {
      let request;
      while ((request = await this.serialize(() => this.take()))) await this.deliver(request);
      this.schedule();
    } catch (error) {
      this.report(error instanceof OfflinePlanLockLostError
        ? lockContentionNotice
        : storageFailure);
      this.timer = setTimeout(() => this.wake(), 60000);
    } finally { this.running = false; }
  }
}
