import { rankResults } from "./ranking.mjs";
// Public MVP search. No client-supplied vectors or privileged keys.
const session = new Supabase.ai.Session("gte-small");
const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
// Sin sal, el SHA-256 de la dirección de red se revierte por diccionario sobre todo
// el espacio IPv4. El valor se valida al calcular el hash, antes de escribir cuota.
const quotaSalt = Deno.env.get("QUOTA_HASH_SALT") ?? "";
// Orígenes de los clientes reales: WebView de Android (`https://localhost`), de
// iOS (`capacitor://localhost`) y servidores de desarrollo. Cualquier dominio
// adicional debe declararse en ALLOWED_ORIGINS; no hay comodín.
const allowedOrigins = [
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  ...(Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
];
export function cors(req: Request) {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers":
      "apikey, authorization, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Expose-Headers": "Retry-After",
    Vary: "Origin",
  };
  const origin = req.headers.get("origin");
  if (origin && allowedOrigins.includes(origin))
    headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
const reply = (
  req: Request,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) => Response.json(body, { status, headers: { ...cors(req), ...headers } });
class RpcError extends Error {
  status: number;
  constructor(status: number) {
    super("database");
    this.status = status;
  }
}
async function rpc(name: string, args: unknown) {
  if (!url || !key) throw new Error("configuration");
  const r = await fetch(url + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new RpcError(r.status);
  return await r.json();
}
// Sin ceros a la izquierda ni grupos vacíos: evita que una misma IP tenga varios hashes.
const ipv4 = /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/;
const hexGroup = /^[0-9a-f]{1,4}$/;
// Agrupa IPv6 por prefijo /64 con grupos normalizados: rotar el sufijo o el
// relleno con ceros no multiplica la cuota del cliente.
export function addressGroup(value: string): string | null {
  const address = value.trim().toLowerCase();
  if (ipv4.test(address)) {
    const octets = address.split(".");
    if (octets.some((octet) => Number(octet) > 255)) return null;
    return octets.map((octet) => String(Number(octet))).join(".");
  }
  if (!address.includes(":")) return null;
  const parts = address.split("::");
  if (parts.length > 2) return null;
  const [head, tail] = parts;
  const left = head ? head.split(":") : [];
  const right = tail === undefined ? [] : tail ? tail.split(":") : [];
  let groups = [...left, ...right];
  if (tail === undefined) {
    if (groups.length !== 8) return null;
  } else {
    const fill = 8 - groups.length;
    if (fill < 1) return null;
    groups = [...left, ...new Array<string>(fill).fill("0"), ...right];
  }
  if (!groups.every((group) => hexGroup.test(group))) return null;
  return groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":");
}
// Descarta rangos privados, loopback, CGNAT y enlaces locales para que una
// entrada falsa del cliente en x-forwarded-for no se use como identidad.
export function isPublicGroup(group: string): boolean {
  if (ipv4.test(group)) {
    const [a, b] = group.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    return true;
  }
  return parseInt(group.split(":")[0], 16) < 0xfc00 && group !== "0:0:0:0";
}
// El proxy añade su salto al final de x-forwarded-for, así que se recorre de
// derecha a izquierda y se toma la primera dirección pública: las entradas
// inyectadas por el cliente a la izquierda quedan descartadas.
export function clientAddress(req: Request): string | null {
  const forwarded = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  for (let index = forwarded.length - 1; index >= 0; index -= 1) {
    const group = addressGroup(forwarded[index]);
    if (group && isPublicGroup(group)) return group;
  }
  const advertised = addressGroup(req.headers.get("cf-connecting-ip") ?? "");
  return advertised && isPublicGroup(advertised) ? advertised : null;
}
export function requireQuotaSalt(salt: string): string {
  const length = salt.trim().length;
  if (length === 0)
    throw new Error("QUOTA_HASH_SALT ausente: no se escribe estado de cuota");
  if (length < 32)
    throw new Error(
      "QUOTA_HASH_SALT debe tener al menos 32 caracteres: no se escribe estado de cuota",
    );
  return salt;
}
export async function clientHash(
  req: Request,
  salt = quotaSalt,
): Promise<string | null> {
  // La sal se valida antes de resolver la dirección: sin ella no se escribe estado
  // de cuota ni siquiera cuando el cliente cae en el respaldo global.
  const signing = requireQuotaSalt(salt);
  const group = clientAddress(req);
  if (!group) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(signing + ":" + group),
  );
  return Array.from(
    new Uint8Array(digest),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}
type QuotaWindow = {
  client: string | null;
  minuto: string;
  dia: string;
  clienteMinuto: string | null;
  clienteDia: string | null;
};
// 0 concede la reserva; un valor positivo indica Retry-After en segundos.
// También devuelve las ventanas cobradas para no descontar cargos de otras.
async function reserve(
  client: string | null,
): Promise<{ retryAfter: number; window: QuotaWindow | null }> {
  try {
    const rows: unknown = await rpc("reservar_busqueda_hibrida_detallada", {
      p_cliente_hash: client,
    });
    if (
      !Array.isArray(rows) || rows.length !== 1 || rows[0] === null ||
      typeof rows[0] !== "object"
    )
      throw new Error("invalid quota response");
    const row = rows[0] as Record<string, unknown>;
    const delay = row.demora;
    if (typeof delay !== "number" || !Number.isSafeInteger(delay) || delay < 0)
      throw new Error("invalid quota response");
    if (delay > 0) return { retryAfter: delay, window: null };
    if (typeof row.minuto !== "string" || typeof row.dia !== "string")
      throw new Error("invalid quota response");
    return {
      retryAfter: 0,
      window: {
        client,
        minuto: row.minuto,
        dia: row.dia,
        clienteMinuto: typeof row.cliente_minuto === "string"
          ? row.cliente_minuto
          : null,
        clienteDia: typeof row.cliente_dia === "string"
          ? row.cliente_dia
          : null,
      },
    };
  } catch (error) {
    // Compatibilidad de despliegue: solo 404 de la nueva RPC permite usar la
    // anterior. Nunca repetir una reserva por error transitorio o respuesta inválida.
    if (!(error instanceof RpcError) || error.status !== 404) throw error;
    console.error("quota rpc missing", "reservar_busqueda_hibrida_detallada");
  }
  // Despliegue mixto: la RPC que informa la espera calculada en la base puede
  // seguir disponible aunque falte la reserva detallada. Usarla evita un 60 fijo
  // cuando la ventana agotada dura hasta la medianoche UTC.
  try {
    const retry: unknown = await rpc("reservar_busqueda_hibrida_con_reintento", {
      p_cliente_hash: client,
    });
    if (typeof retry !== "number" || !Number.isSafeInteger(retry) || retry < 0)
      throw new Error("invalid quota response");
    return { retryAfter: retry, window: null };
  } catch (error) {
    if (!(error instanceof RpcError) || error.status !== 404) throw error;
    console.error("quota rpc missing", "reservar_busqueda_hibrida_con_reintento");
  }
  if (client) {
    try {
      const perClient: unknown = await rpc("reservar_busqueda_hibrida_cliente", {
        p_cliente_hash: client,
      });
      if (typeof perClient !== "boolean")
        throw new Error("invalid quota response");
      return { retryAfter: perClient ? 0 : 60, window: null };
    } catch (error) {
      if (!(error instanceof RpcError) || error.status !== 404) throw error;
      console.error("quota rpc missing", "reservar_busqueda_hibrida_cliente");
    }
  }
  const global: unknown = await rpc("reservar_busqueda_hibrida", {});
  if (typeof global !== "boolean") throw new Error("invalid quota response");
  return { retryAfter: global ? 0 : 60, window: null };
}
// La reserva se hace antes del trabajo costoso; si la búsqueda falla después, se
// devuelve solo la ventana cobrada. El cargo global se conserva cuando ya se
// inició trabajo (inferencia o consulta al catálogo): la cuota global acota el
// trabajo iniciado, no solo las solicitudes admitidas.
// Un fallo al liberar no oculta el error original.
async function releaseQuota(
  quota: QuotaWindow,
  workStarted: boolean,
): Promise<void> {
  try {
    const released: unknown = await rpc("liberar_busqueda_hibrida_cliente", {
      p_cliente_hash: quota.client,
      p_minuto: quota.minuto,
      p_dia: quota.dia,
      p_cliente_minuto: quota.clienteMinuto,
      p_cliente_dia: quota.clienteDia,
      p_devolver_global: !workStarted,
    });
    if (typeof released !== "boolean")
      console.error("quota release invalid response");
  } catch (error) {
    console.error(
      "quota release failed",
      error instanceof RpcError ? error.status : "unknown",
    );
  }
}
const slugs: Record<string, readonly string[]> = {
  category: [
    "cafeterias",
    "restaurantes",
    "playas",
    "experiencias-creativas",
    "naturaleza-aventura",
  ],
  company: ["pareja", "amigos", "solo", "familia"],
  intention: ["comer-conversar", "relajarse", "crear-aprender", "explorar"],
  audience: ["residente", "turista"],
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST")
    return reply(req, 405, { error: "method" }, { Allow: "POST, OPTIONS" });
  // Identifica la reserva vigente para poder devolverla si el trabajo falla.
  let quota: QuotaWindow | null = null;
  let workStarted = false;
  try {
    const reader = req.body?.getReader();
    if (!reader) return reply(req, 400, { error: "body" });
    const decoder = new TextDecoder();
    let raw = "",
      bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 4096) {
        await reader.cancel();
        return reply(req, 413, { error: "body" });
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    let input: Record<string, unknown>;
    try {
      input = JSON.parse(raw);
    } catch {
      return reply(req, 400, { error: "body" });
    }
    if (!input || typeof input !== "object" || Array.isArray(input))
      return reply(req, 400, { error: "body" });
    if (
      Object.keys(input).some(
        (k) =>
          ![
            "category",
            "company",
            "intention",
            "audience",
            "minBudget",
            "maxBudget",
            "query",
            "limit",
            "rankingVersion",
          ].includes(k),
      )
    )
      return reply(req, 400, { error: "field" });
    for (const [k, values] of Object.entries(slugs))
      if (input[k] != null && !values.includes(input[k] as string))
        return reply(req, 400, { error: "filter" });
    for (const k of ["minBudget", "maxBudget"])
      if (
        input[k] != null &&
        (!Number.isInteger(input[k]) ||
          Number(input[k]) < 0 ||
          Number(input[k]) > 2147483647)
      )
        return reply(req, 400, { error: "budget" });
    if (
      input.minBudget != null &&
      input.maxBudget != null &&
      Number(input.minBudget) > Number(input.maxBudget)
    )
      return reply(req, 400, { error: "budget" });
    if (
      input.query != null &&
      (typeof input.query !== "string" || input.query.length > 300)
    )
      return reply(req, 400, { error: "query" });
    if (
      input.limit != null &&
      (!Number.isInteger(input.limit) ||
        Number(input.limit) < 1 ||
        Number(input.limit) > 50)
    )
      return reply(req, 400, { error: "limit" });
    if (input.rankingVersion != null && input.rankingVersion !== 2)
      return reply(req, 400, { error: "rankingVersion" });
    const rankingV2 = input.rankingVersion === 2;
    const client = await clientHash(req);
    if (!client) console.error("quota client unresolved");
    const reservation = await reserve(client);
    if (reservation.retryAfter > 0)
      return reply(req, 429, { error: "quota" }, { "Retry-After": String(reservation.retryAfter) });
    quota = reservation.window;
    const query =
      typeof input.query === "string"
        ? input.query.normalize("NFC").trim()
        : "";
    const context = [
      input.audience,
      input.company,
      input.intention,
      input.category,
      query,
    ]
      .filter(Boolean)
      .join(" ")
      .replaceAll("-", " ");
    let vector: number[] | null = null;
    let inferenceFailed = false;
    if (context) {
      // La inferencia se intenta: aunque falle, el trabajo ya se inició y el cargo
      // global se conserva.
      workStarted = true;
      try {
        const v = Array.from(
          (await session.run(context, {
            mean_pool: true,
            normalize: true,
          })) as ArrayLike<number>,
        );
        if (
          v.length !== 384 ||
          !v.every(Number.isFinite) ||
          Math.hypot(...v) < 1e-6
        )
          throw new Error("vector");
        vector = v;
      } catch {
        inferenceFailed = true;
      }
    }
    // Sin contexto no hay inferencia, pero la consulta al catálogo también es
    // trabajo iniciado: su cargo global no se devuelve si luego falla.
    workStarted = true;
    const result = await rpc("buscar_lugares_hibrido", {
      p_embedding: vector,
      p_categoria_slug: input.category ?? null,
      p_compania_slug: input.company ?? null,
      p_intencion_slug: input.intention ?? null,
      p_publico_objetivo: input.audience ?? null,
      p_presupuesto_min: input.minBudget ?? null,
      p_presupuesto_max: input.maxBudget ?? null,
      p_limite: rankingV2 ? 50 : (input.limit ?? 10),
    });
    if (
      inferenceFailed &&
      (result.modo === "catalogo" || result.modo === "vacio")
    )
      result.motivo_fallback = "inferencia_no_disponible";
    return reply(
      req,
      200,
      rankingV2
        ? rankResults(result, { ...input, query }, Number(input.limit ?? 10))
        : result,
    );
  } catch (error) {
    // Un 503, timeout o fallo de PostgREST no debe consumir la reserva del cliente;
    // el cargo global solo se devuelve si el fallo ocurrió antes de iniciar trabajo.
    if (quota) await releaseQuota(quota, workStarted);
    console.error(
      "hybrid search failed",
      error instanceof Error ? error.message : "unknown",
    );
    return reply(req, 503, { error: "service_unavailable" });
  }
});
