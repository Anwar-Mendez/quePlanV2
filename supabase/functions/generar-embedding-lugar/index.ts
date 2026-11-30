// Server-only job worker. One expiring, single-use token per place.
const model = "gte-small";
const dimension = 384;
const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const session = new Supabase.ai.Session(model);
const json = (status: number, body: unknown) => Response.json(body, { status });
async function db(path: string, body?: unknown, method = "POST", prefer = "") {
  if (!url || !key) throw new Error("configuration");
  const response = await fetch(url + "/rest/v1/" + path, {
    method, headers: { apikey: key, Authorization: "Bearer " + key,
      "Content-Type": "application/json", Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("database");
  const text = await response.text();
  return text.trim() ? JSON.parse(text) : null;
}
async function sha(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
}
function normalize(value: unknown): string {
  return typeof value === "string" ? value.normalize("NFC").replace(/\s+/g," ").trim() : "";
}
function sourceText(row: Record<string, unknown>) {
  const list = (value: unknown) => Array.isArray(value) ? value.map(normalize).filter(Boolean).join(", ") : "";
  return ["Lugar: "+normalize(row.nombre), "Descripción: "+normalize(row.descripcion),
    "Dirección: "+normalize(row.direccion), "Público: "+normalize(row.publico_objetivo),
    "Categorías: "+list(row.categorias), "Etiquetas: "+list(row.etiquetas)].join("\n");
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405,{error:"method"});
  const token = req.headers.get("x-job-token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return json(401,{error:"unauthorized"});
  let job: { id: string; lugar_id: string } | undefined;
  try {
    const claims = await db("rpc/reclamar_trabajo_embedding",{p_hash:await sha(token)});
    job = claims?.[0];
    if (!job) return json(401,{error:"unauthorized"});
    const finish = (estado: string, error_codigo: string|null = null) =>
      db("trabajos_embeddings?id=eq."+job!.id,{estado,error_codigo,terminado_en:new Date().toISOString()},"PATCH");
    const rows = await db("rpc/fuente_embedding_lugar",{p_id:job.lugar_id});
    const row = rows?.[0];
    if (!row) { await finish("omitido","inactive_or_missing"); return json(200,{status:"omitido"}); }
    const input = sourceText(row);
    if (input.length > 6000) throw new Error("source_too_long");
    const hash = await sha("v1:"+model+":"+input);
    const existing = await db("embeddings_lugar?lugar_id=eq."+job.lugar_id+"&select=fuente_hash,modelo",undefined,"GET");
    if (existing?.[0]?.fuente_hash === hash && existing[0].modelo === model) {
      await finish("omitido"); return json(200,{status:"omitido"});
    }
    let result: unknown;
    try { result = await session.run(input,{mean_pool:true,normalize:true}); } catch (cause) { console.error("inference error", cause instanceof Error ? cause.name : "unknown"); throw new Error("inference"); }
    const vector = Array.from(result as ArrayLike<number>);
    if (vector.length !== dimension || !vector.every(Number.isFinite) || Math.hypot(...vector)<0.000001)
      throw new Error("invalid_vector");
    // Do not persist a vector if the source changed while inference ran.
    const latest = await db("rpc/fuente_embedding_lugar",{p_id:job.lugar_id});
    if (!latest?.[0] || sourceText(latest[0]) !== input) throw new Error("source_changed");
    await db("embeddings_lugar?on_conflict=lugar_id",{lugar_id:job.lugar_id,embedding:vector,modelo:model,fuente_hash:hash,actualizado_en:new Date().toISOString()},"POST","resolution=merge-duplicates,return=minimal");
    await finish("completado");
    return json(200,{status:"completado",dimension});
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const allowed = ["configuration","database","source_too_long","invalid_vector","source_changed","inference"];
    const error = allowed.includes(msg) ? msg : "processing";
    if (job) {
      try { await db("trabajos_embeddings?id=eq."+job.id,{estado:"error",error_codigo:error,terminado_en:new Date().toISOString()},"PATCH"); } catch { /* expiring jobs can be retried */ }
    }
    console.error("embedding job failed",job?.id ?? "unclaimed",error);
    return json(500,{error});
  }
});
