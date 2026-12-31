"use client";

import { useSyncExternalStore } from "react";
import Image from "next/image";
import { APP_NAME } from "@/lib/appName";
import styles from "./Splash.module.css";

const subscribeNothing = () => () => {};

/**
 * Logo and name until the app runs in the browser. Only for Live, whose static page is empty until then: the server
 * sends the other pages with their content, which a splash would only hide (for seconds on a slow phone). Coming from
 * another page, the app is running already and nothing shows.
 */
export default function Splash() {
  // false in the page's HTML and while hydrating, true once running in the browser
  const running = useSyncExternalStore(subscribeNothing, () => true, () => false);

  return (
    <div className={running ? `${styles.splash} ${styles.done}` : styles.splash} aria-hidden="true">
      <Image src="/icon-192.png" alt="" width={96} height={96} priority className={styles.logo} />
      <span className={styles.name}>{APP_NAME}</span>
    </div>
  );
}
