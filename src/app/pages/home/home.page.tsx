import { useMemo, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { IonButton, IonContent, IonIcon, IonPage, IonSearchbar, useIonRouter } from '@ionic/react';
import { chevronDown, heart, heartOutline, locationOutline, moonOutline, sunnyOutline } from 'ionicons/icons';
import { useTheme } from '../../hooks/use-theme';
import { recommendedPlaces, trendingPlaces } from '../../data/places';
import type { PlaceCatalog } from '../../types/place';
import BrandLogo from '../../components/brand-logo/brand-logo';
import { HeroArt, PlaceArt } from '../../components/scene-illustrations/scene-illustrations';
import styles from './home.module.css';

const CITY = 'Cancún';
const places = [...trendingPlaces, ...recommendedPlaces];
const filters = ['Categoría', 'Zona', 'Presupuesto'];

function normalize(value: string) {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function HomePlaceCard({ place }: { place: PlaceCatalog }) {
  const [isFavorite, setIsFavorite] = useState(false);
  const router = useIonRouter();

  const openDetail = () => router.push(`/places/${place.id}`, 'forward');
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openDetail();
    }
  };
  const toggleFavorite = (event: MouseEvent) => {
    event.stopPropagation();
    setIsFavorite((value) => !value);
  };

  return (
    <article className={styles.card} role="link" tabIndex={0} onClick={openDetail} onKeyDown={handleKeyDown}>
      <div className={styles.cardMedia}>
        <PlaceArt className={styles.cardImage} />
        <span className={styles.badge}>{place.chips[0]}</span>
        <button
          type="button"
          className={styles.favorite}
          aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar'}
          onClick={toggleFavorite}
        >
          <IonIcon icon={isFavorite ? heart : heartOutline} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.cardBody}>
        <h3 className={styles.cardName}>{place.name}</h3>
        <div className={styles.cardFooter}>
          <span className={styles.cardMeta}>{place.category} · {CITY}</span>
          <span className={styles.cardLink}>Ver ficha →</span>
        </div>
      </div>
    </article>
  );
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
                  <HomePlaceCard key={place.id} place={place} />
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
