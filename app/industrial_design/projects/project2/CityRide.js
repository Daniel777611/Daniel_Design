'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import styles from './cityRide.module.css';

const path = '/projects/industrial_design/project2/ride';

export default function CityRide({ videoRef }) {
    const [playing, setPlaying] = useState(false);
    const frame = useRef(null);
    const dialog = useRef(null);
    const start = useRef(null);

    useEffect(() => {
        if (!playing) return;
        const modal = dialog.current;
        const video = videoRef.current;
        const wasPlaying = video && !video.paused;
        const overflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        video?.pause();
        modal.showModal();
        const receive = event => {
            if (event.origin === location.origin && event.source === frame.current?.contentWindow &&
                event.data === 'zo-exit') setPlaying(false);
        };
        window.addEventListener('message', receive);
        return () => {
            window.removeEventListener('message', receive);
            modal.close();
            document.documentElement.style.overflow = overflow;
            start.current?.focus({ preventScroll: true });
            if (wasPlaying) video.play().catch(() => {});
        };
    }, [playing, videoRef]);

    return (
        <section className={styles.experience} id="zo-experience" aria-label="ZO interactive city ride">
            <Image src={path + '/cover.webp?v=ue-dusk'} fill unoptimized sizes="100vw" alt="A rider on a ZO in the bike lane at dusk, beside city traffic" />
            <div className={styles.caption}>
                <span className={styles.logo}>ZO</span>
                <h2>Ride through <br />the city</h2>
                <p>Explore on foot, call a ZO and ride to your destination.</p>
                <button ref={start} onClick={() => {
                    // A client-side transition from the gallery retains the
                    // original document's headers. Wasm threads need an isolated page.
                    if (navigator.gpu && !window.crossOriginIsolated && !matchMedia('(pointer:coarse)').matches) {
                        window.location.assign(path + '/index.html');
                        return;
                    }
                    setPlaying(true);
                }}>
                    Start ride
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
                </button>
            </div>
            <dialog ref={dialog} className={styles.modal} onCancel={() => setPlaying(false)} aria-label="ZO city ride">
                {playing && <iframe ref={frame} title="Explore the city and call a ZO"
                    src={path + '/index.html'} allowFullScreen onLoad={() => frame.current?.focus()} />}
            </dialog>
        </section>
    );
}
