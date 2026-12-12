'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './xplow.module.css';

const demoFolder = '/projects/ux_design/xplow/demo';
const farmUrl = `${demoFolder}/fieldwork/index.html`;
const tourSteps = [
    ['Field map', 'tablet-view', 'fields'],
    ['A selected field', 'field'],
    ['Equipment fleet', 'tablet-view', 'fleet'],
    ['Vehicle telemetry', 'vehicle'],
    ['Operation records', 'tablet-view', 'records'],
    ['Work report', 'report'],
    ['Employees', 'tablet-view', 'people'],
    ['Statistics', 'tablet-view', 'statistics'],
    ['Weather · Precipitation', 'stats-metric', 'precipitation'],
    ['Settings', 'tablet-view', 'settings'],
];
const frameTitles = {
    fields: 'Field map', fieldDetail: 'Field details', fieldComplete: 'Completed field',
    fleet: 'Fleet', equipment: 'Vehicle telemetry', records: 'Operation records', report: 'Work report',
    people: 'Employees', 'employee-detail': 'Employee details', statistics: 'Statistics', settings: 'Settings',
};
const stepDuration = 4800;
const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function overlayStyle({ left, top, width, height, polygon }) {
    return { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`,
        clipPath: polygon ? `polygon(${polygon})` : undefined };
}

function tourAction(api, step) {
    const [, action, value] = tourSteps[step];
    const snapshot = api.snapshot();
    const { state, selectedField, selectedVehicle } = snapshot;
    if (step === 0 || action === 'tablet-view' && value === 'records') api.view('farm');
    if (action === 'field') return api.control('field', state.tasks.find(task => task.status === 'running')?.field ?? selectedField);
    if (action === 'vehicle') {
        api.control('vehicle', state.tasks.find(task => task.status === 'running')?.vehicle ?? selectedVehicle);
        return api.view('follow');
    }
    if (action === 'report') {
        const record = state.history[0] ?? state.tasks.find(task => task.status === 'running');
        return record ? api.control('tablet-report', record.id) : snapshot;
    }
    return api.control(action, value);
}

function clampTablet(position, stage, tablet) {
    const clamp = (value, available) => {
        const margin = Math.min(10, Math.max(0, available / 2));
        return Math.min(Math.max(margin, value), Math.max(margin, available - margin));
    };
    const toolbar = stage.querySelector('[aria-label="Farm view controls"]');
    return {
        left: clamp(position.left, stage.clientWidth - tablet.offsetWidth),
        top: clamp(position.top, stage.clientHeight - tablet.offsetHeight - toolbar.offsetHeight - 12),
    };
}

function tabletLocation(stage, tablet) {
    const stageRect = stage.getBoundingClientRect();
    const tabletRect = tablet.getBoundingClientRect();
    return { left: tabletRect.left - stageRect.left, top: tabletRect.top - stageRect.top };
}

export default function XplowDemo() {
    const iframeRef = useRef(null);
    const workspaceRef = useRef(null);
    const canvasRef = useRef(null);
    const screenRef = useRef(null);
    const runtimeRef = useRef(null);
    const tabletRef = useRef(null);
    const gripRef = useRef(null);
    const reopenRef = useRef(null);
    const dragRef = useRef(null);
    const [playing, setPlaying] = useState(false);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState(false);
    const [enlarged, setEnlarged] = useState(false);
    const [tabletOpen, setTabletOpen] = useState(true);
    const [tabletPosition, setTabletPosition] = useState(null);
    const [fullscreen, setFullscreen] = useState(false);
    const [expandedStage, setExpandedStage] = useState(false);
    const [frame, setFrame] = useState('fields');
    const [step, setStep] = useState(0);
    const [controls, setControls] = useState([]);
    const [selectedVehicle, setSelectedVehicle] = useState('');
    const [message, setMessage] = useState('');

    useEffect(() => {
        const stage = workspaceRef.current;
        const tablet = tabletRef.current;
        const resize = new ResizeObserver(() => {
            if (tablet.hidden) return;
            setTabletPosition(position => {
                if (!position) return position;
                const clamped = clampTablet(position, stage, tablet);
                return clamped.left === position.left && clamped.top === position.top ? position : clamped;
            });
        });
        resize.observe(stage);
        resize.observe(tablet);
        const updateFullscreen = () => setFullscreen(document.fullscreenElement === stage);
        document.addEventListener('fullscreenchange', updateFullscreen);
        return () => {
            resize.disconnect();
            document.removeEventListener('fullscreenchange', updateFullscreen);
        };
    }, []);

    useEffect(() => {
        if (!expandedStage) return;
        const sceneDocument = iframeRef.current?.contentDocument;
        function closeExpandedStage(event) {
            if (event.key === 'Escape') setExpandedStage(false);
        }
        document.addEventListener('keydown', closeExpandedStage);
        sceneDocument?.addEventListener('keydown', closeExpandedStage);
        return () => {
            document.removeEventListener('keydown', closeExpandedStage);
            sceneDocument?.removeEventListener('keydown', closeExpandedStage);
        };
    }, [expandedStage]);

    useEffect(() => {
        if (ready) runtimeRef.current?.api?.frameTablet?.(tabletOpen);
    }, [ready, tabletOpen]);

    useEffect(() => {
        let mounted = true;
        let timer;
        let observer;
        let motion;
        let motionChanged;
        let sceneDocument;
        let stopTour;

        async function initialize() {
            try {
                const { createTabletScreen } = await import(/* webpackIgnore: true */ `${demoFolder}/tablet.mjs`);
                if (!mounted) return;
                const screen = createTabletScreen(canvasRef.current, nextFrame => {
                    if (!mounted) return;
                    setFrame(nextFrame);
                    setControls(screen.controls());
                });
                motion = matchMedia('(prefers-reduced-motion: reduce)');
                const runtime = {
                    api: null,
                    playing: !motion.matches && new URLSearchParams(location.search).get('view') !== 'riverbank',
                    visible: false,
                    index: 0,
                    deadline: 0,
                    draw(data) {
                        if (!data?.state) return;
                        screen.draw(data);
                        setControls(screen.controls());
                        setSelectedVehicle(data.selectedVehicle);
                        setMessage(data.message || '');
                    },
                    stop() {
                        this.playing = false;
                        setPlaying(false);
                    },
                    start() {
                        if (!this.api) return;
                        this.playing = true;
                        this.index = 0;
                        this.deadline = performance.now() + stepDuration;
                        setStep(0);
                        setPlaying(true);
                        this.draw(tourAction(this.api, 0));
                    },
                    control(action, value) {
                        if (this.api) this.draw(this.api.control(action, value));
                    },
                    tick(now) {
                        const win = iframeRef.current?.contentWindow;
                        const api = win?.fieldworkPortfolio;
                        if (win?.fieldworkUnavailable) setError(true);
                        if (!api || !this.visible || document.hidden) return;
                        if (api !== this.api) {
                            this.api = api;
                            if (new URLSearchParams(location.search).get('view') === 'riverbank') {
                                setTabletOpen(false);
                                this.draw(api.view('river'));
                            }
                            this.deadline = now + stepDuration;
                            setReady(true);
                            setError(false);
                            setPlaying(this.playing);
                            sceneDocument?.removeEventListener('pointerdown', stopTour, true);
                            sceneDocument?.removeEventListener('keydown', stopTour, true);
                            sceneDocument = win.document;
                            sceneDocument.addEventListener('pointerdown', stopTour, true);
                            sceneDocument.addEventListener('keydown', stopTour, true);
                        }
                        if (this.playing && now >= this.deadline) {
                            this.index = (this.index + 1) % tourSteps.length;
                            setStep(this.index);
                            this.deadline = now + stepDuration;
                            this.draw(tourAction(api, this.index));
                        } else {
                            this.draw(api.snapshot());
                        }
                    },
                };
                stopTour = () => runtime.stop();
                runtimeRef.current = runtime;
                observer = new IntersectionObserver(([entry]) => {
                    runtime.visible = entry.isIntersecting;
                    runtime.deadline = performance.now() + stepDuration;
                }, { threshold: .06 });
                observer.observe(workspaceRef.current);
                timer = window.setInterval(() => runtime.tick(performance.now()), 350);
                motionChanged = event => {
                    if (event.matches) runtime.stop();
                };
                motion.addEventListener('change', motionChanged);
            } catch (loadError) {
                if (mounted) {
                    setError(true);
                    console.error('Unable to load XPLOW', loadError);
                }
            }
        }

        initialize();
        return () => {
            mounted = false;
            runtimeRef.current = null;
            window.clearInterval(timer);
            observer?.disconnect();
            if (motionChanged) motion.removeEventListener('change', motionChanged);
            sceneDocument?.removeEventListener('pointerdown', stopTour, true);
            sceneDocument?.removeEventListener('keydown', stopTour, true);
        };
    }, []);

    function takeControl() {
        runtimeRef.current?.stop();
    }

    function activate(action, value) {
        takeControl();
        runtimeRef.current?.control(action, value);
    }

    function toggleTour() {
        const runtime = runtimeRef.current;
        if (runtime?.playing) runtime.stop();
        else if (runtime?.api) {
            setTabletOpen(true);
            runtime.start();
        }
    }

    function toggleEnlargement() {
        takeControl();
        if (enlarged) screenRef.current.scrollLeft = 0;
        setEnlarged(!enlarged);
    }

    function openTablet(open) {
        takeControl();
        setTabletOpen(open);
        requestAnimationFrame(() => (open ? gripRef.current : reopenRef.current)?.focus({ preventScroll: true }));
    }

    function beginDrag(event) {
        if (event.button !== 0 || dragRef.current || event.target.closest('[data-tablet-actions]')) return;
        const origin = tabletLocation(workspaceRef.current, tabletRef.current);
        dragRef.current = { id: event.pointerId, origin, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function dragTablet(event) {
        const drag = dragRef.current;
        if (drag?.id !== event.pointerId) return;
        setTabletPosition(clampTablet({
            left: drag.origin.left + event.clientX - drag.x,
            top: drag.origin.top + event.clientY - drag.y,
        }, workspaceRef.current, tabletRef.current));
    }

    function endDrag(event) {
        if (dragRef.current?.id === event.pointerId) dragRef.current = null;
    }

    function moveTablet(event) {
        const direction = arrows[event.key];
        if (!direction) return;
        event.preventDefault();
        const stage = workspaceRef.current;
        const tablet = tabletRef.current;
        const origin = tabletLocation(stage, tablet);
        const distance = event.shiftKey ? 60 : 16;
        setTabletPosition(clampTablet({
            left: origin.left + direction[0] * distance,
            top: origin.top + direction[1] * distance,
        }, stage, tablet));
    }

    function setFarmView(mode) {
        takeControl();
        const runtime = runtimeRef.current;
        if (mode === 'river') setTabletOpen(false);
        if (runtime?.api) runtime.draw(runtime.api.view(mode));
    }

    function zoomFarm(direction) {
        takeControl();
        runtimeRef.current?.api?.zoom?.(direction);
    }

    async function toggleFullscreen() {
        const stage = workspaceRef.current;
        if (document.fullscreenElement === stage) {
            await document.exitFullscreen();
            return;
        }
        if (expandedStage) {
            setExpandedStage(false);
            return;
        }
        if (stage.requestFullscreen) {
            try {
                await stage.requestFullscreen();
                return;
            } catch {
                // Keep the farm view usable in browsers that block native fullscreen.
            }
        }
        setExpandedStage(true);
    }

    return (
        <section id="xplow-demo" className={styles.demo} aria-labelledby="xplow-demo-title">
            <h1 id="xplow-demo-title" className={styles.visuallyHidden}>XPLOW</h1>
            <div className={styles.demoWorkspace} ref={workspaceRef} data-expanded={expandedStage}>
                <div className={styles.farmSurface}>
                    <iframe ref={iframeRef} src={farmUrl} title="Original Fieldwork farm and EELITE controls"
                        allow="fullscreen; xr-spatial-tracking" allowFullScreen />
                </div>
                <div className={styles.stageControls} aria-label="Farm view controls" role="group">
                    <button ref={reopenRef} className={styles.reopenTablet} type="button" hidden={tabletOpen}
                        aria-controls="xplow-tablet" aria-expanded={false}
                        onClick={() => openTablet(true)}>Open XPLOW</button>
                    <button className={styles.farmViewButton} type="button" disabled={!ready}
                        onClick={() => setFarmView('farm')}>Overview</button>
                    <button className={styles.farmViewButton} type="button" disabled={!ready}
                        onClick={() => setFarmView('river')}>Riverbank</button>
                    <button className={styles.farmViewButton} type="button" disabled={!ready}
                        onClick={() => setFarmView('follow')}>{selectedVehicle ? `Follow ${selectedVehicle}` : 'Follow vehicle'}</button>
                    <button className={styles.farmViewButton} type="button" disabled={!ready} aria-label="Zoom out" title="Zoom out"
                        onClick={() => zoomFarm(-1)}>−</button>
                    <button className={styles.farmViewButton} type="button" disabled={!ready} aria-label="Zoom in" title="Zoom in"
                        onClick={() => zoomFarm(1)}>+</button>
                    <button className={styles.tourButton} type="button" disabled={!ready} onClick={toggleTour}>
                        {playing ? 'Pause tour' : 'Play tour'}
                    </button>
                    <button className={styles.farmViewButton} type="button" onClick={toggleFullscreen}>
                        {fullscreen || expandedStage ? 'Exit full screen' : 'Full screen'}
                    </button>
                </div>
                <div id="xplow-tablet" ref={tabletRef} className={styles.floatingTablet} role="group" aria-label="XPLOW tablet" hidden={!tabletOpen}
                    style={tabletPosition ?? undefined} data-positioned={Boolean(tabletPosition)}
                    onPointerDownCapture={takeControl} onFocusCapture={takeControl}
                    onKeyDown={event => {
                        if (event.key === 'Escape' && !fullscreen && !expandedStage) openTablet(false);
                    }}>
                    <div className={styles.demoDevice}>
                        <header className={styles.tabletHeader} onPointerDown={beginDrag} onPointerMove={dragTablet}
                            onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
                            <button ref={gripRef} className={styles.tabletGrip} type="button" aria-label="Move XPLOW tablet"
                                title="Drag to move. Use the arrow keys when focused."
                                onKeyDown={moveTablet}>
                                XPLOW
                            </button>
                            <span className={styles.tabletState}>
                                {error ? 'Fieldwork could not load' : !ready ? 'Connecting…' : playing ? tourSteps[step][0] : frameTitles[frame]}
                            </span>
                            <div className={styles.tabletActions} data-tablet-actions>
                                <button className={styles.enlargeButton} type="button" onClick={toggleEnlargement} aria-pressed={enlarged}>
                                    {enlarged ? 'Fit' : 'Zoom'}
                                </button>
                                <button className={styles.collapseTablet} type="button" aria-controls="xplow-tablet"
                                    aria-expanded={true} onClick={() => openTablet(false)}>Hide tablet</button>
                            </div>
                        </header>
                        <div className={styles.demoViewport} ref={screenRef} data-enlarged={enlarged}>
                            <div className={styles.demoScreen}>
                                {!ready && <img src={`${demoFolder}/frames/11-2.live.svg`} className={styles.demoPoster} width="2000" height="1200" alt="XPLOW field map" />}
                                <canvas ref={canvasRef} width="2000" height="1200" aria-label={`XPLOW · ${frameTitles[frame]}`} />
                                {controls.map(control => (
                                    <button key={`${control.action}-${control.value}-${control.left}-${control.top}`}
                                        type="button" className={styles.demoHotspot} style={overlayStyle(control)}
                                        aria-label={control.label} title={control.label}
                                        onClick={() => activate(control.action, control.value)} />
                                ))}
                            </div>
                        </div>
                        <p className={message ? styles.tabletNotice : styles.visuallyHidden} role="status">{message}</p>
                    </div>
                </div>
            </div>
        </section>
    );
}
