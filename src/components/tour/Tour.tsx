"use client";

import { useContext, useEffect, useEffectEvent } from "react";
import type { TourName } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import { runTour } from "./runTour";
import { TourContext } from "./TourProvider";
import "driver.js/dist/driver.css";
import "./tour.css";

interface TourProps {
  name: TourName;
  /** The tour is over, still within the tap that ended it. */
  onEnd?: () => void;
}

/** The guided tour of a page, the first time the person opens it. */
export default function Tour({ name, onEnd }: TourProps) {
  const { tour, common } = useT();
  const { userId, restarts } = useContext(TourContext);
  const ended = useEffectEvent(() => onEnd?.());
  useEffect(() => {
    if (userId === null) return;
    return runTour({ userId, name, texts: tour, back: common.back, onEnd: () => ended() });
  }, [userId, name, tour, common.back, restarts]);
  return null;
}
