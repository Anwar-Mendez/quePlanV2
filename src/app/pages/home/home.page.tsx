import { useState } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import ThemeToggle from '../../components/theme-toggle/theme-toggle';
import LocationSelector from '../../components/location-selector/location-selector';
import SearchField from '../../components/search-field/search-field';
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
        {/* Móvil */}
        <header className={`${styles.topbar} ${styles.mobileOnly}`}>
          <span className={styles.logo}>queplan.</span>
          <div className={styles.actions}>
            <LocationSelector />
            <ThemeToggle />
          </div>
        </header>

        {/* Viewport ancho */}
        <header className={`${styles.desktopHeader} ${styles.desktopOnly}`}>
          <div>
            <h1 className={styles.desktopTitle}>Explora lugares increíbles</h1>
            <p className={styles.desktopLocation}>Cancún, Quintana Roo • Ubicación activa</p>
          </div>
          <div className={styles.actions}>
            <SearchField
              className={styles.desktopSearch}
              value={query}
              placeholder="Buscar lugares..."
              onChange={setQuery}
            />
            <ThemeToggle />
          </div>
        </header>

        <div className={styles.body}>
          <section className={styles.hero}>
            <h1 className={`${styles.title} ${styles.mobileOnly}`}>Tu próximo lugar favorito te espera.</h1>
            <h2 className={`${styles.heroTitle} ${styles.desktopOnly}`}>¿Qué quieres descubrir hoy?</h2>
            <p className={`${styles.subtitle} ${styles.mobileOnly}`}>Explora rincones auténticos cerca de ti.</p>
            <p className={`${styles.subtitle} ${styles.desktopOnly}`}>Un plan auténtico siempre está cerca de ti.</p>
          </section>

          <SearchField
            className={`${styles.mobileSearch} ${styles.mobileOnly}`}
            value={query}
            placeholder="¿Qué se te antoja descubrir?"
            onChange={setQuery}
            showLocate
          />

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
        </div>
      </IonContent>
    </IonPage>
  );
}
