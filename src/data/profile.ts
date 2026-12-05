export interface ExperienceItem {
  id: string;
  company: string;
  role: string;
  period: string;
  duration: string;
  location: string;
  dateline: string;
  summary: string;
  bullets: string[];
  stack: string[];
}

export const PROFILE = {
  fullName: 'Erdin Purwa Putra',
  masthead: 'Erdin Putra',
  title: 'Full Stack Engineer @ Bigmove Intelligent',
  tagline: 'Every build live. None of it boilerplate.',
  edition: 'No.1',
  editionNote: 'Free. Unfold to read.',
  email: 'erdin22xii@gmail.com',
  linkedin: 'https://www.linkedin.com/in/erdinpurwaputra',
  linkedinHandle: 'linkedin.com/in/erdinpurwaputra',
  location: 'DKI Jakarta, Indonesia',
  careerBadge: {
    heading: 'CAREER',
    figure: '2+ YRS',
    line: 'Jakarta. Full-Stack Next.js & Laravel. Open to talk.',
  },
  topSkills: [
    'Full-Stack Development',
    'Next.js',
    'Laravel',
    'React.js',
    'TypeScript',
    'Tailwind CSS',
    'RESTful APIs',
    'CRM & Affiliate Systems',
    'UI/UX Implementation',
  ],
  education: {
    school: 'Universitas Dian Nuswantoro',
    shortName: 'UDINUS',
    degree: "Bachelor's Degree, Informatics Engineering",
    period: '2022 – 2025',
    location: 'Semarang, Central Java, Indonesia',
  },
  figures: [
    { value: '5', label: 'TEAMS & ENGAGEMENTS' },
    { value: '6+', label: 'LIVE PLATFORMS SHIPPED' },
    { value: '3', label: 'PRODUCTS AT TECHAREA' },
    { value: '2022–25', label: 'UDINUS INFORMATICS' },
  ],
  experiences: [
    {
      id: 'bigmove',
      company: 'Bigmove Intelligent',
      role: 'Full Stack Engineer',
      period: 'July 2026 – Present',
      duration: '6 months',
      location: 'Depok, West Java, Indonesia',
      dateline: 'DEPOK, JULY 2026.',
      summary:
        'Contributing across frontend storefronts and backend commerce architecture for a live, revenue-generating multi-storefront marketplace and an Umrah travel booking platform.',
      bullets: [
        'Build and maintain an all-in-one marketplace platform spanning multiple storefronts, covering product listing, CRM, and an affiliate system.',
        'Develop an Umrah travel booking platform engineered for end-to-end customer bookings and back-office management.',
        'Work across the full stack using Next.js and Laravel, from customer-facing storefronts to backend CRM and affiliate logic.',
        'Support a live, revenue-generating marketplace handling daily transaction volume across multiple storefronts.',
      ],
      stack: ['Next.js', 'Laravel', 'CRM', 'Affiliate Engine', 'Multi-Storefront'],
    },
    {
      id: 'techarea',
      company: 'Techarea Indonesia',
      role: 'Full Stack Developer',
      period: 'March 2026 – June 2026',
      duration: '4 months',
      location: 'Semarang, Central Java, Indonesia',
      dateline: 'SEMARANG, MARCH 2026.',
      summary:
        'Delivered three separate full-stack products within four months, owning both Next.js/React frontends and Laravel backend implementations.',
      bullets: [
        'Developed a TikTok analytics reporting tool to aggregate and summarize campaign and report data using Next.js and Laravel.',
        'Built a full-stack Umrah travel application working across the Laravel backend and Next.js/React frontend.',
        'Developed a retail analytics dashboard for tracking live store performance data using Next.js.',
        'Delivered three separate full-stack products within the role, owning both frontend and backend (Laravel) implementation.',
      ],
      stack: ['Next.js', 'React', 'Laravel', 'Analytics Pipelines'],
    },
    {
      id: 'komdigi',
      company: 'Balai Monitoring Kelas 1 Semarang — Komdigi',
      role: 'Frontend Web Developer',
      period: 'September 2025 – November 2025',
      duration: '3 months',
      location: 'Semarang, Central Java, Indonesia',
      dateline: 'SEMARANG, SEPTEMBER 2025.',
      summary:
        'Built WIMAS (Warehouse Inventory Management System) from scratch to replace an outdated manual workflow with a fast Next.js dashboard and unit-based audit trail.',
      bullets: [
        'Built WIMAS (Warehouse Inventory Management System) from scratch to replace a clunky, outdated workflow that was slowing the team down.',
        'Used Next.js to create a fast, modern dashboard designed for daily internal operations.',
        'Implemented unit-based tracking and an audit system so the team could monitor survey gear reliably.',
        'Gave the whole platform a UI/UX facelift focused on clean navigation and scannable inventory data.',
        'Collaborated directly with the internal team to ensure the system solved real operational bottlenecks.',
      ],
      stack: ['Next.js', 'UI/UX', 'Unit Tracking', 'Audit Trail'],
    },
    {
      id: 'kominfo',
      company: 'Dinas Kominfo Kota Semarang',
      role: 'Website Developer',
      period: 'August 2024 – October 2024',
      duration: '3 months',
      location: 'Semarang, Central Java, Indonesia',
      dateline: 'SEMARANG, AUGUST 2024.',
      summary:
        'Collaborated with a cross-functional municipal engineering team to translate complex Figma systems into fast React and Next.js web applications backed by RESTful APIs.',
      bullets: [
        'Collaborated with a cross-functional team to build and maintain responsive web applications using React.js and Next.js.',
        'Translated complex Figma designs into clean, pixel-perfect code ensuring seamless UX across all devices.',
        'Worked closely with backend developers to integrate RESTful APIs and optimize data fetching for internal systems.',
        'Improved frontend performance and maintainability with Tailwind CSS.',
      ],
      stack: ['React.js', 'Next.js', 'REST APIs', 'Tailwind CSS', 'Figma'],
    },
    {
      id: 'unimus',
      company: 'Fakultas Kesehatan Universitas Muhammadiyah Semarang',
      role: 'Website Developer (Freelance)',
      period: 'August 2024 – September 2024',
      duration: '2 months',
      location: 'Semarang, Central Java, Indonesia',
      dateline: 'SEMARANG, AUGUST 2024.',
      summary:
        'Built the official RMO 2024 event platform and registration system from the ground up with React and Tailwind CSS, engineered to withstand peak registration traffic spikes.',
      bullets: [
        'Built the official platform for RMO 2024 from the ground up, handling everything from the landing page to the registration system.',
        'Used React and Tailwind CSS so the platform stayed snappy and responsive for hundreds of medical students.',
        'Optimized performance to handle massive traffic spikes during peak registration windows smoothly.',
        'Designed mobile-first so participants could register and check updates effortlessly from their phones.',
        'Partnered closely with the committee to deliver every requirement on a tight deadline.',
      ],
      stack: ['React', 'Tailwind CSS', 'Registration System', 'Mobile-First'],
    },
  ] satisfies ExperienceItem[],
  clippings: [
    {
      heading: 'PROJECT TYPES',
      text: 'Build a multi-storefront marketplace, a custom analytics dashboard, a fast Next.js web app, a Laravel backend API, or an internal inventory platform.',
    },
    {
      heading: 'WHAT WE NEED',
      text: 'We need a full-stack engineer who ships clean UI, solid CRM and affiliate logic, reliable REST APIs, and responsive code that holds up under daily traffic.',
    },
    {
      heading: 'LET US TALK',
      text: 'Hello Erdin, let us collaborate on a new product, freelance build, or full-time engineering role in Jakarta or remote.',
    },
  ],
};
