import { useMemo, useState } from 'react';
import { IonButton, IonContent, IonIcon, IonPage, IonSearchbar } from '@ionic/react';
import { chevronDown, locationOutline, moonOutline, sunnyOutline } from 'ionicons/icons';
import { useTheme } from '../../hooks/use-theme';
import { recommendedPlaces, trendingPlaces } from '../../data/places';
import PlaceCard from '../../components/place-card/place-card';
import BrandLogo from '../../components/brand-logo/brand-logo';
import { HeroArt } from '../../components/scene-illustrations/scene-illustrations';
import styles from './home.module.css';

const CITY = 'Cancún';
const places = [...trendingPlaces, ...recommendedPlaces];
const filters = ['Categoría', 'Zona', 'Presupuesto'];

function normalize(value: string) {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export default function HomePage() {
  const [query, setQuery] = useState('');
  const { isDark, toggleTheme } = useTheme();

  const visiblePlaces = useMemo(() => {
    const term = normalize(query.trim());
    if (!term) return places;
    return places.filter((place) => normalize(`${place.name} ${place.category} ${place.tags}`).includes(term));
  }, [query]);

  return (
    <IonPage>
      <IonContent fullscreen className={styles.content}>
        <div className={styles.page}>
          <header className={styles.header}>
            <div className={styles.brand}>
              <BrandLogo className={styles.logoMark} />
              <span className={styles.brandName}>QuePlan!</span>
            </div>
            <div className={styles.headerActions}>
              <button type="button" className={styles.location}>
                <IonIcon icon={locationOutline} className={styles.locationIcon} aria-hidden="true" />
                {CITY}, Q. Roo
              </button>
              <button
                type="button"
                className={styles.themeToggle}
                onClick={toggleTheme}
                aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}
              >
                <IonIcon icon={isDark ? sunnyOutline : moonOutline} aria-hidden="true" />
              </button>
            </div>
          </header>

          <section className={styles.hero}>
            <HeroArt className={styles.heroArt} />
            <div className={styles.heroContent}>
              <p className={styles.heroEyebrow}>Descubre</p>
              <h1 className={styles.heroTitle}>{CITY}</h1>
              <p className={styles.heroSubtitle}>Más que lugares, buenos planes.</p>
            </div>
          </section>

          <div className={styles.searchWrap}>
            <IonSearchbar
              className={styles.search}
              value={query}
              placeholder={`Busca un lugar en ${CITY}`}
              onIonInput={(event) => setQuery(event.detail.value ?? '')}
            />
          </div>

          <div className={styles.filters}>
            {filters.map((filter) => (
              <button key={filter} type="button" className={styles.filter}>
                {filter}
                <IonIcon icon={chevronDown} className={styles.filterIcon} aria-hidden="true" />
              </button>
            ))}
          </div>

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Lugares para descubrir</h2>
              <IonButton fill="clear" size="small" className={styles.seeAll}>
                Ver todos ›
              </IonButton>
            </div>
            {visiblePlaces.length > 0 ? (
              <div className={styles.list}>
                {visiblePlaces.map((place) => (
                  <PlaceCard key={place.id} place={place} preview />
                ))}
              </div>
            ) : (
              <p className={styles.empty}>No encontramos lugares para «{query}».</p>
            )}
          </section>
        </div>
      </IonContent>
    </IonPage>
  );
}
