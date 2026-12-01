import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  IonBackButton,
  IonButton,
  IonContent,
  IonFooter,
  IonIcon,
  IonPage,
  IonSpinner,
  useIonRouter,
} from '@ionic/react';
import {
  arrowBack,
  call,
  cameraOutline,
  chevronBack,
  heart,
  heartOutline,
  navigate,
  shareOutline,
} from 'ionicons/icons';
import PhotoCarousel from '../../components/photo-carousel/photo-carousel';
import FilterChips from '../../components/filter-chips/filter-chips';
import RatingDisplay from '../../components/rating-display/rating-display';
import PhotoUploader from '../../components/photo-uploader/photo-uploader';
import ReviewCard from '../../components/review-card/review-card';
import { getPlaceById } from '../../data/places';
import { getCatalogImageUrl } from '../../services/catalog.service';
import type { RemotePlaceDetail } from '../../services/places.service';
import { cachedDataNotice, loadPlaceDetail } from '../../services/catalog-cache.service';
import { UUID_PATTERN } from '../../data/catalog-validation';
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
  const [isFavorite, setIsFavorite] = useState(false);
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
        <IonPage>
          <IonContent fullscreen>
            <div className={styles.remotePage}>
              <IonButton
                fill="clear"
                size="small"
                onClick={goBack}
                className={styles.backLink}
              >
                <IonIcon slot="start" icon={chevronBack} />
                Volver
              </IonButton>

              <PhotoCarousel key={remotePlace.id} photoUrls={photoUrls} placeName={remotePlace.nombre}
                showArrows className={styles.remoteCarousel} />

              <div className={styles.remoteSheet}>
                <div className={styles.titleRow}>
                  <h1 className={styles.title}>{remotePlace.nombre}</h1>
                </div>
                {savedAt !== null && (
                  <>
                    <p className={styles.paragraph} role="status">{cachedDataNotice(savedAt)}</p>
                    <IonButton size="small" fill="outline" onClick={() => setRetryKey(value => value + 1)}>
                      Actualizar ficha
                    </IonButton>
                  </>
                )}

                {remoteCategories.length > 0 && (
                  <p className={styles.chipsText}>{remoteCategories.join(' • ')}</p>
                )}

                {remotePlace.descripcion && (
                  <p className={styles.paragraph}>{remotePlace.descripcion}</p>
                )}

                <dl className={styles.remoteMeta}>
                  {remotePlace.direccion && (
                    <div className={styles.remoteMetaRow}>
                      <dt>Dirección</dt>
                      <dd>{remotePlace.direccion}</dd>
                    </div>
                  )}
                  {remotePrice && (
                    <div className={styles.remoteMetaRow}>
                      <dt>Precio</dt>
                      <dd>{remotePrice}</dd>
                    </div>
                  )}
                  {remoteDuration && (
                    <div className={styles.remoteMetaRow}>
                      <dt>Duración</dt>
                      <dd>{remoteDuration}</dd>
                    </div>
                  )}
                  {remotePlace.horarios_texto && (
                    <div className={styles.remoteMetaRow}>
                      <dt>Horario</dt>
                      <dd>{remotePlace.horarios_texto}</dd>
                    </div>
                  )}
                  <div className={styles.remoteMetaRow}>
                    <dt>Público</dt>
                    <dd>{formatAudience(remotePlace.publico_objetivo)}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </IonContent>
        </IonPage>
      );
    }

    if (remoteStatus === 'loading' || (UUID_PATTERN.test(placeId ?? '') && remoteStatus === 'idle')) {
      return (
        <IonPage>
          <IonContent>
            <div className={styles.notFound} role="status">
              <IonSpinner name="crescent" aria-label="Cargando lugar" />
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

  const place = localPlace;

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className={styles.page}>
        <IonButton
          fill="clear"
          size="small"
          routerLink="/explore"
          routerDirection="back"
          className={`${styles.backLink} ${styles.desktopOnly}`}
        >
          <IonIcon slot="start" icon={chevronBack} />
          Volver a explorar
        </IonButton>

        <div className={styles.desktopOnly}>
          <PhotoCarousel photoUrls={[]} placeName={place.name} className={styles.remoteCarousel} />
        </div>

        <div className={`${styles.hero} ${styles.mobileOnly}`}>
          <PhotoCarousel photoUrls={[]} placeName={place.name} />
          <IonBackButton
            defaultHref="/explore"
            text=""
            icon={arrowBack}
            className={`${styles.circle} ${styles.back}`}
            aria-label="Volver"
          />
          <IonButton fill="clear" className={`${styles.circle} ${styles.share}`} aria-label="Compartir">
            <IonIcon slot="icon-only" icon={shareOutline} />
          </IonButton>
        </div>

        <div className={styles.sheet}>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>{place.name}</h1>
            <IonButton
              fill="clear"
              className={`${styles.favorite} ${styles.mobileOnly}`}
              aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar'}
              onClick={() => setIsFavorite((value) => !value)}
            >
              <IonIcon slot="icon-only" icon={isFavorite ? heart : heartOutline} />
            </IonButton>
          </div>

          <p className={`${styles.chipsText} ${styles.desktopOnly}`}>{place.chips.join(' • ')}</p>
          <FilterChips className={`${styles.chips} ${styles.mobileOnly}`} options={place.chips} selected={place.chips[0]} />

          <p className={`${styles.meta} ${styles.desktopOnly}`}>
            <RatingDisplay rating={place.rating} />
            <span>({place.reviews} reseñas)</span>
            <span>· {place.distanceKm} km de tu ubicación</span>
          </p>

          <div className={`${styles.ratingRow} ${styles.mobileOnly}`}>
            <RatingDisplay rating={place.rating} reviews={place.reviews} large />
            <IonButton fill="clear" size="small" className={styles.reviewsLink}>
              Ver reseñas →
            </IonButton>
          </div>

          <h2 className={`${styles.sectionTitle} ${styles.mobileOnly}`}>{place.headline}</h2>
          <p className={styles.paragraph}>{place.longDescription}</p>

          <div className={`${styles.actionsPanel} ${styles.desktopOnly}`}>
            <IonButton color="primary" className={styles.directions}>
              <IonIcon slot="start" icon={navigate} />
              Cómo llegar
            </IonButton>
            <IonButton fill="clear" className={styles.call}>
              <IonIcon slot="start" icon={call} />
              Llamar
            </IonButton>
            <IonButton fill="clear" className={styles.call}>
              <IonIcon slot="start" icon={cameraOutline} />
              Añadir foto del lugar
            </IonButton>
          </div>

          <div className={styles.mobileOnly}>
            <PhotoUploader />
          </div>

          <h2 className={`${styles.sectionTitle} ${styles.mobileOnly}`}>Opiniones de la comunidad</h2>
          <h2 className={`${styles.sectionTitle} ${styles.desktopOnly}`}>Reseñas guardadas en este dispositivo</h2>
          <div className={styles.reviews}>
            {place.reviewsList.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
        </div>
        </div>
      </IonContent>

      <IonFooter className={`${styles.footer} ${styles.mobileOnly}`}>
        <div className={styles.actions}>
          <IonButton fill="clear" className={styles.call}>
            <IonIcon slot="start" icon={call} />
            Llamar
          </IonButton>
          <IonButton color="primary" className={styles.directions}>
            <IonIcon slot="start" icon={navigate} />
            Cómo llegar
          </IonButton>
        </div>
      </IonFooter>
    </IonPage>
  );
}
