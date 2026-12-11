import Image from 'next/image';
import Link from 'next/link';
import XplowDemo from './xplow-demo';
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
                <XplowDemo />
                <section className={caseStyles.processVideoSection} aria-label="MUROBOTIX product film">
                    <div className={caseStyles.videoWrapper}>
                        <div className={`${caseStyles.videoContainer} ${styles.videoContainer}`}>
                            <video className={caseStyles.processVideo} controls playsInline preload="metadata" poster="/projects/ux_design/xplow/promo.webp" aria-label="MUROBOTIX product film">
                                <source src={promoUrl} type="video/mp4" />
                                <a href={promoUrl}>Open the MUROBOTIX product film</a>
                            </video>
                        </div>
                    </div>
                </section>

                <ScreenshotGallery />

                <nav className={caseStyles.gallerySection} aria-label="Related projects">
                    <div className={caseStyles.galleryContainer}>
                        <div className={`${caseStyles.galleryGrid} ${styles.relatedGrid}`}>
                            <Link href="/ux_design/projects/project1" className={caseStyles.galleryItem}>
                                <Image src="/projects/ux_design/project1/1.jpg" alt="TracTouch in-cab interface case study" width={800} height={450} className={caseStyles.galleryImage} />
                            </Link>
                            <Link href="/Interactive_design#project-gallery" className={caseStyles.galleryItem}>
                                <Image src="/projects/interactive_design/cover/1.jpg" alt="Interactive Design projects" width={800} height={450} className={caseStyles.galleryImage} />
                            </Link>
                        </div>
                    </div>
                </nav>

                <div className={caseStyles.sectionSeparator} aria-hidden="true">
                    <div className={caseStyles.sectionSeparatorline} />
                </div>

                <div className={caseStyles.comeBack}>
                    <Link href="/">
                        <Image src="/image/logo/headlogo.png" alt="Daniel Design" width={160} height={40} className={caseStyles.comeBackTitle} />
                    </Link>
                </div>
            </main>

            <footer className={caseStyles.footer}>
                <div className={caseStyles.footerCenter}>
                    <Link href="/Contact" className={`${caseStyles.contactButton} ${styles.contactLink}`}>Contact</Link>
                </div>
            </footer>
        </div>
    );
}
