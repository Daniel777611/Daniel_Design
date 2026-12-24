import styles from './ProjectCovers.module.css';

export const waydooHero = '/projects/industrial_design/waydoo/master.webp';
export const cura = '/projects/cura-guardian-sling';

export function WaydooBrand() {
    return (
        <span className={styles.brand}>
            <small>Marine products</small>
            <img src="/projects/industrial_design/waydoo/waydoo-white.svg" alt="Waydoo" width="660" height="107" />
        </span>
    );
}

export function WaydooCover() {
    return (
        <div className={styles.waydoo}>
            <WaydooBrand />
            <img src={waydooHero} alt="Flyer EVO Master Plus, 75 L Classic Black carbon fiber board" loading="lazy" />
        </div>
    );
}

export function IdaMark() {
    return <img className={styles.ida} src={cura + '/ida-mark1.webp'} width="1080" height="990" alt="IDA Design Awards 2026 · Honorable Mention" />;
}

export function CuraCover() {
    return (
        <div className={styles.cura}>
            <img src={cura + '/cover-1.webp'} alt="Cura Guardian Sling and companion app" width="1440" height="810" loading="lazy" />
            <IdaMark />
        </div>
    );
}

export function IndigoMark() {
    return <img className={styles.indigo} src="/projects/interactive_design/project2/indigo-2026.png" width="183" height="412" alt="Indigo Design Award 2026 · Silver Winner" />;
}

export function PhytekCover() {
    return (
        <div className={styles.phytek}>
            <img src="/projects/interactive_design/project2/cover-1.webp" width="1920" height="1080" alt="PHYTEK precision hand rehab system" loading="lazy" />
            <IndigoMark />
        </div>
    );
}
