// Questions shown on the home page (and given to search engines as FAQ data).
// Keep every answer true to what the app does today.

export const FAQ_ITEMS = [
  {
    question: "Do I need an account to plan a trip?",
    answer:
      "No. You can answer the questions and see the full itinerary, cost and route without an account. You only need one to save the trip, edit its days, compare plans and try what-if changes.",
  },
  {
    question: "Are the prices live? Can I book here?",
    answer:
      "No to both. TripSathi gives estimates to help you plan and decide. It does not show live prices, and it does not book or take payments.",
  },
  {
    question: "How is the cost worked out?",
    answer:
      "For each day it adds a stay, food, local transport and the activities in the plan, plus the travel between where you start, each destination and back, and a small 5% buffer. Children are counted at half the adult amount. The total is compared with your budget, and the plan says when it is over.",
  },
  {
    question: "What is not included in the estimate?",
    answer:
      "Flights into Nepal, visas, permits and park fees, travel insurance, shopping and tips. Some attractions have no entry fee on record yet. Those activities are marked, and their fee is not in the total.",
  },
  {
    question: "What does \"estimated\" mean on a place?",
    answer:
      "Each place and activity is marked as either estimated or verified. Estimated means the figure is a reasonable guide that has not been checked against a source yet. Treat it as a starting point and confirm prices before you travel.",
  },
  {
    question: "Can I start from my own location?",
    answer:
      "Yes. Pick any place in the list, or use your current location. TripSathi finds the nearest listed place and adds an estimated road trip to it, and back, to the cost. Your location is used only for that plan, and only when you press the button.",
  },
  {
    question: "Which parts of Nepal are covered?",
    answer:
      "All seven provinces. Some places have more detail than others, and we are adding more. You can see every place on the map or filter by province, district and trip type.",
  },
  {
    question: "Do I need a permit to trek?",
    answer:
      "Many treks do. Rules and fees change, so read the travel guide and then check with the Nepal Tourism Board or a registered trekking agency before you go.",
  },
];

/** The same questions as schema.org data for search engines. */
export const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
};
