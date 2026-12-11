'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './xplow.module.css';

const demoFolder = '/projects/ux_design/xplow/demo';
const zones = { A01: '110', A02: '010', B01: '120', B02: '140' };
const pages = [
    { title: 'Field map', action: 'tablet-view', value: 'fields', highlight: ['field', 'A01'] },
    { title: 'Zone 110 · Job status', action: 'field', value: 'A01', highlight: ['tablet-report', 1] },
    { title: 'Work report · Row coverage', action: 'tablet-report', value: 1, highlight: ['report-metric', 'speed'] },
    { title: 'Work report · Speed', action: 'report-metric', value: 'speed', highlight: ['report-metric', 'speed'] },
    { title: 'Fleet', action: 'tablet-view', value: 'fleet', highlight: ['vehicle', 'T006'] },
    { title: 'EELITE T006 · Telemetry', action: 'vehicle', value: 'T006' },
    { title: 'Operation records', action: 'tablet-view', value: 'records', highlight: ['tablet-report', 2] },
    { title: 'Zone 120 · Active operation', action: 'tablet-report', value: 2, highlight: ['report-metric', 'work'] },
    { title: 'Zone 010 · Create Task', action: 'field', value: 'A02', highlight: ['dispatch', undefined] },
];
const frameTitles = {
    fields: 'Field map', fieldDetail: 'Field and task details', fieldComplete: 'Completed field',
    fleet: 'Fleet', equipment: 'Vehicle telemetry', records: 'Operation records', report: 'Work report',
};
const tourStepMs = 4900;

function newSession(engine) {
    const state = engine.freshState();
    const previous = engine.dispatch(state, 'A01', 'T004', 'wheat');
    previous.rows = Array.from({ length: 20 }, (_, i) => i + 1);
    engine.toggleWork(state, previous);
    engine.advanceWork(state, 30);
    const active = engine.dispatch(state, 'B01', 'T006', 'corn');
    active.rows = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
    engine.toggleWork(state, active);
    engine.advanceWork(state, 5);
    return {
        state,
        tabletView: 'fields',
        selectedField: 'A01',
        selectedVehicle: 'T004',
        selectedReport: null,
        reportMetric: 'work',
    };
}

function applyControl(session, engine, action, value) {
    switch (action) {
        case 'tablet-view':
            session.tabletView = value;
            break;
        case 'field':
            session.selectedField = value;
            session.tabletView = 'field-detail';
            break;
        case 'vehicle':
            session.selectedVehicle = value;
            session.tabletView = 'vehicle-detail';
            break;
        case 'tablet-report': {
            const { history, tasks } = session.state;
            const record = history.find(item => item.id === value) ?? tasks.find(item => item.id === value);
            if (record) {
                session.selectedReport = record.id;
                session.selectedField = record.field;
                session.selectedVehicle = record.vehicle;
                session.tabletView = 'report';
                session.reportMetric = 'work';
            }
            break;
        }
        case 'report-metric':
            session.reportMetric = value;
            break;
        case 'dispatch': {
            const field = session.state.fields.find(item => item.id === session.selectedField);
            const task = engine.dispatch(session.state, field.id, session.selectedVehicle, field.crop);
            return task
                ? `Task assigned to EELITE ${task.vehicle} in Zone ${zones[task.field]}. View it in Operation records.`
                : 'Unable to assign the task. Check the field status or select an available tractor in Fleet.';
        }
    }
    return '';
}

function tabletData(session, engine) {
    const fleetTelemetry = Object.fromEntries(session.state.fleet.map(vehicle => {
        const task = engine.vehicleTask(session.state, vehicle.id);
        return [vehicle.id, { field: task?.field, speed: task?.status === 'running' ? task.speed : 0 }];
    }));
    return { ...session, fleetTelemetry };
}

