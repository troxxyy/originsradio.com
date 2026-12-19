"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPlayerAnalysis } from "./player-analysis";

const AudioVisualizerContext = createContext<ReturnType<typeof createPlayerAnalysis> | null>(null);

function useAnalysisStore() {
  const store = useContext(AudioVisualizerContext);
  if (!store) throw new Error("Missing AudioVisualizerProvider");
  return store;
}

// The player supplies an element without subscribing to the analyser.
export function useRegisterPlayerAudio() {
  return useAnalysisStore().attach;
}

export function useAudioVisualizer() {
  const store = useAnalysisStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

export function AudioVisualizerProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createPlayerAnalysis);
  return <AudioVisualizerContext.Provider value={store}>{children}</AudioVisualizerContext.Provider>;
}
