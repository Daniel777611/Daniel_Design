import Link from 'next/link';
import Image from 'next/image';
import { cura, IdaMark } from '../ProjectCovers';
import ScreenshotGallery from '../../ux_design/projects/xplow/screenshot-gallery';
import styles from './case.module.css';

const boards = [
    ['Cura Guardian Sling', 'A shoulder sling and the Daily Status screen of its companion app.'],
    ['Rotator cuff surgery', 'The research behind the project looks at shoulder injury and recovery after tendon repair.'],
    ['A day in John’s early recovery', 'John’s day shows how pain and limited movement can interrupt meals, exercise and conversations.'],
    ['Sling and companion app', 'The shoulder module, arm support and phone interface are shown together.'],
    ['Movement awareness', 'A diagram connects the shoulder sensor and vibration module to a sequence of three arm positions.'],
    ['Healing signals', 'Two temperature sensors inform the design of an ice pack reminder.'],
    ['Healing log', 'The Daily Status screen uses color and short messages to show changes over time.'],
    ['Support line', 'The wearer chooses whom to contact and whether to send a notification.'],
    ['Cura at home', 'A wearer adjusts the shoulder module beside examples of daily updates and support requests.'],
].map(([title, alt], i) => ({
    id: 'cura-' + (i + 1), title, alt, transcript: alt,
    src: cura + '/0' + (i + 1) + '.webp',
    width: i === 0 ? 1440 : 3840,
    height: i === 0 ? 810 : i === 3 ? 2090 : 2160,
}));

export const caseMetadata = {
    title: 'Cura Guardian Sling — IDA 2026 Honorable Mention | Daniel Design',
    description: 'A wearable sling and companion app designed for recovery after rotator cuff surgery. A team project at Savannah College of Art and Design.',
};

export default function CuraCase({ industrial = false }) {
    const projects = (industrial ? '/industrial_design' : '/ux_design') + '#project-gallery';
    const category = industrial ? 'Industrial Design' : 'UX Design';
    return (
        <div className={styles.page}>
            <header>
                <Link href="/"><Image src="/image/logo/headlogo.png" alt="Daniel Design" width={160} height={40} /></Link>
                <nav aria-label="Project navigation">
                    <Link href={projects}>{category}</Link>
                    <Link href="/Contact">Contact</Link>
                </nav>
            </header>
            <main>
                <div className={styles.intro}>
                    <div>
                        <span>SCAD &nbsp; / &nbsp; {category}</span>
                        <h1>Cura Guardian Sling</h1>
                    </div>
                    <a className={styles.award} href="https://www.idesignawards.com/social/zoom.php?eid=9-67235-26&count=1&mode=" target="_blank" rel="noopener noreferrer">
                        <IdaMark />
                        <span>International Design Awards ↗<strong>2026 Honorable Mention</strong></span>
                    </a>
                </div>
                <ScreenshotGallery boards={boards} name="Cura Guardian Sling" />
                <div className={styles.credits}>
                    <div>
                        <h2>Savannah College of Art and Design</h2>
                        <p>Lead designer · Ai-Hsin Liu</p>
                        <p>Design team · Mengqi Li, Chengcheng Li and Ding Wang</p>
                        <p>Demo visuals generated with ChatGPT and Gemini.</p>
                    </div>
                    <Link href={projects}>More {category} projects ↗</Link>
                </div>
            </main>
        </div>
    );
}