function controlStyle({ left, top, width, height }) {
    return { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` };
}

export default function XplowDemo() {
    const canvasRef = useRef(null);
    const screenRef = useRef(null);
    const runtimeRef = useRef(null);
    const [playing, setPlaying] = useState(false);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState(false);
    const [enlarged, setEnlarged] = useState(false);
    const [frame, setFrame] = useState('fields');
    const [step, setStep] = useState(0);
    const [controls, setControls] = useState([]);
    const [message, setMessage] = useState('');

    useEffect(() => {
        let mounted = true;
        let timer;
        let observer;
        let motion;
        let pauseForMotion;

        async function initialize() {
            try {
                const [engine, { createTabletScreen }] = await Promise.all([
                    import(/* webpackIgnore: true */ `${demoFolder}/engine.mjs`),
                    import(/* webpackIgnore: true */ `${demoFolder}/tablet.mjs`),
                ]);
                if (!mounted) return;
                motion = matchMedia('(prefers-reduced-motion: reduce)');
                const screen = createTabletScreen(canvasRef.current, newFrame => {
                    if (!mounted) return;
                    setFrame(newFrame);
                    setControls(screen.controls());
                    setReady(true);
                    setError(false);
                }, () => {
                    if (mounted) setError(true);
                });
                const runtime = {
                    manual: newSession(engine),
                    tour: newSession(engine),
                    playing: !motion.matches,
                    index: 0,
                    remaining: tourStepMs,
                    visible: false,
                    action(action, value) {
                        setMessage(applyControl(this.manual, engine, action, value));
                        this.draw();
                    },
                    draw() {
                        screen.draw(tabletData(this.playing ? this.tour : this.manual, engine));
                        setControls(screen.controls());
                    },
                    stop(takeCurrentView) {
                        if (!this.playing) return;
                        this.playing = false;
                        if (takeCurrentView) {
                            const { state, ...openedPanel } = this.tour;
                            Object.assign(this.manual, openedPanel);
                        }
                        setPlaying(false);
                        this.draw();
                    },
                    start() {
                        this.tour = newSession(engine);
                        this.playing = true;
                        this.index = 0;
                        this.remaining = tourStepMs;
                        setStep(0);
                        setMessage('');
                        setPlaying(true);
                        this.draw();
                    },
                    tick(elapsed) {
                        if (!this.visible || document.hidden) return;
                        const session = this.playing ? this.tour : this.manual;
                        // The tour keeps an operation active long enough to see its telemetry.
                        engine.advanceWork(session.state, elapsed / (this.playing ? 3200 : 1000));
                        if (this.playing) {
                            this.remaining -= elapsed;
                            if (this.remaining <= 0) {
                                this.index = (this.index + 1) % pages.length;
                                if (this.index === 0) this.tour = newSession(engine);
                                const { action, value } = pages[this.index];
                                applyControl(this.tour, engine, action, value);
                                setStep(this.index);
                                this.remaining = tourStepMs;
                            }
                        }
                        this.draw();
                    },
                };
                runtimeRef.current = runtime;
                setPlaying(runtime.playing);
                runtime.draw();

                observer = new IntersectionObserver(([entry]) => {
                    runtime.visible = entry.isIntersecting;
                }, { threshold: 0.15 });
                observer.observe(canvasRef.current);
                let lastTick = performance.now();
                timer = window.setInterval(() => {
                    const now = performance.now();
                    runtime.tick(Math.min(now - lastTick, 600));
                    lastTick = now;
                }, 500);
                pauseForMotion = event => {
                    if (event.matches) runtime.stop(true);
                };
                motion.addEventListener('change', pauseForMotion);
            } catch (loadError) {
                if (mounted) {
                    setError(true);
                    console.error('Unable to load the XPLOW tablet', loadError);
                }
            }
        }

        initialize();
        return () => {
            mounted = false;
            runtimeRef.current = null;
            window.clearInterval(timer);
            observer?.disconnect();
            if (pauseForMotion) motion.removeEventListener('change', pauseForMotion);
        };
    }, []);

    function takeControl() {
        runtimeRef.current?.stop(true);
    }

    function activate(control) {
        takeControl();
        runtimeRef.current?.action(control.action, control.value);
    }

    function toggleTour() {
        const runtime = runtimeRef.current;
        if (!runtime) return;
        if (runtime.playing) runtime.stop(true);
        else runtime.start();
    }

    function toggleEnlargement() {
        takeControl();
        if (enlarged) screenRef.current.scrollLeft = 0;
        setEnlarged(!enlarged);
    }

    const highlight = playing ? pages[step].highlight : null;

    return (
        <section id="xplow-demo" className={styles.demo} aria-labelledby="xplow-demo-title">
            <header className={styles.demoHeading}>
                <div>
                    <h1 id="xplow-demo-title">XPLOW</h1>
                    <p>Select a field, inspect a tractor, or open a work report in the XPLOW simulator.</p>
                </div>
                <button className={styles.tourButton} type="button" onClick={toggleTour} disabled={!ready}>
                    <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span>
                    {playing ? 'Pause tour' : 'Play tour'}
                </button>
            </header>
            <div className={styles.demoDevice}>
                <div className={styles.demoViewport} ref={screenRef} data-enlarged={enlarged}>
                    <div className={styles.demoScreen} onPointerDownCapture={takeControl} onFocusCapture={takeControl}>
                        {!ready && <img src={`${demoFolder}/map-preview.png`} className={styles.demoPoster} width="2000" height="1200" alt="XPLOW field map" />}
                        <canvas ref={canvasRef} width="2000" height="1200" aria-label={`XPLOW · ${frameTitles[frame]}`} />
                        {controls.map(control => {
                            const pointed = highlight?.[0] === control.action && highlight[1] === control.value;
                            return (
                                <button key={`${control.action}-${control.value}-${control.left}-${control.top}`}
                                    type="button" className={styles.demoHotspot} style={controlStyle(control)}
                                    aria-label={control.label} title={control.label} data-tour-target={pointed || undefined}
                                    onClick={() => activate(control)} />
                            );
                        })}
                    </div>
                </div>
            </div>
            <div className={styles.demoCaption}>
                <span className={styles.demoState} data-playing={playing}>
                    {error ? 'Tablet unavailable' : !ready ? 'Loading tablet…' : playing ? `Auto tour · ${step + 1} / ${pages.length}` : 'Manual control'}
                </span>
                <span className={styles.demoPanel} aria-live={playing ? 'off' : 'polite'}>{playing ? pages[step].title : frameTitles[frame]}</span>
                <button className={styles.enlargeButton} type="button" onClick={toggleEnlargement} aria-pressed={enlarged}>
                    {enlarged ? 'Fit screen' : 'Enlarge screen'}
                </button>
            </div>
            <nav className={styles.demoMobileNav} aria-label="Tablet shortcuts">
                {['fields', 'fleet', 'records'].map(view => (
                    <button key={view} type="button" disabled={!ready}
                        onClick={() => activate({ action: 'tablet-view', value: view })}>
                        {frameTitles[view]}
                    </button>
                ))}
            </nav>
            <p className={message ? styles.demoMessage : styles.visuallyHidden} role="status">{message}</p>
        </section>
    );
}
