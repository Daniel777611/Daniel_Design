"use client"; // Enables client-side interactivity

import Link from 'next/link';
import { CuraCover, WaydooCover, PhytekCover } from './components/ProjectCovers';
import styles from './home.module.css';
import PortfolioReel from './components/PortfolioReel';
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
                        <li><Link href="/ux_design">UX Design</Link></li>
                        {/*<li><Link href="/ux_engineering">UX Engineering</Link></li>*/}
                        <li><Link href="/Interactive_design">Interactive Design</Link></li>
                        <li><Link href="/industrial_design">Industrial Design</Link></li>
                        <li><Link href="/Contact">Contact</Link></li>
                    </ul>
                </nav>
            </header>

            <PortfolioReel styles={styles} />


            {/* ProjectGallery Section */}
            <section id="project-gallery" className={styles.gallerySection}>
                <div className={styles.galleryContainer}>
                        {/*<h2 className={styles.galleryTitle}>My Projects</h2>*/}
                        <div className={styles.galleryGrid}>

                            <Link href="/ux_design">
                                <div className={styles.galleryItem}>
                                    <div className={styles.featured}><CuraCover /></div>
                                    <div className={styles.overlay}>
                                    <span className={styles.overlayText}>UX Design</span>
                                    </div>
                                </div>
                            </Link>

                             {/*<Link href="/ux_engineering">
                                <div className={styles.galleryItem}>
                                    <Image src="/projects/ux_engineering/cover/1.jpg" alt="uxDesignCover" className={styles.galleryImage} width={800} height={600} />
                                    <div className={styles.overlay}>
                                    <span className={styles.overlayText}>UX Engineering</span>
                                    </div>
                                </div>
                            </Link>*/}

                            <Link href="/Interactive_design">
                                <div className={styles.galleryItem}>
                                    <div className={styles.featured}><PhytekCover /></div>
                                    <div className={styles.overlay}>
                                    <span className={styles.overlayText}>Interactive Design</span>
                                    </div>
                                </div>
                            </Link>

                            <Link href="/industrial_design">
                                <div className={styles.galleryItem}>
                                    <div className={styles.featured}><WaydooCover /></div>
                                    <div className={`${styles.overlay} ${styles.overlayIndustrial}`}>
                                    <span className={styles.overlayText}>Industrial Design</span>
                                    </div>
                                </div>
                            </Link>

                        </div> 
                        
                </div>

                      
                        
                
            </section>

        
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
                            <div className={styles.footerCenter}>
                                <Link href="/Contact">
                                    <button className={styles.contactButton}>Contact</button>
                                </Link>
                            </div>
                        </footer>
        
        </div>
    );
}
