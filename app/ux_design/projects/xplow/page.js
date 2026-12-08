import Image from 'next/image';
import Link from 'next/link';
import ScreenshotGallery from './screenshot-gallery';
import caseStyles from '../project1/project1.module.css';
import styles from './xplow.module.css';

const promoUrl = 'https://danieldesignvideo.org/videos/Murobotix_Project.mp4';

export const metadata = {
    title: 'XPLOW | Daniel Design',
    description: 'The MUROBOTIX cloud console for monitoring agricultural robots, field work and operation reports.',
};

export default function XplowPage() {
    return (
        <div className={styles.page}>
            <header className={`${caseStyles.header} ${styles.header}`}>
                <Link href="/">
                    <Image src="/image/logo/headlogo.png" alt="Daniel Design" width={160} height={40} />
                </Link>
                <nav aria-label="Case study navigation">
                    <ul className={`${caseStyles.navList} ${styles.nav}`}>
                        <li><Link href="/ux_design#project-gallery">Projects</Link></li>
                        <li><Link href="/Contact">Contact</Link></li>
                    </ul>
                </nav>
            </header>

            <main>
                <figure className={styles.processVideo}>
                    <video controls playsInline preload="metadata" poster="/projects/ux_design/xplow/promo.webp" aria-label="MUROBOTIX product film">
                        <source src={promoUrl} type="video/mp4" />
                        <a href={promoUrl}>Open the MUROBOTIX product film</a>
                    </video>
                    <figcaption>MUROBOTIX product film</figcaption>
                </figure>

                <section className={styles.hero} aria-labelledby="xplow-title">
                    <div className={styles.heroArtwork}>
                        <Image src="/projects/ux_design/xplow/cover.webp" alt="XPLOW field map with a pruning job and its progress panel open" fill sizes="(max-width: 1560px) 96vw, 1500px" />
                    </div>
                    <div className={styles.heroPlate}>
                        <h1 id="xplow-title">XPLOW</h1>
                        <p className={styles.subtitle}>Cloud operations for agricultural robotics</p>
                        <p>XPLOW gives MUROBOTIX operators a view of field work, vehicle status, and operation reports. TracTouch is the companion interface inside the vehicle.</p>
                    </div>
                </section>

                <ScreenshotGallery />

                <nav className={styles.related} aria-label="Related projects">
                    <Link href="/ux_design/projects/project1">TracTouch <span aria-hidden="true">↗</span></Link>
                    <Link href="/ux_design#project-gallery">UX Design <span aria-hidden="true">↗</span></Link>
                    <Link href="/Interactive_design#project-gallery">Interactive Design <span aria-hidden="true">↗</span></Link>
                </nav>
            </main>

            <footer className={styles.footer}>
                <Link href="/">
                    <Image src="/image/logo/headlogo.png" alt="Daniel Design" width={160} height={40} />
                </Link>
                <Link href="/Contact">Contact</Link>
            </footer>
        </div>
    );
}
