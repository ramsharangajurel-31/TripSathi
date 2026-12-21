/**
 * Festivals worth planning a trip around.
 *
 * Most Nepali festivals follow the lunar calendar, so their dates move every
 * year. Only the usual MONTHS are stored (0 = January), never a day, and the
 * calendar tells travelers to check the exact date. Two festivals are fixed by
 * the solar calendar and say so in `when`.
 *
 * `places` are destination slugs from the catalog; the first one is used by
 * "Plan around this".
 */
export const FESTIVALS = [
  {
    id: "maghe-sankranti",
    name: "Maghe Sankranti",
    months: [0],
    when: "Around 14 January (fixed date)",
    blurb: "Holy baths at river meetings, sesame sweets and a big fair at Panauti.",
    places: ["panauti", "patan"],
  },
  {
    id: "losar",
    name: "Losar",
    months: [12, 1, 2, 3],
    when: "Late December to March, depending on the community",
    blurb: "Each community keeps its own New Year: Tamu Lhosar (Gurung), Sonam Lhosar (Tamang) and Gyalpo Lhosar (Sherpa). Monasteries and the Boudhanath stupa fill with prayer flags and dancers.",
    places: ["kathmandu", "helambu"],
  },
  {
    id: "shivaratri",
    name: "Maha Shivaratri",
    months: [1, 2],
    when: "February or March",
    blurb: "A night of fires and chanting at Pashupatinath, with sadhus arriving from across South Asia.",
    places: ["kathmandu"],
  },
  {
    id: "holi",
    name: "Holi (Fagu Purnima)",
    months: [2],
    when: "March",
    blurb: "The festival of colours. The hills celebrate first; the Terai the day after.",
    places: ["kathmandu", "janakpur"],
  },
  {
    id: "bisket",
    name: "Nepali New Year and Bisket Jatra",
    months: [3],
    when: "Around 14 April (fixed date)",
    blurb: "Bhaktapur pulls a huge chariot through its old streets for the New Year.",
    places: ["bhaktapur"],
  },
  {
    id: "buddha-jayanti",
    name: "Buddha Jayanti",
    months: [4],
    when: "April or May, on the full moon",
    blurb: "The Buddha's birthday. Lumbini is full of pilgrims, and Swayambhunath lights up in Kathmandu.",
    places: ["lumbini", "tilaurakot"],
  },
  {
    id: "tiji",
    name: "Tiji Festival",
    months: [4, 5],
    when: "Usually May",
    blurb: "A three-day masked dance in the walled town of Lo Manthang, Upper Mustang.",
    places: ["upper-mustang", "mustang"],
  },
  {
    id: "janai-purnima",
    name: "Janai Purnima",
    months: [7],
    when: "August, on the full moon",
    blurb: "Pilgrims climb to the holy lake at Gosaikunda; in the valley, priests tie sacred threads.",
    places: ["gosaikunda", "kathmandu"],
  },
  {
    id: "teej",
    name: "Teej",
    months: [7, 8],
    when: "August or September",
    blurb: "Women in red saris sing and dance in the streets and at Pashupatinath.",
    places: ["kathmandu"],
  },
  {
    id: "indra-jatra",
    name: "Indra Jatra",
    months: [8],
    when: "September",
    blurb: "Eight days of masked dances and chariots, centred on Kathmandu Durbar Square.",
    places: ["kathmandu"],
  },
  {
    id: "dashain",
    name: "Dashain",
    months: [8, 9],
    when: "September or October (about 15 days)",
    blurb: "The biggest festival of the year. Buses and flights are full, and many shops close, but it is a wonderful time to see family life and Gorkha's Durbar.",
    places: ["gorkha", "bhaktapur", "manakamana"],
    tip: "Book transport early and expect crowds.",
  },
  {
    id: "tihar",
    name: "Tihar",
    months: [9, 10],
    when: "October or November (5 days)",
    blurb: "The festival of lights: oil lamps in every window, marigold garlands and music in the streets.",
    places: ["kathmandu", "pokhara", "bhaktapur"],
  },
  {
    id: "chhath",
    name: "Chhath",
    months: [9, 10],
    when: "October or November",
    blurb: "Families gather at river and pond banks at sunrise and sunset. Janakpur's ponds are the best place to see it.",
    places: ["janakpur", "dhanushadham", "birgunj"],
  },
  {
    id: "mani-rimdu",
    name: "Mani Rimdu",
    months: [9, 10],
    when: "October or November",
    blurb: "Sherpa masked dances at Tengboche monastery, in the Everest region.",
    places: ["everest-region"],
  },
  {
    id: "vivah-panchami",
    name: "Vivah Panchami",
    months: [10, 11],
    when: "November or December",
    blurb: "Janakpur re-enacts the wedding of Ram and Sita at the Janaki temple.",
    places: ["janakpur"],
  },
];

/** Festivals whose usual months include `month` (0 = January). */
export const festivalsInMonth = (month) => FESTIVALS.filter((festival) => festival.months.includes(month));
