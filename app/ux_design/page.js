"use client"; // Enables client-side interactivity

import Link from 'next/link';
import { CuraCover } from '../components/ProjectCovers';
import styles from './ux_design.module.css';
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
                        <li><Link href="/ux_design#project-gallery">Projects</Link></li>
                        <li><Link href="/Contact">Contact</Link></li>
                    </ul>
                </nav>
            </header>

            {/* BestProject Section */}
            <section id="Best-project" className={styles.bestProjectSection}>
                
            <Link href="/ux_design/projects/project1">
                <div className={styles.bestProjectContainer}>
                <Image src="/projects/ux_design/project1/1.jpg" alt="Best Project Cover" priority sizes="(max-width: 1440px) 95vw, 1440px" className={styles.bestProjectImage} width={1920} height={1080}/>
                </div>
                </Link>
                
            </section>



            {/* ProjectGallery Section */}
            <section id="project-gallery" className={styles.gallerySection}>
                <div className={styles.galleryContainer}>
                        {/*<h2 className={styles.galleryTitle}>My Projects</h2>*/}
                        <div className={styles.galleryGrid}>
                            <Link href="/ux_design/projects/cura-guardian-sling" aria-label="Cura Guardian Sling · 2026 IDA Honorable Mention">
                                <div className={styles.galleryItem}><CuraCover /></div>
                            </Link>

                            <Link href="/ux_design/projects/project1">
                                <div className={styles.galleryItem}>
                                    <Image src="/projects/ux_design/project1/1.jpg" alt="Project 1 Cover" sizes="(max-width: 670px) 95vw, 620px" className={styles.galleryImage} width={800} height={600} />
                                    {/*<h3 className={styles.galleryItemTitle}>Project 1</h3>*/}
                                </div>
                            </Link>

                            <Link href="/ux_design/projects/xplow" aria-label="XPLOW cloud operations case study">
                                <div className={styles.galleryItem}>
                                    <Image src="/projects/ux_design/xplow/boards/cover-1.webp" alt="XPLOW cloud operations case study" sizes="(max-width: 670px) 95vw, 620px" className={styles.galleryImage} width={1920} height={1080} unoptimized />
                                </div>
                            </Link>

                            <Link href="/ux_design/projects/project2">
                                <div className={styles.galleryItem}>
                                    <Image src="/projects/ux_design/project2/1.jpg" alt="Project 2 Cover" sizes="(max-width: 670px) 95vw, 620px" className={styles.galleryImage} width={800} height={600}/>
                                     {/*<h3 className={styles.galleryItemTitle}>Project 2</h3>*/}
                                </div>
                            </Link>

                            <Link href="/ux_design/projects/project3">
                                <div className={styles.galleryItem}>
                                    <Image src="/projects/ux_design/project3/1.jpg" alt="Project 3 Cover" sizes="(max-width: 670px) 95vw, 620px" className={styles.galleryImage} width={800} height={600} />
                                    {/*<h3 className={styles.galleryItemTitle}>Project 3</h3>*/}
                                </div>
                            </Link>


                            <Link href="/ux_design/projects/project4">
                                <div className={styles.galleryItem}>
                                    <Image src="/projects/ux_design/project4/1.jpg" alt="Project 4 Cover" sizes="(max-width: 670px) 95vw, 620px" className={styles.galleryImage} width={800} height={600} />
                                    {/*<h3 className={styles.galleryItemTitle}>Project 3</h3>*/}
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
                <Link href="/Contact">
                    <button className={styles.contactButton}>Contact</button>
                </Link>
            </footer>
        </div>
    );
}
