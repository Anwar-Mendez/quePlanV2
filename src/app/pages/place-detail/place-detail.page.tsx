import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { IonButton, IonContent, IonPage, IonSpinner, useIonRouter } from '@ionic/react';
import { getPlaceById } from '../../data/places';
import { getCatalogImageUrl } from '../../services/catalog.service';
import type { RemotePlaceDetail } from '../../services/places.service';
import { cachedDataNotice, loadPlaceDetail } from '../../services/catalog-cache.service';
import { UUID_PATTERN } from '../../data/catalog-validation';
import PlaceDetailView from './place-detail-view';
import styles from './place-detail.module.css';

function formatPriceRange(min: number | null, max: number | null): string | null {
  const format = (value: number) => `$${value.toLocaleString('es-MX')} MXN`;
  if (min !== null && max !== null) {
    return min === max ? format(min) : `${format(min)} – ${format(max)}`;
  }
  if (min !== null) return `Desde ${format(min)}`;
  if (max !== null) return `Hasta ${format(max)}`;
  return null;
}

function formatDuration(minutes: number | null): string | null {
  if (minutes === null) return null;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} h` : `${hours} h ${remainder} min`;
}

function formatAudience(audience: RemotePlaceDetail['publico_objetivo']): string {
  if (audience === 'residente') return 'Para residentes';
  if (audience === 'turista') return 'Para turistas';
  return 'Para residentes y turistas';
}

export default function PlaceDetailPage() {
  const { placeId } = useParams<{ placeId: string }>();
  const localPlace = placeId ? getPlaceById(placeId) : undefined;
  const [remotePlace, setRemotePlace] = useState<RemotePlaceDetail | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [remoteStatus, setRemoteStatus] = useState<'idle' | 'loading' | 'error' | 'not-found'>('idle');
  const [retryKey, setRetryKey] = useState(0);
  const hasLocalPlace = localPlace !== undefined;
  const router = useIonRouter();

  /** Regresa al origen real (Explorar o Mapa); si se abrió por URL, cae en Explorar. */
  function goBack() {
    if (router.canGoBack()) router.goBack();
    else router.push('/explore', 'back');
  }

  useEffect(() => {
    if (hasLocalPlace || !placeId) {
      setRemotePlace(null);
      setRemoteStatus('idle');
      return;
    }

    if (!UUID_PATTERN.test(placeId)) {
      setRemotePlace(null);
      setRemoteStatus('not-found');
      return;
    }

    const controller = new AbortController();
    setRemotePlace(null);
    setRemoteStatus('loading');
    setSavedAt(null);
    loadPlaceDetail(placeId, controller.signal)
      .then(({ data: place, savedAt: timestamp }) => {
        if (controller.signal.aborted) return;
        setRemotePlace(place);
        setSavedAt(timestamp);
        setRemoteStatus(place ? 'idle' : 'not-found');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setErrorMessage(error instanceof Error ? error.message : 'Revisa tu conexión e inténtalo de nuevo.');
        setRemoteStatus('error');
      });

    return () => controller.abort();
  }, [hasLocalPlace, placeId, retryKey]);

  if (!localPlace) {
    if (remoteStatus === 'error') {
      return (
        <IonPage>
          <IonContent>
            <div className={styles.notFound}>
              <h1 className={styles.notFoundTitle}>No se pudo cargar el lugar</h1>
              <p className={styles.paragraph} role="alert">
                {errorMessage}
              </p>
              <IonButton onClick={() => setRetryKey((value) => value + 1)}>Reintentar</IonButton>
              <IonButton fill="clear" onClick={goBack}>
                Volver
              </IonButton>
            </div>
          </IonContent>
        </IonPage>
      );
    }

    if (remoteStatus === 'idle' && remotePlace) {
      const remoteCategories = remotePlace.categorias?.map(({ nombre }) => nombre) ?? [];
      const remotePrice = formatPriceRange(remotePlace.precio_min_mxn, remotePlace.precio_max_mxn);
      const remoteDuration = formatDuration(remotePlace.duracion_minutos);
      const photoUrls = [...(remotePlace.imagenes_lugar ?? [])]
        .sort((a, b) => Number(b.es_portada) - Number(a.es_portada) || a.orden - b.orden || a.id.localeCompare(b.id))
        .map((photo) => getCatalogImageUrl(photo.ruta_storage))
        .filter((url): url is string => url !== null);

      return (
        <PlaceDetailView name={remotePlace.nombre} categories={remoteCategories} photos={photoUrls}
          description={remotePlace.descripcion} address={remotePlace.direccion} onBack={goBack}
          cachedNotice={savedAt === null ? undefined : cachedDataNotice(savedAt)}
          onRefresh={() => setRetryKey(value => value + 1)}
          facts={[
            ['Dirección', remotePlace.direccion],
            ['Precio estimado', remotePrice],
            ['Duración', remoteDuration],
            ['Horario', remotePlace.horarios_texto],
            ['Público', formatAudience(remotePlace.publico_objetivo)],
          ]} />
      );
    }

    if (remoteStatus === 'loading' || (UUID_PATTERN.test(placeId ?? '') && remoteStatus === 'idle')) {
      return (
        <IonPage>
          <IonContent>
            <div className={styles.notFound} role="status">
              <IonSpinner name="crescent" aria-hidden="true" />
              <p className={styles.paragraph}>Cargando lugar…</p>
            </div>
          </IonContent>
        </IonPage>
      );
    }

    return (
      <IonPage>
        <IonContent>
          <div className={styles.notFound}>
            <h1 className={styles.notFoundTitle}>Lugar no encontrado</h1>
            <p className={styles.paragraph}>Es posible que el lugar ya no exista.</p>
            <IonButton routerLink="/explore" routerDirection="back">
              Volver a explorar
            </IonButton>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <PlaceDetailView name={localPlace.name} categories={localPlace.chips} photos={[]}
      description={localPlace.longDescription} facts={[]} onBack={goBack} preview />
  );
}
