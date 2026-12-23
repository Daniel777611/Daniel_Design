export const base = '/industrial_design/projects/waydoo';
export const files = '/projects/industrial_design/waydoo/';

// Anchors are percentages of the uncropped artwork, in reading order:
// top left, top right, bottom left, bottom right.
function deck(photo,handle,plate,pack,pad) {
  return {
    photo, alt:'Overhead view of the textured deck, battery pack and recessed carry grips',
    title:'Deck layout', vertical:true,
    notes:[
      [handle,6,'Recessed carry grips','Side grips make the board easier to carry without taking up standing space.','left'],
      [plate,42,'Metal mounting plate','The plate ahead of the grip anchors a scooter handlebar or other accessories.','right'],
      [pack,57,'Battery pack','The lid sits flush with the deck so riders can stand over the pack.','left'],
      [pad,77,'EVA traction pad','Raised tread helps wet feet grip the board as the rider shifts weight.','right']
    ]
  };
}
function section(model,volume,material,points) {
  const [battery,hull,mast,wing]=points;
  return {
    photo:model+'-parts', alt:'Removable pack above the board with the mast, intact drive unit and wings below',
    title:'Board and foil assembly',
    notes:[
      [...hull,volume+' '+material+' board',material==='carbon fiber'?'The carbon fiber shell keeps the board stiff without adding much weight.':'Expanded polypropylene absorbs everyday knocks while keeping the board light for its volume.','left'],
      [...battery,'Removable battery','Lift the pack out as one unit to charge it separately from the board.','right'],
      [...wing,'Front wing','As speed builds, the broad foil generates lift and raises the board clear of the surface.','left'],
      [...mast,'Mast','The mast carries the board above the water while the drive and wings stay submerged.','right']
    ]
  };
}
const variants=[['coral','Sunset','master-plus-sunset'],['master','Classic Black','master-plus']];
const compact='The 75 L carbon fiber board responds to shifts in the rider’s weight. A recessed battery keeps the standing area clear.';
const foilView='The mast carries the propulsion unit between the front wing and rear stabilizer.';
export const products = [
  {
    slug:'master-plus-sunset', title:'Master Plus', family:'Flyer EVO', index:'75 L · Sunset',
    models:[variants[0]], variants, brief:compact,
    storeUrl:'https://waydoo.com/products/waydoo-flyer-evo-efoil-evo-master-plus?variant=48856943165688', // Dawn, 75 L
    feature:'75 L carbon fiber construction',
    plates:[
      section('coral','75 L','carbon fiber',[[58,6],[32,33],[71,57],[60,91]]),
      deck('coral-deck',39,89,36,63)
    ],
    gallery:[
      ['coral-angle','Deck perspective','The textured surface continues across the removable pack so the rider can change stance.'],
      ['coral','Foil perspective',foilView],
      ['coral-rail','Side profile','The raised nose gives the rider a forward handhold when getting onto the board.'],
      ['coral-base','Hull underside','The mast fits into a recess beneath the deck, keeping the mounting point flush with the hull.']
    ]
  },
  {
    slug:'master-plus', title:'Master Plus', family:'Flyer EVO', index:'75 L · Classic Black',
    models:[variants[1]], variants, brief:compact,
    storeUrl:'https://waydoo.com/products/waydoo-flyer-evo-efoil-evo-master-plus?variant=46683178008824', // Onyx Black, 75 L
    feature:'75 L carbon fiber construction',
    plates:[
      section('master','75 L','carbon fiber',[[58,6],[32,33],[71,57],[60,91]]),
      deck('master-deck',39,89,36,63)
    ],
    gallery:[
      ['master-angle','Deck perspective','A shallow step at the nose gives the forward hand a place to hold the board.'],
      ['master','Foil perspective',foilView],
      ['master-rail','Side profile','The narrow rail curves up at the nose to meet the front grip.'],
      ['master-base','Hull underside','A recessed mount locates the mast beneath the rear half of the deck.']
    ]
  },
  {
    slug:'pro-plus-lite', title:'Pro Plus / Lite', family:'Flyer EVO', index:'90 L · EPP',
    models:[['pro','Pro Plus']],
    brief:'Pro Plus and Lite share a 90 L expanded polypropylene board. Side grips keep the deck clear when carrying the eFoil to the water. The 3D model shows the Pro Plus.',
    feature:'A removable power system',
    plates:[
      section('pro','90 L','EPP',[[58,6],[32,33],[71,57],[60,91]]),
      deck('pro-plan',38,89,37,63)
    ],
    gallery:[
      ['pro','Deck perspective','The pad widens around the battery, leaving space to move either foot across the board.'],
      ['pro-rail','Foil perspective',foilView],
      ['pro-deck','Carry position','A grip on either side lets riders pick up the board from either rail.'],
      ['pro-pack','Battery module','The pack lifts out with its top pad attached, leaving the rest of the deck in place.']
    ]
  },
  {
    slug:'max-plus',title:'Max Plus',family:'Flyer EVO',index:'130 L · EPP',
    models:[['max','Max Plus']],
    brief:'A wide, buoyant 130 L board gives riders more room to find their balance. The front mount accepts a scooter handlebar for additional support.',
    feature:'From board to scooter',
    plates:[
      section('max','130 L','EPP',[[64,6],[32,38],[74,57],[63,90]]),
      deck('max-deck',38,90,36,63)
    ],
    gallery:[
      ['max','Full assembly','A wide front section makes room for a broad stance when getting underway.'],
      ['max-scooter','Handlebar fitted','A handlebar secured to the front plate adds a handhold for standing and turning.'],
      ['max-rail','Side profile',foilView],
      ['max-angle','Standing area','The battery sits between the side grips, leaving the nose clear for accessories.']
    ]
  },
  {
    slug:'remote',title:'Handheld remote',family:'Flyer EVO',index:'Control',
    models:[['remote','Remote']],
    brief:'The rider can check speed and battery level without letting go. An index finger operates the trigger while the remaining fingers hold the curved grip.',
    feature:'One-handed control',
    plates:[{
      photo:'remote-parts',alt:'Remote with lens, display, grip and trigger separated',title:'Control layout',
      notes:[
        [33,7,'Clear lens','The cover shields the display while keeping the readout visible.','left'],
        [56,17,'Angled display','Speed and battery level face the rider, reducing the need to twist the wrist.','right'],
        [14,55,'Throttle trigger','The trigger sits under the index finger so the rider can adjust power without changing grip.','left'],
        [74,72,'Contoured grip','The handle curves into the palm to support the remote as the rider changes stance.','right']
      ]
    }],
    gallery:[
      ['remote','Rider’s view','The large speed readout sits beside the battery indicators for a quick check underway.'],
      ['remote-profile','Side profile','The trigger is set forward of the grip to leave room for the index finger.'],
      ['remote-back','Underside','The curved grip supports the palm while the index finger reaches the trigger.'],
      ['remote-controls','Face controls','The raised buttons can be located by touch while holding the remote.']
    ]
  },
  {
    slug:'outboard',title:'Electric outboard',family:'Marine propulsion',index:'Folding',
    models:[['open','Extended'],['closed','Stowed']],
    brief:'An electric outboard with a folding tiller. The operator can steer from inside the boat and fold the handle against the shaft for transport.',
    feature:'A folding tiller',
    plates:[{
      photo:'open-parts',alt:'Outboard with its grip, shaft, transom clamp and complete lower drive unit',title:'External assembly',
      notes:[
        [8,4,'Tiller grip','The extended handle gives the operator leverage when turning the motor.','left'],
        [69,6,'Folding joint','The pivot lets the tiller swing down alongside the shaft for storage.','right'],
        [38,60,'Transom clamp','The adjustable jaws hold the motor against the stern of the boat.','left'],
        [74,94,'Drive unit','The motor and propeller sit together below the waterline, clear of the boat’s interior.','right']
      ]
    }],
    gallery:[
      ['open','Extended','The tiller reaches into the boat so the operator can steer from a seated position.'],
      ['closed','Stowed','The folded tiller reduces the width of the motor for storage.'],
      ['open-angle','Steering axis','The long shaft positions the drive below the stern while the tiller stays within reach.'],
      ['open-mount','Clamp detail','The two adjustment handles allow the operator to tighten the clamp by hand.']
    ]
  },
  {
    slug:'watercraft', title:'Hydrofoil watercraft', family:'Ride concept',index:'Concept',
    models:[['craft','Watercraft']],concept:true,
    brief:'A seated electric hydrofoil concept with a retractable rear foil. The rider can steer, monitor speed and adjust the foil from the handlebars.',
    feature:'A seated riding position',
    plates:[{
      photo:'craft-deck',alt:'Cockpit seen from directly above',title:'Rider contact points', vertical:true,
      notes:[
        [37,14,'Handlebar grips','The wide grips give the rider two stable points of contact while turning.','left'],
        [68,45,'Leather saddle','The raised rear edge supports the rider when accelerating from a seated position.','right'],
        [37,54,'Central display','The rider can check speed, heading and battery level between the grips.','left'],
        [62,82,'Rubber footrests','Textured pads give both feet a secure place to brace against the deck.','right']
      ]
    }],
    gallery:[
      ['craft','Bow perspective','The central body rises from the hull to support the handlebars.'],
      ['craft-aft','Stern perspective','A slim tail light sits beneath the seat, above the rear deck.'],
      ['craft-beam','Side profile','The front and rear foils carry the hull above the surface once the craft gains speed.'],
      ['craft-cockpit','Cockpit detail','The leather panel ahead of the saddle provides a soft contact surface for the rider’s knees.']
    ]
  }
];
