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
              preload="none" poster={files+'foil-raised.webp?v=control3'} aria-describedby="foil-caption"
              src={files+'foil-lift.mp4?v=control3'} />
          <figcaption id="foil-caption">
            <strong>More clearance for loading</strong>
            <p>Raising the rear foil gives the wing and drive more clearance during loading. The red tail light stays on. The white light on the control box comes on only while the mast is moving.</p>
          </figcaption>
        </figure>
      </article>
      <article id="transport" className={styles.group}>
        <h3><span>C</span>Removing both masts for transport</h3>
        <figure className={styles.transport}>
          <img src={files+'foil-transport.webp?v=control3'} width="2560" height="1440" loading="lazy"
            alt="The detached rear mast and drive on the left, and the detached front mast and wing on the right, below the hull." />
          <figcaption>
            <div>
              <strong>Rear mast</strong>
              <p>The rear wing and drive come off with the mast, keeping the drive intact.</p>
            </div>
            <div>
              <strong>Front mast</strong>
              <p>Removing the front mast and wing clears the underside of the bow for transport.</p>
            </div>
          </figcaption>
        </figure>
      </article>
    </>
  );
}
