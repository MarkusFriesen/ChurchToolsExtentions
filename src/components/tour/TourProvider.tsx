"use client";

import { createContext, useCallback, useMemo, useState, type ReactNode } from "react";
import { resetTour } from "@/lib/client/tour";

interface TourContextValue {
  /** Whose tour it is; null while that is not known: no tour then. */
  userId: number | null;
  /** Goes up when the tour is started again. */
  restarts: number;
  restart: () => void;
}

export const TourContext = createContext<TourContextValue>({ userId: null, restarts: 0, restart: () => {} });

/** Says whose guided tour the page shows, and starts it again on request: here at once, elsewhere when opened. */
export default function TourProvider({ userId, children }: { userId: number | null; children: ReactNode }) {
  const [restarts, setRestarts] = useState(0);
  const restart = useCallback(() => {
    if (userId !== null) void resetTour(userId).then(() => setRestarts((n) => n + 1));
  }, [userId]);
  const value = useMemo(() => ({ userId, restarts, restart }), [userId, restarts, restart]);
  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}
