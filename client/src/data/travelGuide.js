// Content of the Travel guide page and the "Travel essentials" tiles on the home page.
//
// This is general guidance, written to be safe rather than exact: permit rules, fees and
// visa rules change often, so the page names the official sources and avoids printing
// fees. The permit paragraph follows the Nepal Tourism Board pages listed in
// GUIDE_SOURCES (read December 2026).

export const GUIDE_REVIEWED = "December 2026";

export const GUIDE_SOURCES = [
  { label: "Nepal Tourism Board: TIMS card", url: "https://ntb.gov.np/plan-your-trip/before-you-come/tims-card" },
  { label: "Nepal Tourism Board: Trekking permit", url: "https://ntb.gov.np/plan-your-trip/before-you-come/trekking-permit" },
  { label: "Nepal Tourism Board: Tourist visa", url: "https://ntb.gov.np/plan-your-trip/before-you-come/tourist-visa" },
  { label: "Department of Immigration, Nepal", url: "https://immigration.gov.np/en" },
];

export const GUIDE_SECTIONS = [
  {
    id: "permits",
    title: "Permits and rules",
    summary: "What you may need before you trek or enter a park.",
    points: [
      "Protected areas (national parks, conservation areas and similar) charge an entry permit. Most treks pass through at least one.",
      "Since 31 March 2023 the Nepal Tourism Board requires trekkers in specified protected areas to be accompanied by a licensed trekking guide and to carry a TIMS card issued through a registered trekking agency.",
      "Restricted areas, usually near borders (for example Upper Mustang, Manaslu, Upper Dolpo and Kanchenjunga), need a special trekking permit from the Department of Immigration. In practice a registered trekking agency arranges it.",
      "Visa rules depend on your nationality. Most visitors can apply online and collect a tourist visa at the airport or a border entry point. Check the Department of Immigration before you book.",
      "Fees and rules change, and news about them is sometimes unclear. Confirm with the Nepal Tourism Board or a registered trekking agency shortly before you go.",
    ],
  },
  {
    id: "altitude",
    title: "Altitude and health",
    summary: "Going high safely.",
    points: [
      "Above about 3,000 m, climb slowly: sleep no more than about 500 m higher each night, and take a rest day every three to four days.",
      "Headache, nausea, dizziness and poor sleep can be altitude sickness. Do not go higher with symptoms. If they get worse, go down and get help.",
      "Drink plenty of water, and avoid alcohol on the way up.",
      "Buy travel insurance that covers trekking at the height you plan to reach, including emergency evacuation.",
      "Drink only bottled, boiled or purified water. Ask a doctor or travel clinic about vaccines and any medicine before you leave.",
      "This is general information, not medical advice.",
    ],
  },
  {
    id: "seasons",
    title: "Best time to visit",
    summary: "Four seasons, four kinds of trip.",
    points: [
      "Autumn (October to November): usually the clearest skies and the busiest time on the trails.",
      "Spring (March to May): warmer days, and rhododendrons flower in the hills.",
      "Winter (December to February): cold at altitude and snow can close high passes, but the lowlands and parks are pleasant.",
      "Monsoon (June to September): heavy rain, leeches and landslides on roads, and clouds often hide the mountains. Dry rain-shadow areas such as Upper Mustang and Dolpo are a common exception.",
      "Each destination lists its own best season, and the home page shows what is in season this month.",
    ],
  },
  {
    id: "transport",
    title: "Getting around",
    summary: "Buses, flights and roads.",
    points: [
      "Tourist and local buses link the main towns. Private cars and jeeps are quicker and cost more.",
      "Domestic flights serve Pokhara, Lumbini and mountain airstrips. Mountain flights depend on the weather, so delays and cancellations are common.",
      "Roads can be slow, and landslides can block them in the monsoon. Leave a spare day before an international flight.",
      "Remote valleys are reached on foot, sometimes after a long drive.",
    ],
  },
  {
    id: "money",
    title: "Money, SIM and power",
    summary: "Small things that save trouble.",
    points: [
      "The currency is the Nepalese rupee (NPR). Carry cash for villages and trails: ATMs are in towns, not on the route.",
      "Bring your passport to buy a local SIM card. Mobile signal and Wi-Fi get weak and slow at altitude.",
      "Mains power is 230 V. Sockets are usually types C, D and M, so a universal adapter helps. Bring a power bank.",
    ],
  },
  {
    id: "respect",
    title: "Respect and safety",
    summary: "Be a welcome guest.",
    points: [
      "Remove your shoes before entering a temple, and dress modestly at religious sites.",
      "Walk clockwise around stupas and prayer wheels. Ask before photographing people.",
      "Take your rubbish with you, and keep your distance from wildlife in parks.",
      "In an emergency: police 100, fire 101, ambulance 102.",
    ],
  },
];

export const PACKING_LIST = [
  { group: "Documents", items: ["Passport and visa", "Permits and trekking agency papers", "Travel insurance details", "Copies of important papers", "Some cash in rupees"] },
  { group: "Clothing", items: ["Warm layers", "Waterproof jacket", "Warm hat and gloves", "Sturdy, broken-in shoes", "Sun hat and sunglasses"] },
  { group: "Health", items: ["First-aid kit", "Sunscreen and lip balm", "Water bottle and purification tablets", "Your own medicines", "Hand sanitiser"] },
  { group: "Gadgets", items: ["Phone and charger", "Power bank", "Universal plug adapter", "Torch or headlamp"] },
];
