export interface ProjectItem {
  id: string;
  slug: string;
  number: string;
  title: string;
  dek: string;
  org: string;
  period: string;
  role: string;
  stack: string[];
  highlight: string;
  description: string;
  outcomes: string[];
  accent: 'cyan' | 'magenta' | 'yellow';
  /** Optional real screenshot inside /public/projects/ — falls back to procedural high-res UI artwork */
  image?: string;
  artKind: 'marketplace' | 'umrah' | 'wimas' | 'tiktok' | 'retail' | 'rmo';
}

export const PROJECTS: ProjectItem[] = [
  {
    id: 'marketplace',
    slug: 'multi-storefront-marketplace',
    number: '01',
    title: 'All-in-One Multi-Storefront Marketplace',
    dek: 'Product listing, CRM, and affiliate engine serving daily live transactions',
    org: 'Bigmove Intelligent',
    period: 'July 2026 – Present',
    role: 'Full Stack Engineer',
    stack: ['Next.js', 'Laravel', 'CRM', 'Affiliate System', 'REST API'],
    highlight: 'Revenue-generating multi-storefront platform handling daily transaction volume',
    description:
      'Engineered across both customer-facing Next.js storefronts and the Laravel backend powering catalog listings, customer relationship workflows, and multi-tier affiliate tracking.',
    outcomes: [
      'Unified product listing, CRM pipelines, and affiliate attribution across multiple storefronts.',
      'Maintained live production stability for daily customer orders and partner payouts.',
      'Bridged responsive storefront UX with structured Laravel domain logic.',
    ],
    accent: 'cyan',
    artKind: 'marketplace',
  },
  {
    id: 'umrah',
    slug: 'umrah-travel-booking',
    number: '02',
    title: 'Umrah Travel Booking Platform',
    dek: 'End-to-end pilgrim packages, departures, and reservation workflows',
    org: 'Bigmove Intelligent & Techarea Indonesia',
    period: '2026',
    role: 'Full Stack Engineer',
    stack: ['Next.js', 'React', 'Laravel', 'Booking Engine'],
    highlight: 'Full-stack reservation system connecting travel operators and pilgrims',
    description:
      'Built across Next.js/React frontend flows and Laravel APIs to streamline Umrah package discovery, departure schedules, document checklists, and operator booking management.',
    outcomes: [
      'Designed clear package comparisons and mobile-friendly booking flows.',
      'Implemented Laravel backend administration for itineraries, quotas, and booking statuses.',
      'Delivered cleanly across two production engagements.',
    ],
    accent: 'yellow',
    artKind: 'umrah',
  },
  {
    id: 'wimas',
    slug: 'wimas-komdigi',
    number: '03',
    title: 'WIMAS — Warehouse Inventory Management',
    dek: 'Unit-based tracking and audit system for Komdigi survey equipment',
    org: 'Balai Monitoring Kelas 1 Semarang (Komdigi)',
    period: 'Sept – Nov 2025',
    role: 'Frontend Web Developer',
    stack: ['Next.js', 'React', 'Tailwind CSS', 'Audit Workflows'],
    highlight: 'Replaced an outdated manual inventory workflow with a fast daily dashboard',
    description:
      'Built from scratch for the Ministry of Communication and Digital (Komdigi) regional monitoring office in Semarang. Tracks individual survey units, check-in/out logs, and scheduled audits.',
    outcomes: [
      'Unit-level tracking and audit trails eliminated guesswork around field survey gear.',
      'Overhauled information architecture and UI/UX so inventory data reads at a glance.',
      'Co-designed with internal staff around real daily warehouse routines.',
    ],
    accent: 'cyan',
    artKind: 'wimas',
  },
  {
    id: 'tiktok-analytics',
    slug: 'tiktok-analytics-reporting',
    number: '04',
    title: 'TikTok Analytics Reporting Tool',
    dek: 'Automated aggregation and executive summaries for social campaign data',
    org: 'Techarea Indonesia',
    period: 'March – June 2026',
    role: 'Full Stack Developer',
    stack: ['Next.js', 'Laravel', 'Data Aggregation', 'Reporting'],
    highlight: 'Turned raw TikTok performance exports into clean, structured summaries',
    description:
      'Full-stack analytics workspace combining Laravel data aggregation pipelines with an interactive Next.js reporting interface for tracking reach, engagement, and campaign summaries.',
    outcomes: [
      'Automated multi-source report aggregation and summary calculation in Laravel.',
      'Built scannable charts and export-ready views in Next.js.',
      'One of three full-stack products shipped solo across frontend and backend in four months.',
    ],
    accent: 'magenta',
    artKind: 'tiktok',
  },
  {
    id: 'retail-analytics',
    slug: 'retail-performance-dashboard',
    number: '05',
    title: 'Retail Store Performance Dashboard',
    dek: 'Live branch metrics, sales velocity, and store comparison interface',
    org: 'Techarea Indonesia',
    period: 'March – June 2026',
    role: 'Full Stack Developer',
    stack: ['Next.js', 'React', 'Analytics UI', 'REST API'],
    highlight: 'Real-time visibility into branch revenue, footfall, and SKU movement',
    description:
      'Built a responsive Next.js analytics dashboard enabling retail operators to monitor store performance, compare branches, and spot daily anomalies without digging through raw sheets.',
    outcomes: [
      'Modular metric cards, time-window filters, and dense tabular views.',
      'Fast client transitions and predictable API data-fetching patterns.',
      'Shipped alongside TikTok and Umrah products at Techarea Indonesia.',
    ],
    accent: 'yellow',
    artKind: 'retail',
  },
  {
    id: 'rmo-2024',
    slug: 'rmo-2024-unimus',
    number: '06',
    title: 'RMO 2024 Event & Registration Platform',
    dek: 'Mobile-first medical Olympiad landing page and high-traffic registration',
    org: 'Fakultas Kesehatan UNIMUS',
    period: 'Aug – Sept 2024',
    role: 'Website Developer (Freelance)',
    stack: ['React', 'Tailwind CSS', 'Registration System', 'Performance'],
    highlight: 'Handled peak registration spikes smoothly for hundreds of medical students',
    description:
      'Built from the ground up for the Faculty of Health Sciences at Universitas Muhammadiyah Semarang — pairing an informational landing page with a resilient mobile-first participant registration system.',
    outcomes: [
      'Engineered to stay fast during sudden peak registration windows.',
      'Mobile-first UX tailored for students registering and checking updates on phones.',
      'Delivered end-to-end under a tight committee schedule.',
    ],
    accent: 'magenta',
    artKind: 'rmo',
  },
];
