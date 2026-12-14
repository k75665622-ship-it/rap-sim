import { useSyncExternalStore } from 'react';
import { useGameStore } from '../store/gameStore';
import { hudStore } from './input';
import { Decorator } from '../components/money/Decorator';

/** The Decorate screen, opened from the spot inside your house. */
export function HomeDecor() {
  const id = useSyncExternalStore(hudStore.subscribe, () => hudStore.get().decorating);
  const p = useGameStore((s) => (s.devProjects ?? []).find((d) => d.id === id));
  if (!id || !p) return null;
  return <Decorator project={p} onClose={() => hudStore.set({ decorating: null })} />;
}
