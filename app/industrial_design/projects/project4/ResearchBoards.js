import Image from 'next/image';
import s from './ResearchBoards.module.css';

// Coordinates refer to the existing 16:9 boards on a 960 × 540 grid. Only
// the page layout changes. The original artwork stays available at full size.
export function DishwasherLabel({ rect = [0, 0, 960, 540] }) {
  // Correct the original annotation at the same scale as the board and its leader line.
  return (
    <svg className={s.dishwasherLabel} viewBox={rect.join(' ')} aria-hidden="true" fill="#111">
      <rect x="211" y="81" width="122" height="48" fill="white" />
      <text x="215" y="97" fontWeight="700" fontSize="11.5">Dishwasher for one</text>
      <path d="M215 102.5H330.5L333.5 107.3" stroke="#111" strokeWidth="0.6" fill="none" />
      <text x="215" y="112" fontSize="7.5">Wash one or two bowls</text>
      <text x="215" y="121" fontSize="7.5">in the rack beside the sink.</text>
    </svg>
  );
}

function Detail({ src, rect = [0, 0, 960, 540], alt, mono = false, priority = false, children }) {
  const [x, y, w, h] = rect;
  return (
    <div className={mono ? s.monochrome : s.print} style={{ aspectRatio: w + '/' + h }}>
      <Image
        src={src}
        alt={alt}
        width={1920}
        height={1080}
        priority={priority}
        sizes="(max-width: 600px) 1152px, 1920px"
        style={{ width: (960 / w) * 100 + '%', left: (-x / w) * 100 + '%', top: (-y / h) * 100 + '%' }}
      />
      {children}
    </div>
  );
}

const weeks = [
  'Thought mapping & Secondary research',
  'Primary research: interview',
  'Primary research: Survey',
  'Affnitization',
  'Define problem',
  'MIDTERM PRESENTATION Ideation',
  'Portotype & Test',
  'Redefine & reideation',
  'Rendering & modeling',
  'Final Presentation',
];
const steps = ['Empathize', 'Define', 'Ideation', 'prototyp', 'Test'];
const sequence = [0, 1, 2, 3, 4, 1, 2];
const themes = ['Social', 'Efficiency', 'Plan'];
const pairs = [
  ['Encourage&Confident', 'Communication'],
  ['Convenience', 'Organized'],
  ['Suggestion', 'Planning'],
];
const prototypes = ['App', 'Kitchen Island', 'Double Side Refrigerator'];
const loadText =
  'After user shopping, they storing their food to refrigerator is more easy, so the refrigerator allow user open in this side.';
const doors = [
  [
    [
      'When user is cooking, they work in this side, they can easy to get foods from refrigerator in this side.',
    ],
    [
      loadText,
      loadText,
      'When user store their food, they tend to push the old food in to get more space for new food. When they store push food in storage side, they actully put the old food to the working side. In this design, we try help user aviod forgetting some food in the refrigerator corner.',
    ],
  ],
  [
    [
      'When user is cooking, they work in this side, they can easy to get small stuff from the minirefrigerator, such as garlice, lemon, etc.',
    ],
    [
      'The minirefrigerator also is double side door, it allow user store their small stuff in the storage side.',
    ],
  ],
];
const drawings = [
  [
    [202, 324, 261, 178],
    [690, 322, 244, 182],
  ],
  [
    [244, 322, 199, 196],
    [709, 323, 214, 194],
  ],
];

