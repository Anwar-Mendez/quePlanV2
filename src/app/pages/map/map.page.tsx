import { useState } from 'react';
import { IonButton, IonChip, IonContent, IonPage, useIonRouter } from '@ionic/react';
import OsmMap from '../../components/osm-map/osm-map';
import { MAP_INITIAL_ZOOM, featuredBusiness, mapCategories, mapDestinations } from '../../data/map';
import styles from './map.module.css';
import BrandLogo from '../../components/brand-logo/brand-logo';

export default function MapPage() {
  const [selected, setSelected] = useState(mapDestinations[0]);
  const router = useIonRouter();

  const openBusiness = () => router.push(`/places/${featuredBusiness.placeId}`, 'forward');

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
                {featuredBusiness.thumbLabel}
              </span>
              <div>
                <h3 className={styles.businessName}>{featuredBusiness.name}</h3>
                <p className={styles.businessMeta}>{featuredBusiness.meta}</p>
                <p className={styles.businessPrice}>{featuredBusiness.price}</p>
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
