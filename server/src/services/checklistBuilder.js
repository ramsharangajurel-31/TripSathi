// The first packing and to-do list for a trip. Pure: no database, so it is
// easy to test. It is only a SUGGESTION made from the trip's month, interests
// and travellers; the traveller can tick, add and remove items freely.
// Nothing here states a rule or a price: where a permit may be needed, the
// item says "check before you go".

export const CHECKLIST_GROUPS = ["Documents and money", "Health", "Clothing", "Gear", "Phone and electronics"];
export const MAX_CHECKLIST_ITEMS = 80;

/** "winter" | "spring" | "monsoon" | "autumn" from a YYYY-MM-DD date. */
export function seasonOf(isoDate) {
  const month = Number(String(isoDate ?? "").slice(5, 7));
  if (month === 12 || month <= 2) return "winter";
  if (month <= 5) return "spring";
  if (month <= 8) return "monsoon";
  return "autumn";
}

const item = (id, group, label) => ({ id, group, label, done: false, custom: false });

const SEASON_CLOTHES = {
  winter: [
    item("clothes-warm-jacket", "Clothing", "Warm jacket"),
    item("clothes-thermal", "Clothing", "Thermal layers"),
    item("clothes-hat-gloves", "Clothing", "Warm hat and gloves"),
  ],
  spring: [
    item("clothes-layers", "Clothing", "Light layers you can add or remove"),
    item("clothes-light-jacket", "Clothing", "Light jacket"),
  ],
  monsoon: [
    item("clothes-rain-jacket", "Clothing", "Rain jacket or poncho"),
    item("clothes-quick-dry", "Clothing", "Quick-dry clothes"),
    item("gear-waterproof-cover", "Gear", "Waterproof cover for your bag"),
  ],
  autumn: [
    item("clothes-layers", "Clothing", "Light layers you can add or remove"),
    item("clothes-warm-evening", "Clothing", "Something warm for the evenings"),
  ],
};

const BY_INTEREST = {
  trekking: [
    item("trek-permits", "Documents and money", "Trekking permits for your area (check current rules before you go)"),
    item("trek-boots", "Gear", "Hiking boots, already worn in"),
    item("trek-poles", "Gear", "Trekking poles"),
    item("trek-headlamp", "Gear", "Headlamp and spare batteries"),
    item("trek-water-treatment", "Health", "Water purification tablets or filter"),
  ],
  adventure: [item("adv-shoes", "Gear", "Sturdy sports shoes"), item("adv-dry-bag", "Gear", "Dry bag for phone and papers")],
  wildlife: [
    item("wild-park-permit", "Documents and money", "Park entry permit, if needed (check before you go)"),
    item("wild-repellent", "Health", "Insect repellent"),
    item("wild-binoculars", "Gear", "Binoculars"),
    item("wild-neutral", "Clothing", "Clothes in neutral colours"),
  ],
  nature: [item("nature-repellent", "Health", "Insect repellent"), item("nature-daypack", "Gear", "Small day pack")],
  religious: [
    item("rel-modest", "Clothing", "Modest clothes that cover shoulders and knees"),
    item("rel-socks", "Clothing", "Socks for temple visits"),
  ],
  culture: [item("cult-modest", "Clothing", "Modest clothes for temples and homes"), item("cult-small-notes", "Documents and money", "Small notes for entry fees and donations")],
  historical: [item("hist-walking-shoes", "Clothing", "Comfortable walking shoes")],
  photography: [
    item("photo-camera", "Phone and electronics", "Camera and lenses"),
    item("photo-cards", "Phone and electronics", "Spare memory cards and battery"),
  ],
  relaxation: [item("relax-book", "Gear", "A book or something to relax with")],
  food: [item("food-sanitiser", "Health", "Hand sanitiser and tissues")],
};

const ALWAYS = [
  item("doc-id", "Documents and money", "Passport or national ID"),
  item("doc-bookings", "Documents and money", "Bookings and tickets (saved on your phone or printed)"),
  item("doc-cash", "Documents and money", "Cash in small notes (ATMs can be far away)"),
  item("doc-cards", "Documents and money", "Bank cards"),
  item("doc-contacts", "Documents and money", "Emergency contact numbers written down"),
  item("health-medicines", "Health", "Your regular medicines"),
  item("health-first-aid", "Health", "Small first-aid kit"),
  item("health-sunscreen", "Health", "Sunscreen"),
  item("health-bottle", "Health", "Refillable water bottle"),
  item("clothes-walking-shoes", "Clothing", "Comfortable walking shoes"),
  item("clothes-sun-hat", "Clothing", "Sunglasses and sun hat"),
  item("gear-day-pack", "Gear", "Day pack"),
  item("gear-toiletries", "Gear", "Toiletries"),
  item("tech-charger", "Phone and electronics", "Phone and charger"),
  item("tech-power-bank", "Phone and electronics", "Power bank"),
  item("tech-offline-maps", "Phone and electronics", "Offline maps downloaded"),
];

const WITH_CHILDREN = [
  item("kids-medicines", "Health", "Children's medicines and a thermometer"),
  item("kids-snacks", "Gear", "Snacks and drinks for the children"),
  item("kids-spare-clothes", "Clothing", "Spare clothes for the children"),
  item("kids-entertainment", "Gear", "Games or books for long rides"),
];

/**
 * trip: { departureDate, interests, travelers: { children } }
 * Returns a list of { id, group, label, done: false, custom: false } with
 * unique ids, in group order.
 */
export function buildChecklist(trip) {
  const picked = [
    ...ALWAYS,
    ...SEASON_CLOTHES[seasonOf(trip.departureDate)],
    ...(trip.interests ?? []).flatMap((interest) => BY_INTEREST[interest] ?? []),
    ...((trip.travelers?.children ?? 0) > 0 ? WITH_CHILDREN : []),
  ];

  const seen = new Set();
  const unique = picked.filter((entry) => !seen.has(entry.id) && seen.add(entry.id));

  return CHECKLIST_GROUPS.flatMap((group) => unique.filter((entry) => entry.group === group)).slice(0, MAX_CHECKLIST_ITEMS);
}