function Layout({ n, src }) {
  const art = (rect, alt, mono = false) => <Detail src={src} rect={rect} alt={alt} mono={mono} />;
  switch (n) {
    case 1:
      return (
        <Detail
          src={src}
          priority
          alt="Design for food peparing · Ding Wang · Aug 2020. Plan view of FridgeIsland."
        />
      );
    case 2:
      return (
        <ol className={s.timeline}>
          {weeks.map((label, i) => (
            <li key={label} className={i === 5 || i === 9 ? s.milestone : undefined}>
              <span>week {i + 1}</span>
              <p>{label}</p>
            </li>
          ))}
        </ol>
      );
    case 3:
      return (
        <div className={s.prompt}>
          <h2>Umbrella Question</h2>
          <p>
            How might we use design thinking to help young people prepare <em>healthy food</em> for
            themselves more efficiently in the fast-paced society.
          </p>
          <div className={s.ingredients}>
            {art([0, 398, 960, 142], 'An assortment of fresh ingredients')}
          </div>
        </div>
      );
    case 4:
      return (
        <div className={s.interview}>
          <div>
            <h2>Who are target?</h2>
            <h3>MILLENNIALS</h3>
            <p>
              Millennials who live and work in the first-tier cities are fighting for their own career
              goals. They hope to have a healthier diet and cook their own meals. However, they have limited
              time to do it.
            </p>
          </div>
          <div>
            <h3>Interviewee</h3>
            <div className={s.people}>
              {[
                [400, 76, 172, 210],
                [576, 76, 177, 210],
                [768, 76, 177, 210],
              ].map((r, i) => (
                <div key={i}>
                  {art(
                    r,
                    [
                      'Xiaorong Zhang, Jude and Jane',
                      'Yukun Zhang, Enyu Jin and Shirley',
                      'Junxi Li, Matt and Chu',
                    ][i],
                    true,
                  )}
                </div>
              ))}
            </div>
            <h3>Affinitization</h3>
            {art([399, 326, 549, 201], 'Interview insights grouped on the original affinity maps')}
          </div>
        </div>
      );
    case 5:
      return (
        <div className={s.themes}>
          {themes.map((name, i) => (
            <div key={name}>
              <h2>{name}</h2>
              <div className={s.plate}>
                {art(
                  [
                    [53, 90, 245, 245],
                    [383, 86, 245, 245],
                    [687, 86, 245, 245],
                  ][i],
                  name + ' · research themes',
                  true,
                )}
              </div>
              {art(
                [
                  [28, 394, 298, 102],
                  [343, 394, 277, 102],
                  [636, 394, 304, 102],
                ][i],
                pairs[i].join(' · '),
              )}
              <div className={s.keywords}>
                {pairs[i].map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    case 6:
      return (
        <div className={s.sketches}>
          {['Efficiency', 'Social', 'Plan'].map((name, i) => (
            <div key={name}>
              <h2>{name}</h2>
              {art(
                [
                  [25, 132, 515, 395],
                  [562, 130, 179, 396],
                  [761, 130, 175, 396],
                ][i],
                name + ' ideation sketches',
              )}
            </div>
          ))}
        </div>
      );
    case 7:
      return (
        <div className={s.prototypes}>
          {prototypes.map((name, i) => (
            <div key={name}>
              <h2>{name}</h2>
              <div className={s.model}>
                {art(
                  [
                    [55, 84, 239, 201],
                    [380, 37, 266, 243],
                    [740, 27, 199, 253],
                  ][i],
                  name + ' prototype',
                )}
              </div>
              {art(
                [
                  [46, 332, 251, 189],
                  [315, 332, 452, 189],
                  [786, 332, 138, 189],
                ][i],
                name + ' during prototyping',
              )}
            </div>
          ))}
        </div>
      );
    case 8:
      return (
        <div className={s.test}>
          <div>
            <h2>Insight From Test</h2>
            <div className={s.result}>
              {art(
                [27, 132, 680, 224],
                'User testing highlighted efficiency over social and meal planning functions',
                true,
              )}
            </div>
            <div className={s.insights}>
              <p>
                Users more care about their <em>working efficiency</em> in food preparing, rather than
                social function and dining plan.
              </p>
              <p>
                Almost all the users mention that they like the <em>double side refrigerator</em> to let
                them easy to manage their foods. But they worry abou this double side refrigerator occupy so
                much space.
              </p>
            </div>
          </div>
          <div className={s.observations}>
            {[
              [739, 1, 221, 184],
              [739, 186, 221, 169],
              [739, 356, 221, 184],
            ].map((r, i) => (
              <div key={i}>{art(r, 'Prototype testing session ' + (i + 1))}</div>
            ))}
          </div>
        </div>
      );
    case 9:
      return (
        <div className={s.observation}>
          <div>
            <h2>Think Deeper</h2>
            {art([27, 117, 350, 379], 'Refrigerator diagram showing food organized by age')}
          </div>
          {art([386, 0, 574, 540], 'Reaching into the refrigerator and the storage drawer')}
        </div>
      );
    case 10:
      return (
        <>
          <div className={s.concept}>
            <div>
              <h2>What can we do?</h2>
              <p>
                How can we keep the double side refrigerator, reduce the space occupy and improve users’
                working effeciency for food peparing?
              </p>
              <h2>What if......</h2>
              <p>
                What if we <em>combine the refrigerator</em> to the kitchen island. In this way we can
                remove a refrigerator from kitchen, and to use the space under the kitchen island. Also user
                just standing on kitchen island working area can get food from refrigerator, they don’t have
                to walk to refriger to get food and walk back to working area.
              </p>
            </div>
            <div className={s.sum}>
              {art([385, 53, 198, 240], 'Double side refrigerator')}
              <span aria-hidden="true">+</span>
              {art([654, 51, 276, 242], 'Kitchen island')}
            </div>
          </div>
          <div className={s.drafts}>
            {[
              [45, 286, 302, 236],
              [359, 326, 275, 180],
              [650, 333, 237, 177],
            ].map((r, i) => (
              <div key={i}>{art(r, 'FridgeIsland development sketch ' + (i + 1))}</div>
            ))}
          </div>
        </>
      );
    case 11:
      return art(
        undefined,
        'FridgeIsland · Kitchen Island with Refrigerator · High Effeciency to Pepare Food',
      );
    case 12:
      return (
        <>
          <h2>Feature and Benefit</h2>
          <div className={s.technical}>
            <Detail src={src} rect={[14, 40, 724, 343]} mono
              alt="Single-person dishwasher, prep area, shared counter, large dishwasher and two refrigerators">
              <DishwasherLabel rect={[14, 40, 724, 343]} />
            </Detail>
            <div className={s.views}>
              {['Working Space Side', 'Storage Side'].map((name, i) => (
                <div key={name}>
                  {art(
                    [
                      [764, 77, 186, 124],
                      [764, 276, 186, 124],
                    ][i],
                    name + ' line drawing',
                  )}
                  <h3>{name}</h3>
                </div>
              ))}
            </div>
          </div>
          <div className={s.dimensions}>
            {art([12, 389, 723, 120], 'Measured elevations and drawer clearance in inches')}
          </div>
        </>
      );
    case 13:
    case 14:
      return (
        <div className={s.access}>
          {['working', 'storage'].map((side, i) => {
            const name = 'Open the ' + (n === 14 ? 'mini' : '') + 'refrigerator at ' + side + ' side';
            return (
              <div key={name}>
                {art([i * 480, 0, 480, n === 13 ? 319 : 315], name)}
                <h2>{name}</h2>
                <div className={s.profile}>
                  <div>
                    {doors[n - 13][i].map((line, j) => (
                      <p key={j}>{line}</p>
                    ))}
                  </div>
                  {art(drawings[n - 13][i], side + ' side elevation')}
                </div>
              </div>
            );
          })}
        </div>
      );
    case 15:
      return art(undefined, 'FridgeIsland seen from the grocery side of the kitchen');
  }
}

export default function ResearchBoards({ images, openImageModal, imageRefs }) {
  return (
    <main className={s.paper}>
      <div className={s.intro}>
        <h1>FridgeIsland</h1>
        <a href="#kitchen-experience">
          3D walkthrough <span aria-hidden="true">↓</span>
        </a>
      </div>
      {images.map((src, i) => {
        const n = i + 1,
          stage = sequence[n - 4];
        return (
          <section
            key={src}
            data-board={n}
            className={s.board}
            ref={(el) => {
              imageRefs.current[i] = el;
            }}
          >
            <div className={s.index}>
              <span>
                {String(n).padStart(2, '0')} <b>/ {images.length}</b>
              </span>
              {stage !== undefined && (
                <div className={s.steps}>
                  {steps.map((name, j) => (
                    <span key={name} data-current={j === stage}>
                      {name}
                    </span>
                  ))}
                </div>
              )}
              <button aria-label={'Open original board ' + n} onClick={() => openImageModal(src, i)}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 18 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  aria-hidden="true"
                >
                  <path d="M2 7V2h5m4 0h5v5M2 11v5h5m4 0h5v-5" />
                </svg>
              </button>
            </div>
            <Layout n={n} src={src} />
          </section>
        );
      })}
    </main>
  );
}
