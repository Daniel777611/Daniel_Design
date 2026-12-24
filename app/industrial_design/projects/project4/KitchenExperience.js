'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import styles from './KitchenExperience.module.css';

const source = '/projects/industrial_design/project4/experience';
const roomUrl = source + '/index.html?v=10';

export default function KitchenExperience() {
  const [active, setActive] = useState(false);
  const dialog = useRef(null);
  const frame = useRef(null);
  const entry = useRef(null);
  const warmed = useRef(false);

  function warmRoom() {
    if (warmed.current || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType)) return;
    warmed.current = true;
    // Keep 3D off the research page's critical path. Warm the browser cache
    // only once someone points at or tabs to the entrance.
    for (const href of [
      roomUrl,
      source + '/island.glb?v=6',
      source + '/room-1.bin.gz',
      source + '/garden.webp',
      '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.core.js',
      '/projects/ux_design/xplow/demo/fieldwork/vendor/three/three.module.js',
    ]) {
      const hint = document.createElement('link');
      hint.rel = 'prefetch';
      hint.href = href;
      hint.onload = hint.onerror = () => hint.remove();
      document.head.append(hint);
    }
  }

  useEffect(() => {
    if (!active) return;
    const overlay = dialog.current;
    const room = frame.current;
    const previous = document.documentElement.style.overflow;
    const exit = (event) => {
      if (
        event.source === room.contentWindow &&
        event.origin === location.origin &&
        event.data?.type === 'fridgeisland-exit'
      )
        setActive(false);
    };
    window.addEventListener('message', exit);
    document.documentElement.style.overflow = 'hidden';
    overlay.showModal();
    room.focus({ preventScroll: true });
    const trigger = entry.current;
    return () => {
      window.removeEventListener('message', exit);
      document.documentElement.style.overflow = previous;
      if (overlay.open) overlay.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [active]);

  return (
    <section
      id="kitchen-experience"
      className={styles.experience}
      aria-label="FridgeIsland virtual kitchen"
    >
      <button
        type="button"
        ref={entry}
        onPointerEnter={e => { if (e.pointerType === 'mouse') warmRoom(); }}
        onFocus={e => { if (e.target.matches(':focus-visible')) warmRoom(); }}
        onClick={() => setActive(true)}
        className={styles.launch}
        aria-label="Enter kitchen"
        aria-haspopup="dialog"
      >
        <Image src={source + '/preview.webp?v=5'} alt="" width={1920} height={1080} unoptimized />
        <span className={styles.copy}>
          <span className={styles.eyebrow}>FRIDGEISLAND &nbsp; / &nbsp; 3D WALKTHROUGH</span>
          <span className={styles.title}>Step into the kitchen</span>
          <span className={styles.detail}>
            Stock the fridge on one side. Take out ingredients on the other.
          </span>
          <span className={styles.cta}>
            Enter kitchen <span aria-hidden="true">↗</span>
          </span>
        </span>
      </button>
      {active && (
        <dialog
          ref={dialog}
          className={styles.overlay}
          aria-label="FridgeIsland kitchen"
          onCancel={() => setActive(false)}
        >
          <iframe
            ref={frame}
            src={roomUrl}
            allow="xr-spatial-tracking; fullscreen"
            title="Explore FridgeIsland in first person"
            allowFullScreen
            onLoad={() => frame.current?.contentWindow?.focus()}
          />
        </dialog>
      )}
    </section>
  );
}
