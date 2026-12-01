/* Ranking V2: determinista, sin dependencias ni acceso a red. */
const STOPWORDS = new Set(
  "para por con sin una uno unos unas del las los que como muy donde quiero cerca lugar lugares estoy este esta ese eso entre sobre plan hacer pasar ir algo desde hasta mas buen buena buenos buenas".split(
    " ",
  ),
);
const NAMES = new Map([
  ["pareja", "pareja"],
  ["amigos", "amigos"],
  ["solo", "solo"],
  ["familia", "familia"],
  ["comer-conversar", "comer y conversar"],
  ["relajarse", "relajarse"],
  ["crear-aprender", "crear y aprender"],
  ["explorar", "explorar"],
  ["residente", "residentes"],
  ["turista", "turistas"],
]);
function tokens(text) {
  return [
    ...new Set(
      String(text ?? "")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t)),
    ),
  ];
}
export function rankResults(result, input, limit) {
  const query = tokens(input.query);
  const rows = result.resultados.map((p, index) => {
    const corpus = new Set(
      tokens(
        [
          p.nombre,
          p.descripcion,
          ...(p.categorias ?? []),
          ...(p.etiquetas ?? []),
        ].join(" "),
      ),
    );
    const matched = query.filter((t) => corpus.has(t));
    const lexical = query.length ? matched.length / query.length : 0;
    const valid =
      typeof p.similitud === "number" &&
      Number.isFinite(p.similitud) &&
      p.similitud >= -1 &&
      p.similitud <= 1;
    const sem = valid ? (p.similitud + 1) / 2 : null;
    const score =
      sem === null ? null : query.length ? 0.85 * sem + 0.15 * lexical : sem;
    const razones = [];
    if (input.category && p.categorias_slugs?.includes(input.category))
      razones.push(
        "Categoría solicitada: " + (p.categorias ?? []).join(", ") + ".",
      );
    if (input.company && p.etiquetas_slugs?.includes(input.company))
      razones.push(
        "Etiquetado para " + (NAMES.get(input.company) ?? input.company) + ".",
      );
    if (input.intention && p.etiquetas_slugs?.includes(input.intention))
      razones.push(
        "Intención registrada: " +
          (NAMES.get(input.intention) ?? input.intention) +
          ".",
      );
    if (
      input.audience &&
      (p.publico_objetivo === "ambos" || p.publico_objetivo === input.audience)
    )
      razones.push(
        "Público objetivo: " +
          (p.publico_objetivo === "ambos"
            ? "residentes y turistas"
            : (NAMES.get(input.audience) ?? input.audience)) +
          ".",
      );
    if (
      Number.isInteger(input.maxBudget) &&
      Number.isInteger(p.precio_max_mxn) &&
      p.precio_max_mxn <= input.maxBudget
    )
      razones.push(
        "Máximo estimado: $" +
          p.precio_max_mxn +
          " MXN por persona, dentro del límite de $" +
          input.maxBudget +
          ".",
      );
    if (matched.length)
      razones.push(
        "Coincidencias en la ficha: " + matched.slice(0, 6).join(", ") + ".",
      );
    if (valid) razones.push("Ordenado usando similitud semántica de la ficha.");
    else
      razones.push(
        "Coincidencia de catálogo; sin puntuación vectorial disponible.",
      );
    return {
      ...p,
      score,
      coincidencia_textual: query.length ? lexical : null,
      razones,
      _index: index,
    };
  });
  // Mantener resultados con vector delante de resultados sin vector; fallback conserva orden SQL.
  rows.sort((a, b) =>
    a.score === null
      ? b.score === null
        ? a._index - b._index
        : 1
      : b.score === null
        ? -1
        : b.score - a.score || a._index - b._index,
  );
  const resultados = rows.slice(0, limit).map(({ _index, ...p }) => p);
  return { ...result, version_ranking: 2, resultados };
}
