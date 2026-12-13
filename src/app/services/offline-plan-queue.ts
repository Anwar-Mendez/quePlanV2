import type { CatalogFilters } from './catalog.service';
import { HybridSearchError, type HybridResult } from './hybrid-search.service';
import { MAX_ATTEMPTS, MAX_REQUESTS, PLAN_TTL, normalizePlan, restorePlans, type PendingPlan, type PlanResult, type StoredPlans } from './offline-plan-state';

interface QueueDependencies {
  load(): Promise<string | null>;
  save(serialized: string): Promise<void>;
  send(filters: CatalogFilters, signal: AbortSignal): Promise<HybridResult>;
}

const backoff = [5000, 15000, 60000, 120000];
const storageFailure = 'No se pudo acceder al almacenamiento de planes. Revisa el espacio disponible.';

export class OfflinePlanQueue {
  private state: StoredPlans = { version: 1, requests: [], results: [] };
  private connected = false;
  private notice: string | null = null;
  private snapshot = this.view();
  private listeners = new Set<() => void>();
  private operations: Promise<void> = Promise.resolve();
  private loaded = false;
  private running = false;
  private delivered?: PlanResult | PendingPlan;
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

  private async commit(next: StoredPlans) {
    await this.io.save(JSON.stringify(next));
    this.state = next;
    this.publish();
  }

  private async refresh(options: { recoverSending?: boolean; persistNormalization?: boolean } = {}) {
    const { recoverSending = true, persistNormalization = true } = options;
    const raw = await this.io.load();
    const { state, discarded } = restorePlans(raw, Date.now(), recoverSending);
    if (discarded) this.notice = 'Se descartaron datos de planes vencidos o ilegibles.';
    const serialized = JSON.stringify(state);
    if (persistNormalization && raw !== null && raw !== serialized) await this.io.save(serialized);
    const changed = JSON.stringify(this.state) !== serialized;
    this.state = state;
    if (changed || discarded) this.publish();
  }

  // Solo las transiciones en disco toman el bloqueo. La red puede tardar un minuto.
  private serialize<T>(action: () => Promise<T>): Promise<T> {
    const task = this.operations.then(async () => {
      if (!this.loaded) {
        await this.refresh();
        this.loaded = true;
      }
      const now = Date.now();
      const requests = this.state.requests.filter(r => r.createdAt + PLAN_TTL > now);
      const results = this.state.results.filter(r => r.createdAt + PLAN_TTL > now);
      if (requests.length !== this.state.requests.length || results.length !== this.state.results.length) {
        this.notice = 'Los datos de planes de hace más de 24 horas caducaron.';
        await this.commit({ ...this.state, requests, results });
      }
      return action();
    });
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
      if (this.state.requests.length >= MAX_REQUESTS) throw new Error('La cola está llena. Revisa las solicitudes pendientes.');
      const request: PendingPlan = { requestId: crypto.randomUUID(), createdAt: Date.now(), nextAttemptAt: Date.now(),
        attempts: 0, filters, status: 'pending' };
      await this.commit({ ...this.state, requests: [...this.state.requests, request] });
      return request.requestId;
    });
    this.wake();
    return id;
  }

  async dismiss(id: string) {
    await this.serialize(async () => {
      const requests = this.state.requests.filter(r => r.requestId !== id || r.status !== 'failed');
      await this.commit({ ...this.state, requests });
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
    const sending: PendingPlan = { ...pending, status: 'sending', attempts: pending.attempts + 1 };
    await this.replace(sending);
    return sending;
  }

  private async deliver(request: PendingPlan) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException('Tiempo agotado', 'TimeoutError')), 60000);
    try {
      const result = await this.io.send(request.filters, controller.signal);
      this.delivered = { requestId: request.requestId, filters: request.filters, result, createdAt: Date.now() };
    } catch (error) {
      const failure = error instanceof HybridSearchError ? error : null;
      // Un 429 aplaza la solicitud: no es un fallo de transporte ni consume
      // uno de los cinco intentos. La caducidad original de 24 h sigue vigente.
      const quotaDeferred = failure?.status === 429;
      const retry = quotaDeferred || (failure?.retryable && request.attempts < MAX_ATTEMPTS);
      const delay = quotaDeferred
        ? Math.max(60000, failure?.retryAfterMs ?? 0)
        : Math.max(backoff[Math.min(request.attempts - 1, backoff.length - 1)] + Math.random() * 1000,
          failure?.retryAfterMs ?? 0);
      this.delivered = {
        ...request,
        status: retry ? 'pending' : 'failed',
        attempts: quotaDeferred ? request.attempts - 1 : request.attempts,
        error: failure?.message ?? 'No se pudo enviar el plan.',
        nextAttemptAt: Date.now() + Math.ceil(delay),
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  private async saveDelivery() {
    const delivery = this.delivered;
    if (!delivery) return;

    // Otra pestaña puede haber guardado solicitudes o resultados desde la última lectura.
    await this.refresh({ recoverSending: false, persistNormalization: false });
    const requestExists = this.state.requests.some(request => request.requestId === delivery.requestId);
    if ('result' in delivery) {
      const now = Date.now();
      // Si el reloj retrocede tras recibir la respuesta, ancla su TTL al momento de guardarla.
      const createdAt = Math.min(delivery.createdAt, now);
      const resultIsFresh = createdAt + PLAN_TTL > now;
      if (resultIsFresh) {
        const requests = this.state.requests.filter(request => request.requestId !== delivery.requestId);
        const previous = this.state.results.filter(result =>
          result.createdAt + PLAN_TTL > now &&
          JSON.stringify(result.filters) !== JSON.stringify(delivery.filters));
        await this.commit({ ...this.state, requests, results: [{ ...delivery, createdAt }, ...previous].slice(0, MAX_REQUESTS) });
      }
    } else if (requestExists) {
      await this.replace(delivery);
    }
    this.delivered = undefined;
    if (this.notice === storageFailure) {
      this.notice = null;
      this.publish();
    }
  }

  private schedule() {
    const deadlines = this.state.requests.map(r => r.createdAt + PLAN_TTL);
    for (const result of this.state.results) deadlines.push(result.createdAt + PLAN_TTL);
    if (this.connected) {
      for (const r of this.state.requests) if (r.status === 'pending') deadlines.push(r.nextAttemptAt);
    }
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
    } catch {
      if (!this.delivered) this.loaded = false;
      this.report(storageFailure);
      this.timer = setTimeout(() => this.wake(), 60000);
    } finally { this.running = false; }
  }
}
