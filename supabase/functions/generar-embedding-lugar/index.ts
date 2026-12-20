// Server-only job worker. One expiring, single-use token per place.
const model = "gte-small";
const dimension = 384;
const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const session = new Supabase.ai.Session(model);
const json = (status: number, body: unknown) => Response.json(body, { status });
class DatabaseError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("database");
    this.name = "DatabaseError";
    this.status = status;
  }
}
async function db(path: string, body?: unknown, method = "POST", prefer = "") {
  if (!url || !key) throw new Error("configuration");
  const response = await fetch(url + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      Prefer: prefer,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  // Se conserva la categoría "database" para los códigos persistidos; el estado
  // HTTP queda aparte solo para el log interno.
  if (!response.ok) throw new DatabaseError(response.status);
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    // No propagar el cuerpo de la respuesta dentro del mensaje de la excepción.
    throw new Error("invalid_response");
  }
}
async function sha(value: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
function normalize(value: unknown): string {
  return typeof value === "string"
    ? value.normalize("NFC").replace(/\s+/g, " ").trim()
    : "";
}
function sourceText(row: Record<string, unknown>) {
  const list = (value: unknown) =>
    Array.isArray(value) ? value.map(normalize).filter(Boolean).join(", ") : "";
  return [
    "Lugar: " + normalize(row.nombre),
    "Descripción: " + normalize(row.descripcion),
    "Dirección: " + normalize(row.direccion),
    "Público: " + normalize(row.publico_objetivo),
    "Categorías: " + list(row.categorias),
    "Etiquetas: " + list(row.etiquetas),
  ].join("\n");
}
// Un fallo de red, una inferencia caída o un 5xx de PostgREST son transitorios:
// se reprograman con su propio cupo en vez de gastar uno de los cinco intentos.
function isTransient(err: unknown, code: string): boolean {
  if (code === "inference" || code === "processing") return true;
  if (code !== "database") return false;
  if (!(err instanceof DatabaseError)) return true;
  return err.status === 408 || err.status === 429 || err.status >= 500;
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405, { error: "method" });
  const token = req.headers.get("x-job-token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token))
    return json(401, { error: "unauthorized" });
  let job: { id: string; lugar_id: string; revision_sync: string } | undefined;
  try {
    const claims = await db("rpc/reclamar_trabajo_embedding_v2", {
      p_hash: await sha(token),
    });
    job = claims?.[0];
    if (!job) return json(401, { error: "unauthorized" });
    const finish = (estado: string, error_codigo: string | null = null) =>
      db(
        "trabajos_embeddings?id=eq." + job!.id + "&estado=eq.procesando",
        { estado, error_codigo, terminado_en: new Date().toISOString() },
        "PATCH",
      );
    const rows = await db("rpc/fuente_embedding_lugar", { p_id: job.lugar_id });
    const row = rows?.[0];
    if (!row) {
      await finish("omitido", "inactive_or_missing");
      return json(200, { status: "omitido" });
    }
    const input = sourceText(row);
    if (input.length > 6000) throw new Error("source_too_long");
    const hash = await sha("v1:" + model + ":" + input);
    let result: unknown;
    try {
      result = await session.run(input, { mean_pool: true, normalize: true });
    } catch (cause) {
      console.error(
        "inference error",
        cause instanceof Error ? cause.name : "unknown",
      );
      throw new Error("inference");
    }
    const vector = Array.from(result as ArrayLike<number>);
    if (
      vector.length !== dimension ||
      !vector.every(Number.isFinite) ||
      Math.hypot(...vector) < 0.000001
    )
      throw new Error("invalid_vector");
    // Do not persist a vector if the source changed while inference ran.
    const latest = await db("rpc/fuente_embedding_lugar", {
      p_id: job.lugar_id,
    });
    if (!latest?.[0] || sourceText(latest[0]) !== input)
      throw new Error("source_changed");
    const published = await db("rpc/finalizar_embedding_sync", {
      p_job: job.id,
      p_id: job.lugar_id,
      p_revision: job.revision_sync,
      p_hash: hash,
      p_vector: vector,
    });
    if (published !== true) throw new Error("source_changed");
    return json(200, { status: "completado", dimension });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const allowed = [
      "configuration",
      "database",
      "source_too_long",
      "invalid_vector",
      "source_changed",
      "inference",
    ];
    const error = allowed.includes(msg) ? msg : "processing";
    // Solo categorías acotadas: nunca se registra el texto crudo de una excepción.
    const diagnostic = err instanceof DatabaseError
      ? `database_${err.status}`
      : error;
    if (job) {
      const close = () =>
        db(
          "trabajos_embeddings?id=eq." + job!.id + "&estado=eq.procesando",
          {
            estado: "error",
            error_codigo: error,
            terminado_en: new Date().toISOString(),
          },
          "PATCH",
        );
      try {
        if (isTransient(err, error)) {
          const requeued: unknown = await db(
            "rpc/reprogramar_trabajo_embedding",
            { p_job: job.id },
          );
          if (requeued !== true) throw new Error("requeue");
        } else {
          await close();
        }
      } catch {
        // Si la reprogramación no está disponible, se cierra como error normal.
        try {
          await close();
        } catch {
          /* expiring jobs can be retried */
        }
      }
    }
    console.error(
      "embedding job failed",
      job?.id ?? "unclaimed",
      error,
      diagnostic === error ? "" : diagnostic,
    );
    return json(500, { error });
  }
});
