"use client";

import { useContext } from "react";
import Button from "@mui/material/Button";
import { useT } from "@/i18n/client";
import { TourContext } from "./TourProvider";

interface TourButtonProps {
  size?: "small" | "medium";
  /** Called first, e.g. to close the menu the button is in. */
  onStart?: () => void;
}

/** Starts the guided tour again. */
export default function TourButton({ size, onStart }: TourButtonProps) {
  const { tour } = useT();
  const { userId, restart } = useContext(TourContext);
  return (
    <Button
      variant="outlined"
      size={size}
      disabled={userId === null}
      onClick={() => {
        onStart?.();
        restart();
      }}
    >
      {tour.start}
    </Button>
  );
}
