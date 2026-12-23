export const base = '/industrial_design/projects/waydoo';
export const files = '/projects/industrial_design/waydoo/';
export const products = [
  {
    slug: 'master-plus', title: 'Master Plus', family: 'Flyer EVO', index: '75 L',
    models: [['coral','Sunset'], ['master','Dusk']],
    brief: 'A compact Kevlar board with two distinct finishes. The orange gradient wraps around the rails, while Dusk traces the same contours in graphite.',
    feature: 'Color in motion',
    photo: 'coral-base', alt: 'Orange and red graphics on the underside of the 75 L board',
    ratio: 1900/822,
    notes: [
      [23,47,'Graphite base','The light wordmark sits against a dark center panel.'],
      [80,68,'Wraparound finish','The warm gradient continues over the edge onto the deck.']
    ],
    second: 'master-deck', secondAlt: 'Overhead view of the Dusk deck, with side grips and a fitted hatch',
    caption: 'Dusk pairs a dark rail with a light traction pad. The hatch follows the deck pattern.',
  },
  {
    slug: 'pro-plus-lite',title: 'Pro Plus / Lite',family: 'Flyer EVO',index: '90 L',
    models: [['pro','Pro Plus']],
    brief: 'The Pro Plus and Lite share a 90 L EPP board. A recessed battery sits flush with the textured standing area. The 3D view shows the Pro Plus configuration.',
    feature: 'The modular eFoil', photo:'exploded', ratio:1373/1436,
    alt:'Exploded rendering of the Flyer EVO battery, board, mast, drive and wings',
    notes: [
      [48,7,'Battery','The pack lowers into a dedicated recess in the deck.'],
      [69,24,'EPP board','Side grips keep the standing surface clear.'],
      [36,56,'Mast','The mast connects the board to the submerged drive.'],
      [56,88,'Front wing','The broad lifting surface sits below the drive.']
    ],
    second:'pro-deck', secondAlt:'Blue 90 L deck with a removable battery and integrated grips',
    caption:'The central hatch sits between the two carry handles. A change in pad texture marks the perimeter.',
  },
  {
    slug: 'max-plus',title:'Max Plus',family:'Flyer EVO',index:'130 L',
    models: [['max','Max Plus']],
    brief:'The largest board in this set uses a wide EPP body. The pale rails frame a generous standing area and two recessed carry handles.',
    feature:'A wider stance',photo:'max-deck',ratio:1900/802,alt:'Top view of the white 130 L board',
    notes:[
      [36,50,'Battery hatch','A narrow seam separates the removable pack from the pad.'],
      [79,31,'Traction pad','Contrasting gray zones mark the edges of the standing area.']
    ],
    second:'max',secondAlt:'Assembled Max Plus seen from the front quarter',
    caption:'The white rail follows the deck perimeter and tapers at the nose.',
  },
  {
    slug: 'remote',title:'Handheld remote',family:'Flyer EVO',index:'Control',
    models:[['remote','Remote']],
    brief:'One hand holds the grip and controls the throttle. The angled display faces the rider, with an orange trigger tucked underneath.',
    feature:'In the rider’s hand',photo:'remote',ratio:1900/1271,alt:'Smoked transparent remote housing, digital readout and trigger',
    notes:[
      [32,20,'Display','Speed and battery status sit together beneath the clear lens.'],
      [38,61,'Throttle','A bright trigger separates the input from the gray grip.'],
      [82,72,'Grip','The curved handle widens where it rests against the palm.']
    ],
  },
  {
    slug:'outboard',title:'Electric outboard',family:'Marine propulsion',index:'Folding',
    models:[['open','Extended'],['closed','Stowed']],
    brief:'A folding tiller changes the profile of this electric outboard. Compare its reach on the water with its narrower silhouette in storage.',
    feature:'From use to storage',photo:'open',ratio:1818/1600,alt:'Electric outboard with the handle extended horizontally',
    notes:[
      [24,3,'Tiller','The grip extends away from the shaft for steering.'],
      [47,56,'Mount','The clamp secures the motor to the transom.'],
      [81,91,'Drive','The propulsion unit sits at the lower end of the shaft.']
    ],
    second:'closed',secondAlt:'Folded outboard with the tiller alongside the shaft',
    caption:'Folded alongside the shaft, the tiller takes up less space in transit.',
  },
  {
    slug:'watercraft',title:'Hydrofoil watercraft',family:'Ride concept',index:'Ride',
    models:[['craft','Watercraft']],
    brief:'A seated electric watercraft with a retractable rear foil. The saddle, handlebars and foot decks frame the riding position.',
    feature:'Rider contact points',photo:'craft-detail',ratio:16/9,alt:'Close view of the handlebars and saddle in low evening light',
    notes:[
      [33,18,'Handlebars','The central display sits between the rider’s hands.'],
      [63,49,'Saddle','The raised rear edge supports the seated riding position.']
    ],
    second:'ride',secondAlt:'Third-person view from the interactive Waydoo riding experience',
    caption:'The riding view follows the craft across open water, with heading, speed and foil controls on the dashboard.',
  },
];
