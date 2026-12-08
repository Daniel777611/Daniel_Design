'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import styles from './xplow.module.css';

const screens = [
    ['Field map', 'Map of field boundaries and work areas.'],
    ['Completed field task', 'Selected vineyard area with its completed task details.'],
    ['Fleet overview', 'Vehicle cards showing availability and battery status.'],
    ['Vehicle detail', 'EELite T004 status, equipment information, and operating metrics.'],
    ['Operation reports', 'Operation history with completed task records.'],
    ['Work path', 'Recorded route for a completed field operation.'],
    ['Speed map', 'Recorded field route colored by operating speed.'],
    ['Analytics dashboard', 'Fleet, weather, and temperature data in the operations dashboard.'],
].map(([title, alt], index) => ({title, alt, src: `/projects/ux_design/xplow/${index + 1}.webp`}));

const boards = [
    ['Field monitoring', 'Select a field to see the assigned vehicle, task status, and progress on the map.'],
    ['Fleet overview', 'Scan the fleet for availability, then open a vehicle to see its status and operating metrics.'],
    ['Operation reports and work paths', 'Find an operation in the report list and inspect its recorded route through the field.'],
    ['Speed and analytics', 'Review speed along the work route and check the dashboard for fleet and weather context.'],
];

export default function ScreenshotGallery() {
    const dialog = useRef(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const active = screens[activeIndex];

    function showScreen(index) {
        setActiveIndex(index);
        dialog.current.showModal();
    }

    function changeScreen(offset) {
        setActiveIndex(index => (index + offset + screens.length) % screens.length);
    }

    function handleKeyDown(event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        changeScreen(event.key === 'ArrowRight' ? 1 : -1);
    }

    return (
        <section className={styles.screens} aria-labelledby="xplow-screens">
            <h2 id="xplow-screens">XPLOW interface</h2>
            {boards.map(([title, description], boardIndex) => {
                const firstScreen = boardIndex * 2;
                const headingId = `xplow-board-${boardIndex}`;
                return (
                    <article key={title} className={styles.board} aria-labelledby={headingId}>
                        <div className={styles.boardHead}>
                            <span className={styles.boardBrand}>MUROBOTIX</span>
                            <h3 id={headingId}>{title}</h3>
                            <p>{description}</p>
                        </div>
                        <div className={styles.screenPair}>
                            {screens.slice(firstScreen, firstScreen + 2).map((screen, index) => (
                                <figure key={screen.src} className={styles.screen}>
                                    <button type="button" onClick={() => showScreen(firstScreen + index)} aria-label={`Enlarge ${screen.title}`}>
                                        <Image src={screen.src} alt={screen.alt} width={2000} height={1200} unoptimized />
                                    </button>
                                    <figcaption>{screen.title}</figcaption>
                                </figure>
                            ))}
                        </div>
                    </article>
                );
            })}

            <dialog ref={dialog} className={styles.dialog} aria-labelledby="xplow-screen-title" onKeyDown={handleKeyDown} onClick={event => {
                if (event.target === event.currentTarget) dialog.current.close();
            }}>
                <div className={styles.dialogContent}>
                    <div className={styles.dialogHeader}>
                        <h3 id="xplow-screen-title" aria-live="polite">{active.title}</h3>
                        <button type="button" onClick={() => dialog.current.close()}>Close</button>
                    </div>
                    <Image src={active.src} alt={active.alt} width={2000} height={1200} unoptimized />
                    <div className={styles.dialogControls}>
                        <button type="button" onClick={() => changeScreen(-1)}>Previous</button>
                        <span>{activeIndex + 1} / {screens.length}</span>
                        <button type="button" onClick={() => changeScreen(1)}>Next</button>
                    </div>
                </div>
            </dialog>
        </section>
    );
}
