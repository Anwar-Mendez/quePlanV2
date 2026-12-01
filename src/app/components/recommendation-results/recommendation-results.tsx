import { toCatalogCardPlace } from '../../data/catalog-adapter';
import type { HybridResult } from '../../services/hybrid-search.service';
import PlaceCard from '../place-card/place-card';
import styles from './recommendation-results.module.css';

interface RecommendationResultsProps {
  result: HybridResult;
  /** Solo para la pantalla de QA, no para el flujo de usuario. */
  showDiagnostics?: boolean;
  /** Sin margen lateral propio, para pantallas que ya aplican su padding. */
  flush?: boolean;
}

/** Presentación de resultados existentes: no consulta, calcula ni reordena coincidencias. */
export default function RecommendationResults({ result, showDiagnostics = false, flush = false }: RecommendationResultsProps) {
  const seen = new Set<string>();
  const places = result.modo === 'vacio' ? [] : result.resultados.filter((place) => {
    if (seen.has(place.id)) return false;
    seen.add(place.id);
    return true;
  }).slice(0, 3);
  const isHybrid = result.modo === 'hibrido';

  return (
    <section className={`${styles.results} ${flush ? styles.flush : ''}`} aria-label="Resultados de recomendaciones">
      <p className={styles.status} role="status">
        {places.length === 0
          ? 'No encontramos lugares para este contexto.'
          : isHybrid
            ? `${places.length} recomendación(es) según tu contexto`
            : `${places.length} opción(es) del catálogo, sin similitud vectorial`}
      </p>
      {places.length > 0 && !isHybrid && (
        <p className={styles.notice}>La búsqueda vectorial no está disponible para esta consulta. Estas opciones provienen del catálogo filtrado.</p>
      )}
      {showDiagnostics && (
        <div className={styles.diagnostics}>
          <p>{result.modo === 'hibrido' ? 'Similitud vectorial real' : result.modo === 'catalogo' ? 'Solo catálogo (sin similitud vectorial)' : 'Sin coincidencias híbridas'}</p>
          {result.motivo_fallback && <p>Motivo técnico: {result.motivo_fallback}</p>}
        </div>
      )}
      {places.length > 0 && (
        <div className={styles.grid}>
          {places.map((place, index) => {
            const reasons = [...new Set((place.razones ?? []).map((reason) => reason.trim()).filter(Boolean))];
            return (
              <div key={place.id} className={styles.item}>
                <span className={styles.rank}>{isHybrid ? 'Recomendación' : 'Opción'} {index + 1}</span>
                <PlaceCard place={toCatalogCardPlace(place)}>
                  <div className={styles.explanation}>
                    <h4 className={styles.heading}>{isHybrid ? 'Por qué coincide' : 'Motivos del filtro'}</h4>
                    {reasons.length > 0
                      ? <ul className={styles.reasons}>{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                      : <p className={styles.missing}>No hay una explicación disponible para este lugar.</p>}
                  </div>
                  {showDiagnostics && (
                    <div className={styles.diagnostics}>
                      <p>{place.similitud === null ? 'Sin puntuación vectorial' : `Similitud coseno: ${place.similitud.toFixed(4)}`}</p>
                      {typeof place.score === 'number' && <p>Score híbrido: {place.score.toFixed(4)}</p>}
                    </div>
                  )}
                </PlaceCard>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
