"use client"; // Enables client-side interactivity

import Link from 'next/link';
import { WaydooBrand, waydooHero } from '../components/ProjectCovers';
import ProjectGallery from './ProjectGallery';
import styles from './industrial_design.module.css';
import Image from 'next/image';



export default function HomePage() {
    return (
        <div>
            {/* Top Section */}
            <header className={styles.header}>
                 <Link href="/">
                    <Image src="/image/logo/headlogo.png" alt="DANIEL DESIGN" className={styles.title} width={160} height={40} />
                 </Link>
                <nav>
                    <ul className={styles.navList}>
                        <li><Link href="/industrial_design/projects/waydoo">Waydoo</Link></li>
                        <li><Link href="/industrial_design/#project-gallery">Projects</Link></li>
                        <li><Link href="/Contact">Contact</Link></li>
                    </ul>
                </nav>
            </header>

            <Link id="Best-project" className={styles.marine} href="/industrial_design/projects/waydoo">
                <span className={styles.marineCopy}>
                    <WaydooBrand />
                    <em>Flyer EVO · Mass-produced and sold</em>
                    <span className={styles.explore}>Explore in 3D ↗</span>
                </span>
                <img fetchPriority="high" src={waydooHero} alt="Waydoo Flyer EVO Master Plus, 75 L Classic Black carbon fiber board" />
            </Link>

            <ProjectGallery />

            <div className={styles.sectionSeparator}></div>

            <section id="comeBack" className={styles.comeBack}>
                
                <div >
                <Link href="/">
                    <Image
                        src="/image/logo/headlogo.png"
                        alt="DANIEL DESIGN"
                        className={styles.comeBackTitle}
                        width={160}
                        height={40}
                    />
                </Link>
                </div>
            </section>

            {/* Footer */}
            <footer className={styles.footer}>
                <Link href="/Contact">
                    <button className={styles.contactButton}>Contact</button>
                </Link>
            </footer>
        </div>
    );
}
