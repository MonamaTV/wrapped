import { useCallback, useEffect, useRef, useState } from 'react';
import { createSession, sampleSession, type Session } from './app/session';
import { runImport } from './lib/runImport';
import { deleteEverything, loadSession, saveSession } from './lib/storage';
import { Dialog } from './components/ui';
import { DesktopScreen, GetFileScreen, MainScreen, WaitingScreen } from './screens/Intro';
import { ImportScreen, WrongFileScreen, type WrongFileReason } from './screens/Import';
import { CheckScreen } from './screens/Check';
import { CardsScreen } from './screens/Cards';
import { ShareScreen } from './screens/Share';
import { OverviewScreen } from './screens/Overview';

export type Screen = 'main' | 'getfile' | 'waiting' | 'import' | 'wrongfile' | 'check' | 'cards' | 'share' | 'overview';

const NEEDS_SESSION: Screen[] = ['check', 'cards', 'share', 'overview'];
const OUTSIDE: Screen[] = ['main', 'getfile', 'waiting', 'import', 'wrongfile'];

function useWide() {
  const q = '(min-width: 900px) and (hover: hover)';
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

export function App() {
  const [screen, setScreen] = useState<Screen>('main');
  const [session, setSession] = useState<Session | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [progress, setProgress] = useState<{ fraction: number; stage: string }>();
  const [wrong, setWrong] = useState<WrongFileReason>({ code: 'lost', opened: [] });
  const [showPlaces, setShowPlaces] = useState(false);
  const [pending, setPending] = useState<Screen | null>(null);
  const [notice, setNotice] = useState<string>();
  const [keepStatus, setKeepStatus] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const wide = useWide();
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  /** True when leaving would throw away trips the person hasn't kept. */
  const unsaved = (s: Session | null) => !!s && !s.sample && !s.kept;

  const show = useCallback((next: Screen, replace = false) => {
    if (replace) history.replaceState({ screen: next }, '');
    else history.pushState({ screen: next }, '');
    setScreen(next);
    window.scrollTo(0, 0);
  }, []);

  const leaveSession = useCallback(
    (to: Screen) => {
      setSession(null);
      setShowPlaces(false);
      setCardIndex(0);
      show(to, true);
    },
    [show],
  );

  /** Navigation with the discard check: leaving the cards area without keeping data asks first. */
  const go = useCallback(
    (to: Screen) => {
      const s = sessionRef.current;
      if (s && NEEDS_SESSION.includes(screenRef.current) && OUTSIDE.includes(to)) {
        if (unsaved(s)) {
          setPending(to);
          return;
        }
        if (s.sample) {
          leaveSession(to);
          return;
        }
      }
      show(to);
    },
    [show, leaveSession],
  );

  // Phone back button and browser history. The URL never changes and never carries data.
  useEffect(() => {
    history.replaceState({ screen: 'main' }, '');
    const onPop = (e: PopStateEvent) => {
      const to = ((e.state as { screen?: Screen } | null)?.screen ?? 'main') as Screen;
      const s = sessionRef.current;
      const from = screenRef.current;
      if (s && NEEDS_SESSION.includes(from) && OUTSIDE.includes(to)) {
        if (unsaved(s)) {
          history.pushState({ screen: from }, '');
          setPending(to);
          return;
        }
        if (s.sample) setSession(null);
      }
      if (NEEDS_SESSION.includes(to) && !s) {
        setScreen('main');
        return;
      }
      setScreen(to);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Closing the tab with unkept trips asks first.
  useEffect(() => {
    if (!unsaved(session)) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [session]);

  // Trips kept on this phone from an earlier visit.
  useEffect(() => {
    loadSession().then((k) => {
      if (!k || sessionRef.current) return;
      setSession(createSession(k.data, { names: k.names, year: k.year, kept: true }));
      show('overview', true);
    });
  }, [show]);

  // Save while keeping is on.
  useEffect(() => {
    if (session?.kept && !session.sample) {
      saveSession({ data: session.data, names: session.names, year: session.year, savedAt: Date.now() })
        .then(() => setKeepStatus('On: your trips stay on this phone until you delete them.'))
        .catch(() => setKeepStatus('This browser wouldn’t store your trips.'));
    }
  }, [session]);

  const onFiles = async (files: File[]) => {
    if (screenRef.current !== 'import') show('import');
    setNotice(undefined);
    setProgress({ fraction: 0, stage: 'opening' });
    const result = await runImport(files, (fraction, stage) => setProgress({ fraction, stage }));
    setProgress(undefined);
    if (result.ok) {
      setSession(createSession(result.data));
      setCardIndex(0);
      setShowPlaces(false);
      show('check');
    } else {
      setWrong(result.error);
      show('wrongfile');
    }
  };

  const startSample = () => {
    setSession(sampleSession());
    setCardIndex(0);
    setShowPlaces(false);
    show('cards');
  };

  const setKeep = async (on: boolean) => {
    if (!session) return;
    if (on) {
      setKeepStatus('Saving…');
      setSession({ ...session, kept: true });
    } else {
      await deleteEverything();
      setSession({ ...session, kept: false });
      setKeepStatus('Off: nothing is stored on this phone.');
    }
  };

  const deleteAll = async () => {
    setConfirmDelete(false);
    const ok = await deleteEverything();
    leaveSession('main');
    setNotice(ok ? 'Done. Your trips are deleted from this phone.' : 'Your trips are cleared from this page. Close the tab to finish.');
  };

  let view: React.ReactNode;
  const s = session;
  if (NEEDS_SESSION.includes(screen) && !s) view = null;
  switch (screen) {
    case 'main':
      view = wide ? (
        <DesktopScreen go={go} onSample={startSample} onFiles={onFiles} notice={notice} />
      ) : (
        <MainScreen go={go} onSample={startSample} notice={notice} />
      );
      break;
    case 'getfile':
      view = <GetFileScreen back={() => history.back()} go={go} />;
      break;
    case 'waiting':
      view = <WaitingScreen back={() => history.back()} go={go} />;
      break;
    case 'import':
      view = (
        <ImportScreen
          back={() => (progress ? undefined : history.back())}
          onFiles={onFiles}
          progress={progress}
          onLost={() => {
            setWrong({ code: 'lost', opened: [] });
            go('wrongfile');
          }}
        />
      );
      break;
    case 'wrongfile':
      view = <WrongFileScreen reason={wrong} back={() => history.back()} retry={() => go('import')} steps={() => go('getfile')} />;
      break;
    case 'check':
      if (s)
        view = (
          <CheckScreen
            session={s}
            back={() => go('import')}
            setYear={(year) => setSession({ ...s, year })}
            setName={(id, name) => setSession({ ...s, names: { ...s.names, [id]: name } })}
            start={() => {
              setCardIndex(0);
              go('cards');
            }}
          />
        );
      break;
    case 'cards':
      if (s)
        view = (
          <CardsScreen
            session={s}
            index={cardIndex}
            setIndex={setCardIndex}
            showPlaces={showPlaces}
            onClose={() => go('overview')}
            onBeforeFirst={() => go(s.sample ? 'main' : 'check')}
            onAfterLast={() => go('share')}
          />
        );
      break;
    case 'share':
      if (s) view = <ShareScreen session={s} back={() => go('cards')} showPlaces={showPlaces} setShowPlaces={setShowPlaces} toOverview={() => go('overview')} />;
      break;
    case 'overview':
      if (s)
        view = (
          <OverviewScreen
            session={s}
            back={() => go('cards')}
            replay={() => {
              setCardIndex(0);
              go('cards');
            }}
            setKeep={setKeep}
            onDelete={() => (s.sample ? leaveSession('main') : setConfirmDelete(true))}
            keepStatus={keepStatus}
          />
        );
      break;
  }

  return (
    <>
      {view}
      {pending && (
        <Dialog
          title="Leave without keeping your trips?"
          onCancel={() => setPending(null)}
          actions={
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (s) setSession({ ...s, kept: true });
                  setKeepStatus('On: your trips stay on this phone until you delete them.');
                  const to = pending;
                  setPending(null);
                  show(to);
                }}
              >
                Keep them on this phone
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const to = pending;
                  setPending(null);
                  leaveSession(to);
                }}
              >
                Leave and discard
              </button>
              <button type="button" className="btn btn-link" onClick={() => setPending(null)}>
                Stay here
              </button>
            </>
          }
        >
          Your trips aren’t stored anywhere. If you leave, you’ll need to add your file again.
        </Dialog>
      )}
      {confirmDelete && (
        <Dialog
          title="Delete your trips from this phone?"
          onCancel={() => setConfirmDelete(false)}
          actions={
            <>
              <button type="button" className="btn btn-primary" style={{ background: '#C4261D' }} onClick={deleteAll}>
                Delete everything
              </button>
              <button type="button" className="btn btn-link" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
            </>
          }
        >
          This removes your trips and stop names. Your file from Uber isn’t touched.
        </Dialog>
      )}
    </>
  );
}
