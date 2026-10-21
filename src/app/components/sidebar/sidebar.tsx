import { IonIcon, IonItem, IonLabel, IonList } from '@ionic/react';
import { heartOutline, homeOutline, mapOutline, personOutline } from 'ionicons/icons';
import { useLocation } from 'react-router-dom';
import ThemeToggle from '../theme-toggle/theme-toggle';
import { useTheme } from '../../hooks/use-theme';
import styles from './sidebar.module.css';

const links = [
  { href: '/home', label: 'Inicio', icon: homeOutline },
  { href: '/map', label: 'Mapa', icon: mapOutline },
  { href: '/saved', label: 'Guardados', icon: heartOutline },
  { href: '/profile', label: 'Perfil', icon: personOutline },
];

/** El detalle de un lugar pertenece a Inicio. */
function isActive(pathname: string, href: string) {
  return pathname.startsWith(href) || (href === '/home' && pathname.startsWith('/places/'));
}

/** Navegación lateral para viewports anchos (reemplaza la barra de tabs). */
export default function Sidebar() {
  const { pathname } = useLocation();
  const { isDark } = useTheme();

  return (
    <nav className={styles.sidebar}>
      <span className={styles.logo}>queplan.</span>
      <p className={styles.section}>DESCUBRE</p>
      <IonList lines="none" className={styles.list}>
        {links.map(({ href, label, icon }) => (
          <IonItem
            key={href}
            routerLink={href}
            routerDirection="none"
            detail={false}
            className={`${styles.item} ${isActive(pathname, href) ? styles.active : ''}`}
          >
            <IonIcon icon={icon} slot="start" aria-hidden="true" />
            <IonLabel>{label}</IonLabel>
          </IonItem>
        ))}
      </IonList>
      <div className={styles.account}>
        <span className={styles.accountName}>
          <IonIcon icon={personOutline} aria-hidden="true" />
          Explorador
        </span>
        <span className={styles.accountHint}>Preferencias y perfil</span>
        <div className={styles.themeRow}>
          <span className={styles.accountHint}>{isDark ? 'Modo oscuro' : 'Modo claro'}</span>
          <ThemeToggle />
        </div>
      </div>
    </nav>
  );
}
