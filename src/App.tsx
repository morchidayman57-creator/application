import { useEffect, type ReactNode } from 'react';
import { TabBar, type Tab } from './components/TabBar';
import { Toasts } from './components/Toast';
import { UpdateBanner } from './components/UpdateBanner';
import { StoreProvider, useStore } from './data/store';
import { isSubjectId } from './domain/subjects';
import { useTheme } from './platform/theme';
import { usePlace, useScrollMemory, type Place } from './router';
import { CardPage, NewCardPage } from './screens/CardEditor';
import { ChapterPage, CoursePage } from './screens/Chapter';
import { CreateScreen } from './screens/Create';
import { Home } from './screens/Home';
import { Pick, Review } from './screens/Review';
import { SessionScreen } from './screens/Session';
import { BackupScreen, HelpScreen, SettingsScreen } from './screens/Settings';
import { ExamPage, Missing, SubjectPage, Subjects } from './screens/Subjects';

interface Route {
  screen: ReactNode;
  /** Onglet allumé en bas. Sans onglet, l'écran occupe toute la hauteur. */
  tab?: Tab;
}

function routeFor(place: Place): Route {
  const [first, second, third, fourth] = place.segments;
  switch (first) {
    case undefined:
      return { screen: <Home />, tab: 'accueil' };
    case 'reviser':
      return second === 'jour'
        ? { screen: <SessionScreen key="jour" kind="jour" place={place} /> }
        : { screen: <Review />, tab: 'reviser' };
    case 'entrainement':
    case 'qcm':
      return second === 'seance'
        ? { screen: <SessionScreen key={`${first}?${place.query}`} kind={first} place={place} /> }
        : { screen: <Pick key={first} kind={first} place={place} /> };
    case 'matieres':
      if (second === undefined) return { screen: <Subjects />, tab: 'matieres' };
      if (!isSubjectId(second)) break;
      return third === 'controle'
        ? { screen: <ExamPage key={second} id={second} /> }
        : { screen: <SubjectPage key={second} id={second} /> };
    case 'chapitres':
      if (!second) break;
      return third === 'nouvelle'
        ? { screen: <NewCardPage chapterId={second} type={fourth} /> }
        : { screen: <ChapterPage key={second} id={second} /> };
    case 'fiches':
      if (!second) break;
      return { screen: <CardPage id={second} /> };
    case 'cours':
      if (!second) break;
      return { screen: <CoursePage key={second} id={second} /> };
    case 'creer':
      return { screen: <CreateScreen place={place} /> };
    case 'reglages':
      if (second === 'sauvegarde') return { screen: <BackupScreen /> };
      if (second === 'aide') return { screen: <HelpScreen /> };
      return { screen: <SettingsScreen />, tab: 'reglages' };
  }
  return { screen: <Missing what="Écran introuvable" /> };
}

function Screens() {
  const { settings } = useStore();
  const place = usePlace();
  const { screen, tab } = routeFor(place);
  useTheme(settings.theme);
  useScrollMemory(place);

  // La barre d'onglets et les messages se placent différemment selon l'écran.
  useEffect(() => {
    document.body.classList.toggle('with-tabs', tab !== undefined);
  }, [tab]);

  return (
    <>
      {screen}
      <UpdateBanner visible={tab !== undefined} />
      {tab && <TabBar active={tab} path={place.path} />}
      <Toasts />
    </>
  );
}

export function App() {
  return (
    <StoreProvider>
      <Screens />
    </StoreProvider>
  );
}
