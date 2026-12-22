import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { LeavingContext } from './stageLight';

/** How long a scene takes to leave; the next one starts coming in just before it is gone. */
const LEAVE_MS = 420;

interface Scene {
  key: string;
  node: ReactNode;
}

function LeavingScene({ scene, onGone }: { scene: Scene; onGone: (key: string) => void }) {
  const { key } = scene;
  useEffect(() => {
    const timer = setTimeout(() => onGone(key), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [key, onGone]);
  return null;
}

/**
 * Shows one scene at a time. When `sceneKey` changes, the old scene stays just as it was long
 * enough to leave while the new one comes in; while it doesn't, the scene simply updates.
 */
export function SceneSwitch({ sceneKey, children }: { sceneKey: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  // A scene can hold a switch of its own, which leaves along with it.
  const allLeaving = useContext(LeavingContext);
  const [current, setCurrent] = useState<Scene>({ key: sceneKey, node: children });
  const [leaving, setLeaving] = useState<Scene[]>([]);

  if (current.key !== sceneKey) {
    // Going straight back to a scene that is still leaving brings that one back.
    const others = leaving.filter((scene) => scene.key !== sceneKey);
    setLeaving(reduced ? [] : [...others, current]);
    setCurrent({ key: sceneKey, node: children });
  } else if (current.node !== children) {
    setCurrent({ key: sceneKey, node: children });
  }

  const [remove] = useState(
    () => (key: string) => setLeaving((scenes) => scenes.filter((scene) => scene.key !== key)),
  );

  return (
    <>
      {[...leaving, current].map((scene) => (
        <div
          key={scene.key}
          className="scene-slot"
          data-leaving={scene === current ? undefined : ''}
          inert={scene !== current}
        >
          <LeavingContext.Provider value={allLeaving || scene !== current}>{scene.node}</LeavingContext.Provider>
        </div>
      ))}
      {leaving.map((scene) => (
        <LeavingScene key={scene.key} scene={scene} onGone={remove} />
      ))}
    </>
  );
}
