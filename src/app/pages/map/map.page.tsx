import { useState } from 'react';
import { IonButton, IonChip, IonContent, IonPage, useIonRouter } from '@ionic/react';
import OsmMap from '../../components/osm-map/osm-map';
import { MAP_INITIAL_ZOOM, featuredBusiness, mapCategories, mapDestinations } from '../../data/map';
import type { PlaceMarker } from '../../types/destination';
import styles from './map.module.css';
import BrandLogo from '../../components/brand-logo/brand-logo';

function formatMinPrice(minPrice: number | null) {
  return minPrice === null ? 'Precio no disponible' : `Desde $${minPrice.toLocaleString('es-MX')} MXN`;
}

export default function MapPage() {
  const [selected, setSelected] = useState(mapDestinations[0]);
  // Lugar del pin tocado; hasta que carguen los lugares se muestra el comercio de ejemplo.
  const [place, setPlace] = useState<PlaceMarker | null>(null);
  const router = useIonRouter();

  const openBusiness = () => router.push(`/places/${featuredBusiness.placeId}`, 'forward');
  const business = place
    ? { thumbLabel: place.name.charAt(0), name: place.name, meta: place.category, price: formatMinPrice(place.minPrice) }
    : featuredBusiness;

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className={styles.page}>

          <header className={styles.brand}>
            <BrandLogo className={styles.logoMark} />
            <span className={styles.brandName}>QuePlan!</span>
          </header>
          
          <section className={styles.hero}>
            <h1 className={styles.title}>Explora el mapa.</h1>
            <p className={styles.subtitle}>Quintana Roo - selecciona un destino</p>
          </section>

          <div className={styles.chips}>
            {mapCategories.map((category) => (
              <IonChip key={category} className={styles.chip}>
                {category}
              </IonChip>
            ))}
          </div>

          <OsmMap
            className={styles.map}
            center={[selected.lat, selected.lng]}
            zoom={MAP_INITIAL_ZOOM}
            markers={mapDestinations}
            onPlacesLoad={(loaded) => setPlace((current) => current ?? loaded[0] ?? null)}
            onPlaceSelect={setPlace}
          />

          <p className={styles.legend}>
            {mapDestinations.map((destination, index) => (
              <span key={destination.id}>
                {index > 0 && ' · '}
                <button
                  type="button"
                  className={`${styles.destination} ${destination.id === selected.id ? styles.active : ''}`}
                  aria-pressed={destination.id === selected.id}
                  onClick={() => setSelected(destination)}
                >
                  {destination.name}
                </button>
              </span>
            ))}
          </p>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Explora comercios y experiencias</h2>
            <article className={styles.business}>
              <span className={styles.thumb} aria-hidden="true">
                {business.thumbLabel}
              </span>
              <div>
                <h3 className={styles.businessName}>{business.name}</h3>
                <p className={styles.businessMeta}>{business.meta}</p>
                <p className={styles.businessPrice}>{business.price}</p>
              </div>
            </article>
            <IonButton expand="block" color="primary" className={styles.cta} onClick={openBusiness}>
              Ver ficha del comercio
            </IonButton>
          </section>
        </div>
      </IonContent>
    </IonPage>
  );
}
