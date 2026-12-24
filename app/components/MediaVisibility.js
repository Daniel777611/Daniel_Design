'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Keep a manually paused video paused. Never start a full presentation on scroll.
export default function MediaVisibility() {
  const path = usePathname();
  useEffect(() => {
    const paused = new Set(), visible = new Set();
    const videos = document.querySelectorAll('video[autoplay]');
    function update(video) {
      if (document.fullscreenElement === video || video.webkitDisplayingFullscreen) return;
      if (document.hidden || !visible.has(video)) {
        if (video.muted && !video.paused) {
          paused.add(video);
          video.pause();
        }
      } else if (paused.delete(video) && video.muted) {
        video.play().catch(() => {});
      }
    }
    const watch = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) visible.add(target);
        else visible.delete(target);
        update(target);
      }
    });
    const change = () => videos.forEach(update);
    const playing = e => update(e.target);
    for (const video of videos) {
      visible.add(video);
      watch.observe(video);
      video.addEventListener('playing', playing);
    }
    document.addEventListener('visibilitychange', change);
    return () => {
      watch.disconnect();
      document.removeEventListener('visibilitychange', change);
      for (const video of videos) video.removeEventListener('playing', playing);
    };
  }, [path]);
  return null;
}
