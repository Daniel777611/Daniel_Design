'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import caseStyles from '../project1/project1.module.css';
import styles from './xplow.module.css';

const initialView = {scale: 1, x: 0, y: 0};
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

function keepBoardInView(view, viewport) {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!width || !height) return view;

    const aspect = Number(viewport.dataset.aspect);
    const imageWidth = Math.min(width, height * aspect) * view.scale;
    const imageHeight = imageWidth / aspect;
    const xLimit = Math.max(0, (imageWidth - width) / 2);
    const yLimit = Math.max(0, (imageHeight - height) / 2);
    const x = clamp(view.x, -xLimit, xLimit);
    const y = clamp(view.y, -yLimit, yLimit);
    return x === view.x && y === view.y ? view : {...view, x, y};
}

export default function ScreenshotGallery({ boards, name }) {
    const dialog = useRef(null);
    const title = useRef(null);
    const stage = useRef(null);
    const pan = useRef(null);
    const opener = useRef(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [view, setView] = useState(initialView);
    const [isPanning, setIsPanning] = useState(false);
    const active = boards[activeIndex];

    const zoomBy = useCallback((factor, point) => {
        const viewport = stage.current;
        const rect = viewport.getBoundingClientRect();
        const x = point ? point.clientX - rect.left - rect.width / 2 : 0;
        const y = point ? point.clientY - rect.top - rect.height / 2 : 0;
        setView(current => {
            const scale = clamp(current.scale * factor, 1, 3);
            if (scale === current.scale) return current;
            const ratio = scale / current.scale;
            return keepBoardInView({scale, x: x + (current.x - x) * ratio, y: y + (current.y - y) * ratio}, viewport);
        });
    }, []);

    useEffect(() => {
        const viewport = stage.current;
        function wheel(event) {
            event.preventDefault();
            const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
            zoomBy(Math.exp(-event.deltaY * scale * .0015), event);
        }
        viewport.addEventListener('wheel', wheel, {passive: false});
        const resize = new ResizeObserver(() => setView(current => keepBoardInView(current, viewport)));
        resize.observe(viewport);
        return () => {
            viewport.removeEventListener('wheel', wheel);
            resize.disconnect();
        };
    }, [zoomBy]);

    function resetView() {
        const viewport = stage.current;
        const pointerId = pan.current?.id;
        pan.current = null;
        if (pointerId !== undefined && viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId);
        setIsPanning(false);
        setView(initialView);
    }

    function showBoard(index, button) {
        opener.current = {button, x: window.scrollX, y: window.scrollY};
        resetView();
        setActiveIndex(index);
        setDialogOpen(true);
        dialog.current.showModal();
        title.current.focus({preventScroll: true});
    }

    function closeViewer() {
        setDialogOpen(false);
        resetView();
        const previous = opener.current;
        opener.current = null;
        if (!previous) return;
        previous.button.focus({preventScroll: true});
        window.scrollTo({left: previous.x, top: previous.y, behavior: 'instant'});
    }

    function changeBoard(direction) {
        const index = clamp(activeIndex + direction, 0, boards.length - 1);
        if (index === activeIndex) return;
        resetView();
        setActiveIndex(index);
    }

    function handleKeyDown(event) {
        const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
        const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
        if (!forward && !backward) return;
        event.preventDefault();
        changeBoard(forward ? 1 : -1);
    }

    function beginPan(event) {
        if (view.scale <= 1 || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pan.current = {id: event.pointerId, x: event.clientX, y: event.clientY, view};
        setIsPanning(true);
    }

    function movePan(event) {
        const start = pan.current;
        if (start?.id !== event.pointerId) return;
        setView(keepBoardInView({
            scale: start.view.scale,
            x: start.view.x + event.clientX - start.x,
            y: start.view.y + event.clientY - start.y,
        }, event.currentTarget));
    }

    function endPan(event) {
        if (pan.current?.id !== event.pointerId) return;
        pan.current = null;
        setIsPanning(false);
    }

    return (
        <section className={caseStyles.imageGallerySection} aria-label={name + " case study boards"}>
            {boards.map((board, index) => (
                <figure key={board.id} id={board.id} className={caseStyles.imageContainer}>
                    <h2 className={styles.visuallyHidden}>{board.title}</h2>
                    <button type="button" className={styles.boardButton} onClick={event => showBoard(index, event.currentTarget)} aria-label={`Enlarge ${board.title}`}>
                        <Image src={board.src} alt={board.alt} width={board.width || 3840} height={board.height || 2160} className={caseStyles.projectImage} loading={index === 0 ? 'eager' : 'lazy'} unoptimized />
                    </button>
                    <figcaption className={styles.visuallyHidden}>{board.transcript}</figcaption>
                </figure>
            ))}

            <dialog ref={dialog} className={styles.viewer} aria-labelledby="case-board-title" aria-describedby="case-board-description" onKeyDown={handleKeyDown} onClose={closeViewer}>
                <header className={styles.viewerToolbar}>
                    <h2 ref={title} id="case-board-title" tabIndex={-1} aria-live="polite">{active.title}</h2>
                    <button type="button" onClick={() => dialog.current.close()}>Close</button>
                </header>
                <div ref={stage} className={styles.viewerStage} data-aspect={(active.width || 3840) / (active.height || 2160)} data-zoomed={view.scale > 1} data-panning={isPanning}
                    onPointerDown={beginPan} onPointerMove={movePan} onPointerUp={endPan}
                    onPointerCancel={endPan} onLostPointerCapture={endPan}>
                    {dialogOpen && <Image key={active.src} src={active.src} alt={active.alt} width={active.width || 3840} height={active.height || 2160} unoptimized draggable={false}
                        style={{transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`}} />}
                </div>
                <div className={styles.viewerToolbar}>
                    <div className={styles.viewerButtons} aria-label="Board navigation" role="group">
                        <button type="button" onClick={() => changeBoard(-1)} disabled={activeIndex === 0}>Previous</button>
                        <span>{activeIndex + 1} / {boards.length}</span>
                        <button type="button" onClick={() => changeBoard(1)} disabled={activeIndex === boards.length - 1}>Next</button>
                    </div>
                    <div className={styles.viewerButtons} aria-label="Zoom" role="group">
                        <button type="button" onClick={() => zoomBy(1 / 1.25)} disabled={view.scale <= 1} aria-label="Zoom out">−</button>
                        <button type="button" onClick={resetView} disabled={view.scale <= 1} aria-label="Reset zoom">{Math.round(view.scale * 100)}%</button>
                        <button type="button" onClick={() => zoomBy(1.25)} disabled={view.scale >= 3} aria-label="Zoom in">+</button>
                    </div>
                </div>
                <p id="case-board-description" className={styles.viewerDescription}>{active.transcript}</p>
            </dialog>
        </section>
    );
}
