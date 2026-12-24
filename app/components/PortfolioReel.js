'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';

const full = 'https://danieldesignvideo.org/videos/Daniel_Design_Video.mp4';

export default function PortfolioReel({ styles }) {
  const ref = useRef(null);

  useEffect(() => {
    const video = ref.current;
    function preview() {
      if (!video.hasAttribute('src')) return;
      video.muted = video.loop = true;
      video.removeAttribute('src');
      video.load();
      if (!document.hidden) video.play().catch(() => {});
    }
    function onExit() {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) preview();
    }
    document.addEventListener('fullscreenchange', onExit);
    document.addEventListener('webkitfullscreenchange', onExit);
    video.addEventListener('webkitendfullscreen', preview);
    function ended() {
      if (document.fullscreenElement === video) document.exitFullscreen()?.catch(() => {});
      preview();
    }
    video.addEventListener('ended', ended);
    video.addEventListener('error', preview);
    return () => {
      document.removeEventListener('fullscreenchange', onExit);
      document.removeEventListener('webkitfullscreenchange', onExit);
      video.removeEventListener('webkitendfullscreen', preview);
      video.removeEventListener('ended', ended);
      video.removeEventListener('error', preview);
    };
  }, []);

  function playFull() {
    const video = ref.current;
    video.src = full;
    video.loop = video.muted = false;
    // Do both in the click gesture so mobile browsers can allow audio and full screen.
    if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
    else if (video.webkitRequestFullscreen) video.webkitRequestFullscreen();
    else if (video.webkitEnterFullscreen) {
      video.addEventListener('loadedmetadata', () => video.webkitEnterFullscreen(), { once: true });
    }
    video.play().catch(() => {});
  }

  return (
    <section className={styles.videoSection}>
      <video ref={ref} id="portfolioVideo" className={styles.video}
        poster="/reel/cover-1.webp" autoPlay loop muted playsInline>
        <source src="/reel/small-1.mp4" type="video/mp4" media="(max-width: 760px)" />
        <source src="/reel/wide-1.mp4" type="video/mp4" />
      </video>
      <button type="button" className={styles.fullscreenButton} onClick={playFull}>
        <Image src="/icon/videoPlay2.png" alt="Play Video" className={styles.playIcon} width={200} height={200} />
      </button>
    </section>
  );
}
