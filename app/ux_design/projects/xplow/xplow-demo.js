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
const mobileViews = ['fields', 'fleet', 'people', 'records', 'statistics', 'settings'];
const stepDuration = 4800;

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

function operationStatus(task, record, field) {
    if (field?.mapOnly) return 'No operation data';
    if (!task) return record ? 'Complete' : 'Available';
    return ({ queued: 'Waiting for AFS', running: 'In progress', paused: 'Paused' })[task.status] ?? task.status;
}

export default function XplowDemo() {
    const iframeRef = useRef(null);
    const workspaceRef = useRef(null);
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
    const [snapshot, setSnapshot] = useState(null);
    const [parcelNames, setParcelNames] = useState({});
    const [message, setMessage] = useState('');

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
                const [{ createTabletScreen }, { parcelLabels }] = await Promise.all([
                    import(/* webpackIgnore: true */ `${demoFolder}/tablet.mjs`),
                    import(/* webpackIgnore: true */ `${demoFolder}/parcel-layout.mjs`),
                ]);
                if (!mounted) return;
                setParcelNames(parcelLabels);
                const screen = createTabletScreen(canvasRef.current, nextFrame => {
                    if (!mounted) return;
                    setFrame(nextFrame);
                    setControls(screen.controls());
                });
                motion = matchMedia('(prefers-reduced-motion: reduce)');
                const runtime = {
                    api: null,
                    playing: !motion.matches,
                    visible: false,
                    index: 0,
                    deadline: 0,
                    draw(data) {
                        if (!data?.state) return;
                        screen.draw(data);
                        setControls(screen.controls());
                        setSnapshot(data);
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
        else runtime?.start();
    }

    function toggleEnlargement() {
        takeControl();
        if (enlarged) screenRef.current.scrollLeft = 0;
        setEnlarged(!enlarged);
    }

    function setFarmView(mode) {
        takeControl();
        const runtime = runtimeRef.current;
        if (runtime?.api) runtime.draw(runtime.api.view(mode));
    }

    const fields = snapshot?.state.fields ?? [];
    const fleet = snapshot?.state.fleet ?? [];
    const field = fields.find(item => item.id === snapshot?.selectedField);
    const vehicle = fleet.find(item => item.id === snapshot?.selectedVehicle);
    const task = snapshot?.state.tasks.find(item => item.field === field?.id && item.status !== 'done');
    const record = snapshot?.state.history.find(item => item.field === field?.id);
    const speed = vehicle ? snapshot.fleetTelemetry?.[vehicle.id]?.speed : null;
    const imperial = snapshot?.settings?.units === 'imperial';
    const fieldLabel = parcelNames[field?.id] ?? 'Select a field';
    const progress = task?.progress ?? record?.progress;

    return (
        <section id="xplow-demo" className={styles.demo} aria-labelledby="xplow-demo-title">
            <header className={styles.demoHeading}>
                <div>
                    <h1 id="xplow-demo-title">XPLOW</h1>
                    <p>Select a parcel, assign a tractor, and follow its fieldwork from the tablet.</p>
                </div>
                <button className={styles.tourButton} type="button" onClick={toggleTour} disabled={!ready}>
                    <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span>
                    {playing ? 'Pause tour' : 'Play tour'}
                </button>
            </header>
            <div className={styles.demoWorkspace} ref={workspaceRef}>
                <div className={styles.farmPanel} aria-labelledby="xplow-farm-title">
                    <div className={styles.panelHeading}>
                        <h2 id="xplow-farm-title">3D farm</h2>
                        <div className={styles.farmViews} aria-label="Farm camera" role="group">
                            <button type="button" disabled={!ready} onClick={() => setFarmView('farm')}>Overview</button>
                            <button type="button" disabled={!ready} onClick={() => setFarmView('follow')}>
                                {vehicle ? `Follow ${vehicle.id}` : 'Follow vehicle'}
                            </button>
                            <a href={farmUrl} target="_blank" rel="noreferrer">Open full screen</a>
                        </div>
                    </div>
                    <div className={styles.farmSurface}>
                        <iframe ref={iframeRef} src={farmUrl} title="Original Fieldwork farm and EELITE controls"
                            allow="fullscreen; xr-spatial-tracking" allowFullScreen />
                    </div>
                    <div className={styles.survey} aria-label="Live Fieldwork telemetry">
                        <div className={styles.surveyHeading}>
                            <div><h3>{fieldLabel}</h3><p>{field?.mapOnly ? 'Mapped parcel' : field?.name ?? 'Fieldwork'}</p></div>
                            {field && <span className={styles.surveyPhase}>{operationStatus(task, record, field)}</span>}
                        </div>
                        <dl className={styles.surveyMetrics}>
                            <div><dt>Vehicle</dt><dd>{task?.vehicle ?? record?.vehicle ?? '—'}</dd></div>
                            <div><dt>Work progress</dt><dd>{progress == null ? '—' : `${Math.round(progress)}%`}</dd></div>
                            <div><dt>{vehicle ? `${vehicle.id} speed` : 'Vehicle speed'}</dt><dd>{speed == null ? '—' : `${(speed * (imperial ? .621371 : 1)).toFixed(1)} ${imperial ? 'mph' : 'km/h'}`}</dd></div>
                        </dl>
                    </div>
                </div>
                <div className={styles.tabletPanel} aria-labelledby="xplow-tablet-title">
                    <div className={styles.panelHeading}>
                        <h2 id="xplow-tablet-title">XPLOW tablet</h2>
                        <span className={styles.demoState} data-playing={playing}>
                            {error ? 'Fieldwork could not load' : !ready ? 'Connecting to Fieldwork…' : playing ? `Auto tour · ${step + 1} / ${tourSteps.length}` : 'Manual control'}
                        </span>
                    </div>
                    <div className={styles.demoDevice}>
                        <div className={styles.demoViewport} ref={screenRef} data-enlarged={enlarged}>
                            <div className={styles.demoScreen} onPointerDownCapture={takeControl} onFocusCapture={takeControl}>
                                {!ready && <img src={`${demoFolder}/map-preview.png`} className={styles.demoPoster} width="2000" height="1200" alt="XPLOW field map" />}
                                <canvas ref={canvasRef} width="2000" height="1200" aria-label={`XPLOW · ${frameTitles[frame]}`} />
                                {controls.map(control => (
                                    <button key={`${control.action}-${control.value}-${control.left}-${control.top}`}
                                        type="button" className={styles.demoHotspot} style={overlayStyle(control)}
                                        aria-label={control.label} title={control.label}
                                        onClick={() => activate(control.action, control.value)} />
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className={styles.demoCaption}>
                        <span aria-live={playing ? 'off' : 'polite'}>{playing ? tourSteps[step][0] : frameTitles[frame]}</span>
                        <button className={styles.enlargeButton} type="button" onClick={toggleEnlargement} aria-pressed={enlarged}>
                            {enlarged ? 'Fit screen' : 'Enlarge screen'}
                        </button>
                    </div>
                    <nav className={styles.demoMobileNav} aria-label="Tablet shortcuts">
                        {mobileViews.map(view => (
                            <button key={view} type="button" disabled={!ready} onClick={() => activate('tablet-view', view)}>
                                {frameTitles[view]}
                            </button>
                        ))}
                    </nav>
                    <div className={styles.dispatchControls} aria-label="XPLOW assignment" role="group">
                        <label>Field
                            <select value={field?.id ?? ''} disabled={!ready} onFocus={takeControl}
                                onChange={event => activate('field', event.target.value)}>
                                {!fields.length && <option value="">Loading fields…</option>}
                                {fields.map(item => <option key={item.id} value={item.id}>{parcelNames[item.id] ?? item.name}</option>)}
                            </select>
                        </label>
                        <label>Vehicle
                            <select value={vehicle?.id ?? ''} disabled={!ready} onFocus={takeControl}
                                onChange={event => activate('select-vehicle', event.target.value)}>
                                {!fleet.length && <option value="">Loading vehicles…</option>}
                                {fleet.map(item => <option key={item.id} value={item.id}>EELITE {item.id}</option>)}
                            </select>
                        </label>
                        <button className={styles.dispatchButton} type="button" disabled={!ready || field?.mapOnly}
                            onClick={() => activate('dispatch')}>Create task</button>
                    </div>
                    <p className={message ? styles.demoMessage : styles.visuallyHidden} role="status">{message}</p>
                </div>
            </div>
        </section>
    );
}
