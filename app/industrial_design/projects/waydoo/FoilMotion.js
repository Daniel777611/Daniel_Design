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
    <>
      <article id="rear-foil" className={styles.group}>
        <h3><span>B</span>Raising the rear foil</h3>
        <figure className={styles.motion}>
          <video ref={video} width="1600" height="900" controls muted loop playsInline
              preload="none" poster={files+'foil-raised.webp?v=lift'} aria-describedby="foil-caption"
              src={files+'foil-lift.mp4?v=lift'} />
          <figcaption id="foil-caption">
            <strong>More clearance for loading</strong>
            <p>The rear foil lifts toward the hull so the wing and drive have more clearance during loading. The tail light and mast indicator turn on before the lift and go dark when the mast stops.</p>
          </figcaption>
        </figure>
      </article>
      <article id="transport" className={styles.group}>
        <h3><span>C</span>Removing the rear mast for transport</h3>
        <figure className={styles.transport}>
          <img src={files+'foil-transport.webp'} width="2160" height="1350" loading="lazy"
            alt="The rear mast, drive and wing shown together below their mounting slot at the stern." />
          <figcaption>
            <strong>Removable rear mast</strong>
            <p>The rear mast detaches from the hull for transport. The wing and drive stay attached to the mast, keeping all three parts together.</p>
          </figcaption>
        </figure>
      </article>
    </>
  );
}
