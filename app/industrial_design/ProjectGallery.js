import Image from 'next/image';
import Link from 'next/link';
import { CuraCover, WaydooCover } from '../components/ProjectCovers';
import styles from './ProjectGallery.module.css';

const projects = [
    ['waydoo', 'Waydoo marine products'],
    ['cura-guardian-sling', 'Cura Guardian Sling · 2026 IDA Honorable Mention'],
    ['project1', 'MUROBOTIX EELITE electric tractor'],
    ['project2', 'ZO urban mobility'],
    ['project3', 'Sonar-equipped boat'],
    ['project4', 'Design for Food Preparing'],
];

export default function ProjectGallery({ current }) {
    const items = projects.filter(([slug]) => slug !== current);
    return (
        <section id="project-gallery" className={styles.gallery} aria-label="Industrial design projects">
            <div className={current ? styles.related : styles.all}>
                {items.map(([slug, title]) => (
                    <Link key={slug} href={'/industrial_design/projects/' + slug} aria-label={title}>
                        {slug === 'waydoo' ? (
                            <WaydooCover />
                        ) : slug === 'cura-guardian-sling' ? (
                            <CuraCover />
                        ) : (
                            <>
                                <Image src={'/projects/industrial_design/' + slug + '/1.jpg'} alt={title}
                                    width={1200} height={675} sizes="(max-width: 600px) 95vw, (max-width: 1240px) 50vw, 600px" />
                                {slug === 'project1' && <span className={styles.sold}>EELITE · Mass-produced and sold</span>}
                            </>
                        )}
                    </Link>
                ))}
            </div>
        </section>
    );
}
