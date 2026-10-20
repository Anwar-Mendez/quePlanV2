import { useState } from 'react';
import { IonButton, IonContent, IonIcon, IonPage, IonSearchbar } from '@ionic/react';
import { locate } from 'ionicons/icons';
import LocationSelector from '../../components/location-selector/location-selector';
import FilterChips from '../../components/filter-chips/filter-chips';
import SectionHeader from '../../components/section-header/section-header';
import PlaceCard from '../../components/place-card/place-card';
import { filterOptions, recommendedPlaces, trendingPlaces } from '../../data/places';
import styles from './home.module.css';

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(filterOptions[0]);

  return (
    <IonPage>
      <IonContent fullscreen>
        <header className={styles.topbar}>
          <span className={styles.logo}>queplan.</span>
          <LocationSelector />
        </header>

        <section className={styles.hero}>
          <h1 className={styles.title}>Tu próximo lugar favorito te espera.</h1>
          <p className={styles.subtitle}>Explora rincones auténticos cerca de ti.</p>
        </section>

        <div className={styles.search}>
          <IonSearchbar
            className={styles.searchbar}
            value={query}
            placeholder="¿Qué se te antoja descubrir?"
            onIonInput={(event) => setQuery(event.detail.value ?? '')}
          />
          <IonButton fill="clear" className={styles.locate} aria-label="Usar mi ubicación">
            <IonIcon slot="icon-only" icon={locate} />
          </IonButton>
        </div>

        <FilterChips options={filterOptions} selected={filter} onChange={setFilter} />

        <section className={styles.section}>
          <SectionHeader title="Lugares en tendencia" />
          <div className={styles.carousel}>
            {trendingPlaces.map((place) => (
              <PlaceCard key={place.id} place={place} />
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <SectionHeader title="Recomendados para ti" />
          <div className={styles.list}>
            {recommendedPlaces.map((place) => (
              <PlaceCard key={place.id} place={place} variant="compact" />
            ))}
          </div>
        </section>
      </IonContent>
    </IonPage>
  );
}
