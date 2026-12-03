/**
 * Projects, venues and brands Artiverges Next has delivered work in.
 *
 * This is the source for the "logo wall" on the homepage and for the matching
 * page in the company-profile deck. Each entry renders as a real logo when a
 * file exists at `logo`, and as a typographic wordmark when it does not — so
 * the wall looks deliberate today and upgrades the moment artwork is dropped
 * into `public/marketing/clients/`.
 *
 * Accuracy note: these are the developments, venues and brands the work was
 * carried out in. Several condominium and housing projects were commissioned
 * by the unit owner rather than by the developer, so the wall is labelled
 * "projects we have worked in" and never claims the developer as a client.
 * Only move an entry to `directClient: true` once that relationship is real
 * and the brand has agreed to its logo being shown.
 */
export type Client = {
  /** Stable key, also the expected logo filename. */
  slug: string;
  /** Display name, used as the typographic fallback when no logo file exists. */
  name: string;
  /** Path under /public. Omit until real artwork is in the repo. */
  logo?: string;
  /** Short line for the logo's accessible label and the title attribute. */
  scope: string;
  /** True only where the brand itself engaged us and cleared its logo. */
  directClient?: boolean;
};

export const CLIENTS: Client[] = [
  { slug: "mbk-center", name: "MBK Center", scope: "Commercial renovation" },
  { slug: "supalai", name: "Supalai Sukhumvit 107", scope: "Built-in & fit-out" },
  { slug: "the-room", name: "The Room Sukhumvit 49", scope: "Interior design" },
  { slug: "aspire", name: "Aspire Pinklao", scope: "Interior design" },
  { slug: "niche-mono", name: "The Niche Mono Ratchavipha", scope: "Condominium renovation" },
  { slug: "baan-klang-krung", name: "Baan Klang Krung", scope: "Full renovation" },
  { slug: "millennium", name: "Millennium Residence", scope: "Interior design" },
  { slug: "ananda", name: "Ananda Residence", scope: "Full renovation" },
  { slug: "mirror-muse", name: "Mirror Muse Social Club", scope: "Nightlife fit-out" },
  { slug: "siamsnus", name: "SiamSnus Silom", scope: "Shop construction" },
  { slug: "dhamma-mongkol", name: "Dhamma Mongkol Temple", scope: "Meditation hall renovation" },
  { slug: "patthanagarn", name: "Patthanagarn Residence", scope: "New construction" },
];
