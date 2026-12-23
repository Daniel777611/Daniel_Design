'use client';

import { useEffect, useRef } from 'react';
import { files } from './collection';
import styles from './marine.module.css';

export default function FoilMotion() {
  const video = useRef(null);
  useEffect(() => {
    const clip = video.current;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= .2) clip.play().catch(() => {});
      else clip.pause();
    }, {threshold: .2});
    observer.observe(clip);
    return () => observer.disconnect();
  }, []);

  return (
    <figure id="rear-foil" className={styles.motion}>
      <video ref={video} width="1600" height="900" controls muted loop playsInline
          preload="none" poster={files+'foil-raised.webp'} aria-describedby="foil-caption"
          src={files+'foil-lift.mp4'} />
      <figcaption id="foil-caption">
        <strong>Retractable rear foil</strong>
        <p>The rear foil slides up to reduce draft in shallow water. Its white indicator lights up as the mast rises and switches off when the foil is fully lowered. The red tail light stays on throughout.</p>
      </figcaption>
    </figure>
  );
}
