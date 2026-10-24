import { useState } from 'react';
import { IonButton, IonContent, IonIcon, IonPage, useIonRouter, useIonViewWillEnter } from '@ionic/react';
import { sparkles } from 'ionicons/icons';
import BrandLogo from '../../components/brand-logo/brand-logo';
import { budgets, companions, intentions, profiles } from '../../data/plan-options';
import { loadPlanPreferences, savePlanPreferences, type PlanPreferences } from '../../services/plan-preferences.service';
import styles from './my-profile.module.css';

const defaultPreferences: PlanPreferences = {
  profile: profiles[0],
  companion: companions[1].label,
  intention: intentions[0].label,
  budget: budgets[0],
};

/** Hojas decorativas de la esquina superior (solo colores de ilustración). */
function LeavesDecoration() {
  return (
    <svg className={styles.leaves} viewBox="0 0 120 100" aria-hidden="true">
      <path className={styles.leafDark} d="M120 8Q70 6 30 30q48-12 90-8Z" />
      <path className={styles.leafMid} d="M120 30Q80 30 44 58q42-16 76-14Z" />
      <path className={styles.leafLight} d="M120 0Q96 30 92 70q14-36 28-52Z" />
      <path className={styles.leafPale} d="M110 50Q90 70 84 98q16-26 36-36Z" />
    </svg>
  );
}

export default function MyProfilePage() {
  const router = useIonRouter();
  const [profile, setProfile] = useState(defaultPreferences.profile);
  const [companion, setCompanion] = useState(defaultPreferences.companion);
  const [intention, setIntention] = useState(defaultPreferences.intention);
  const [budget, setBudget] = useState(defaultPreferences.budget);

  // Ionic cachea la página: se recargan las preferencias guardadas cada vez que se entra.
  useIonViewWillEnter(() => {
    const saved = loadPlanPreferences() ?? defaultPreferences;
    setProfile(saved.profile);
    setCompanion(saved.companion);
    setIntention(saved.intention);
    setBudget(saved.budget);
  });

  const discoverPlan = () => {
    savePlanPreferences({ profile, companion, intention, budget });
    router.push('/plan', 'forward');
  };

  return (
    <IonPage>
      <IonContent fullscreen className={styles.content}>
        <div className={styles.page}>
          <LeavesDecoration />

          <header className={styles.brand}>
            <BrandLogo className={styles.logoMark} />
            <span className={styles.brandName}>QuePlan!</span>
          </header>

          <section className={styles.intro}>
            <h1 className={styles.title}>
              ¿Qué plan
              <span className={styles.titleAccent}>tienes hoy?</span>
            </h1>
            <p className={styles.subtitle}>Cuéntanos lo esencial para elegir mejor.</p>
          </section>

          <section className={styles.group}>
            <h2 className={styles.groupLabel}>Tu perfil</h2>
            <div className={styles.pills}>
              {profiles.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={option === profile}
                  className={`${styles.pill} ${option === profile ? styles.pillSelected : ''}`}
                  onClick={() => setProfile(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>

          <section className={styles.group}>
            <h2 className={styles.groupLabel}>¿Con quién vas?</h2>
            <div className={styles.companions}>
              {companions.map(({ label, icon }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={label === companion}
                  className={`${styles.choice} ${label === companion ? styles.choiceSelected : ''}`}
                  onClick={() => setCompanion(label)}
                >
                  <IonIcon icon={icon} className={styles.choiceIcon} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className={styles.group}>
            <h2 className={styles.groupLabel}>¿Qué te gustaría hacer?</h2>
            <div className={styles.intentions}>
              {intentions.map(({ label, icon }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={label === intention}
                  className={`${styles.choice} ${styles.intention} ${label === intention ? styles.intentionSelected : ''}`}
                  onClick={() => setIntention(label)}
                >
                  <IonIcon icon={icon} className={styles.choiceIcon} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className={styles.group}>
            <h2 className={styles.groupLabel}>Presupuesto por persona</h2>
            <div className={styles.pills}>
              {budgets.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={option === budget}
                  className={`${styles.pill} ${option === budget ? styles.pillSelected : ''}`}
                  onClick={() => setBudget(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>

          <IonButton expand="block" className={styles.cta} onClick={discoverPlan}>
            Descubrir mi plan
            <IonIcon icon={sparkles} slot="end" aria-hidden="true" />
          </IonButton>
          <p className={styles.note}>GPS opcional · Sin iniciar sesión</p>
        </div>
      </IonContent>
    </IonPage>
  );
}
