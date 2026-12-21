// Navigation links shared by the Navbar and Footer.
// Hash links ("/#destinations") point to sections of the home page.

export const PUBLIC_NAV_LINKS = [
  { label: "Home", to: "/", end: true },
  { label: "Destinations", to: "/destinations" },
  { label: "Travel guide", to: "/travel-guide" },
  { label: "How it works", to: "/#how-it-works" },
  { label: "Features", to: "/#features" },
];

/** The footer's Account links for someone who is already signed in. */
export const SIGNED_IN_ACCOUNT_LINKS = [
  { label: "Dashboard", to: "/dashboard" },
  { label: "My trips", to: "/dashboard/saved-trips" },
  { label: "Profile", to: "/dashboard/profile" },
  { label: "Plan a trip", to: "/dashboard/create-trip" },
];

export const FOOTER_LINK_GROUPS = [
  {
    title: "Explore",
    links: [
      { label: "Home", to: "/" },
      { label: "Destinations", to: "/destinations" },
      { label: "Travel guide", to: "/travel-guide" },
      { label: "How it works", to: "/#how-it-works" },
      { label: "Why TripSathi", to: "/#features" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Log in", to: "/login" },
      { label: "Create account", to: "/register" },
      { label: "Plan a trip", to: "/plan" },
    ],
  },
  {
    title: "Travel tools",
    links: [
      { label: "Itinerary planner", to: "/plan" },
      { label: "Best places this month", to: "/#when-to-go" },
      { label: "Travel guide", to: "/travel-guide" },
      { label: "Questions and answers", to: "/#faq" },
    ],
  },
];