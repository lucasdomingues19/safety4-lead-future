import { createClient } from "@supabase/supabase-js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { guides } from "../src/data/guides";
import { routeBodies, renderBodyHtml, type RouteBody, type RouteBodySection } from "./route-bodies";
import { courseLd, courseListLd, faqLd, aboutPageLd, founderLd, breadcrumbLd, courses } from "../src/data/siteFacts";
import { allFaqs } from "../src/data/faqs";
import { INCIDENT_EVENT } from "../src/data/events";
import { blogPostTitle, clampDescription } from "../src/utils/seoText";

/** Time-bound answers (e.g. next cohort dates) go stale; keep them out of structured data. */
const evergreenFaqs = allFaqs.filter((f) => !/next cohort/i.test(f.question));

const BASE = "https://www.safetytech.academy";
const DEFAULT_OG = `${BASE}/opengraph-image.png?v=3`;

/** /contact: the organisation's contact details as structured data. */
function contactPageLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    url: `${BASE}/contact`,
    name: "Contact SafetyTech Academy",
    about: { "@id": `${BASE}/#organization` },
    mainEntity: {
      "@id": `${BASE}/#organization`,
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer service",
        email: "hello@safetytech.academy",
        telephone: "+44 20 3355 2560",
        areaServed: "Worldwide",
        availableLanguage: "en",
        hoursAvailable: {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          opens: "09:00",
          closes: "17:00",
        },
      },
    },
  };
}

/** The upcoming live session (src/data/events.ts) as an Event, so it can show in event results. */
function incidentEventLd(): Record<string, unknown> {
  const e = INCIDENT_EVENT;
  const url = `${BASE}${e.path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    description: e.summary,
    url,
    image: DEFAULT_OG,
    startDate: e.startsAt,
    endDate: e.endsAt,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    location: { "@type": "VirtualLocation", url },
    inLanguage: "en-GB",
    organizer: { "@id": `${BASE}/#organization` },
    performer: founderLd(),
    offers: {
      "@type": "Offer",
      price: Number(e.price.replace(/[^\d.]/g, "")),
      priceCurrency: "GBP",
      availability: "https://schema.org/InStock",
      url,
      priceSpecification: {
        "@type": "PriceSpecification",
        price: Number(e.price.replace(/[^\d.]/g, "")),
        priceCurrency: "GBP",
        valueAddedTaxIncluded: false,
      },
    },
  };
}

/**
 * Breadcrumb names, and the parent page each one sits under. Every
 * prerendered page gets a BreadcrumbList from this (blog posts and guides
 * build their own).
 */
const CRUMBS: Record<string, { name: string; parent?: string }> = {
  "/courses": { name: "Courses" },
  "/elearning": { name: "IOSH-approved Safety 4.0 eLearning", parent: "/courses" },
  "/ai-fundamentals": { name: "AI Fundamentals in EHS", parent: "/courses" },
  "/copilot-for-ehs": { name: "Copilot for EHS Professionals", parent: "/courses" },
  "/accelerator": { name: "Safety 4.0 Accelerator", parent: "/courses" },
  "/enrol": { name: "Enrol", parent: "/accelerator" },
  "/about-us": { name: "About us" },
  "/case-studies": { name: "Case studies" },
  "/faq": { name: "FAQ" },
  "/governance-readiness": { name: "AI governance readiness review" },
  "/scorecard": { name: "Safety 4.0 Scorecard" },
  "/blog": { name: "Blog" },
  "/guides": { name: "Guides" },
  "/contact": { name: "Contact" },
  "/ebook": { name: "Free eBook" },
  "/privacy-policy": { name: "Privacy policy" },
  "/terms-conditions": { name: "Terms and conditions" },
  "/cookies-policy": { name: "Cookies policy" },
  "/anti-piracy-policy": { name: "Anti-piracy policy" },
  "/for-professionals": { name: "For EHS professionals" },
  "/verify": { name: "Verify a certificate" },
  "/events": { name: "Events" },
  "/brochure": { name: "Brochure" },
};

function crumbTrail(route: RouteSeo): { name: string; path: string }[] {
  const trail: { name: string; path: string }[] = [];
  let path: string | undefined = route.path;
  while (path) {
    const c = CRUMBS[path];
    const name = c?.name ?? (path.startsWith("/events/") ? route.body?.h1 : undefined);
    if (!name) break;
    trail.unshift({ name, path });
    path = c?.parent ?? (path.startsWith("/events/") ? "/events" : undefined);
  }
  return trail;
}

/** Pages that end with links to the guides and courses (not the legal pages). */
const LINKED_PAGES = new Set([
  "/courses", "/elearning", "/ai-fundamentals", "/copilot-for-ehs", "/accelerator", "/enrol",
  "/about-us", "/case-studies", "/faq", "/governance-readiness", "/scorecard", "/contact",
  "/ebook", "/for-professionals", "/events", "/brochure", "/events/incident-investigations-copilot",
  "/events/copilot-hse", "/events/copilot-hse-30-september", "/blog",
]);

/**
 * Site-wide additions for every prerendered page: a BreadcrumbList, and links
 * to the guides and courses at the end of the page text, so crawlers and AI
 * assistants that don't run JS can reach the whole site from any page.
 */
function withSiteWideExtras(route: RouteSeo): RouteSeo {
  if (route.canonical) return route; // alias pages canonicalise to another route
  const jsonLd = [...(route.jsonLd ?? [])];
  if (!jsonLd.some((b) => b["@type"] === "BreadcrumbList")) {
    const trail = crumbTrail(route);
    if (trail.length) jsonLd.push(breadcrumbLd(trail));
  }
  let body = route.body;
  if (body && LINKED_PAGES.has(route.path)) {
    const isCourse = courses.some((c) => c.path === route.path);
    const after: RouteBodySection[] = [...(body.after ?? []), { heading: "Free guides", links: guideLinks() }];
    if (route.path !== "/courses") {
      after.push({
        heading: isCourse ? "Other courses" : "Courses",
        links: courseLinks.filter((l) => l.href !== route.path),
      });
    }
    body = { ...body, after };
  }
  return { ...route, jsonLd, body };
}

export interface RouteSeo {
  /** Route path, e.g. "/elearning" (no trailing slash except "/") */
  path: string;
  title: string;
  description: string;
  /** Absolute canonical URL. Defaults to BASE + path. */
  canonical?: string;
  ogImage?: string;
  ogType?: string;
  /**
   * JSON-LD blocks baked into the static HTML head at build time, so crawlers
   * and AI assistants that never execute JS still see the structured data.
   */
  jsonLd?: Record<string, unknown>[];
  /**
   * The route's own H1 and main text, baked into the static HTML so crawlers
   * and AI assistants that never run JS read this page's content instead of
   * the homepage fallback. Every prerendered route must have one.
   */
  body?: RouteBody;
}


const staticRoutes: RouteSeo[] = [
  {
    path: "/elearning",
    jsonLd: [courseLd("elearning")],
    title: "IOSH-approved Safety 4.0 — Leading Safety in the Digital Age",
    description:
      "Self-paced, IOSH-approved eLearning. Master AI, IoT, SafetyTech and digital leadership at your own pace. CPD accredited.",
  },
  {
    path: "/ai-fundamentals",
    jsonLd: [courseLd("ai-fundamentals")],
    title: "AI Fundamentals in EHS | SafetyTech Academy",
    description:
      "Learn the fundamentals of AI for environment, health and safety. A practical introduction to using AI in EHS workflows.",
  },
  {
    path: "/copilot-for-ehs",
    jsonLd: [courseLd("copilot-for-ehs")],
    title: "Copilot for EHS Professionals | SafetyTech Academy",
    description:
      "Group Copilot training for EHS and sustainability teams, delivered live on Microsoft Teams and aligned to the EU AI Act Article 4 obligation.",
  },
  {
    path: "/syllabus",
    title: "eLearning — IOSH-approved Safety 4.0 Course",
    description:
      "Self-paced, IOSH-approved eLearning. Master AI, IoT, SafetyTech and digital leadership at your own pace. CPD accredited.",
    canonical: `${BASE}/elearning`,
  },
  {
    path: "/accelerator",
    jsonLd: [courseLd("accelerator")],
    title:
      "Safety 4.0 Accelerator — 6-Week IOSH-Approved Live Cohort Programme",
    description:
      "Join the Safety 4.0 Accelerator: 6 weeks of live sessions with Lucas Domingues, peer learning and an IOSH-approved certificate. Only 15 seats per cohort.",
  },
  {
    path: "/enrol",
    title: "Enrol – Safety 4.0 Accelerator | SafetyTech Academy",
    description:
      "Apply to join the Safety 4.0 Accelerator programme. IOSH-approved, CPD-certified training for safety professionals.",
  },
  {
    path: "/courses",
    jsonLd: [courseListLd()],
    title: "Our Courses — IOSH & CPD Approved Safety 4.0 Training",
    description:
      "Browse every SafetyTech Academy course: AI Fundamentals in EHS, IOSH-approved Safety 4.0, and the Safety 4.0 Accelerator Cohort.",
  },
  {
    path: "/about-us",
    jsonLd: [aboutPageLd()],
    title: "About SafetyTech Academy — Founded by Lucas Domingues, CMIOSH",
    description:
      "SafetyTech Academy's mission is to lead safety forward. Meet the team behind the world's first IOSH-approved, CPD-accredited Safety 4.0 certification.",
  },
  {
    path: "/case-studies",
    title: "Case Studies — SafetyTech Academy | Real Stories from Alumni",
    description:
      "Read how SafetyTech Academy alumni are transforming safety leadership with digital tools, AI, and data-driven strategies.",
  },
  {
    path: "/faq",
    jsonLd: [faqLd(evergreenFaqs)],
    title: "FAQ — IOSH Safety 4.0 Courses, Pricing & Certification",
    description:
      "Answers on our eLearning, Accelerator cohort, In-Company training, IOSH certification and pricing.",
  },
  {
    path: "/governance-readiness",
    title: "AI in EHS Governance Readiness Review | SafetyTech Academy",
    description:
      "Free 3-minute AI governance readiness review for EHS leaders. Score your position across visibility, literacy, governance, assurance and records.",
  },
  {
    path: "/scorecard",
    title:
      "Free Safety 4.0 Scorecard & Digital Maturity | Assess Your Readiness",
    description:
      "Take the free Safety 4.0 Scorecard & Digital Maturity Pulse. Assess your personal readiness and your organisation's digital maturity across key categories. Get a personalised PDF report.",
  },
  {
    path: "/assess-readiness",
    // Same page as /scorecard (Scorecard.tsx), which sets its canonical to
    // /scorecard client-side; keep the static HTML consistent with that.
    canonical: `${BASE}/scorecard`,
    title:
      "Free EHS AI Readiness Assessment | Digital Maturity Scorecard",
    description:
      "Assess your EHS team's readiness for AI and digital transformation. Evaluate organizational maturity across awareness, technology, governance, change management and leadership. Get a detailed PDF report.",
  },
  {
    path: "/blog",
    title: "Safety 4.0 Blog — AI, EHS & SafetyTech Insights",
    description:
      "Expert articles on AI in workplace safety, SafetyTech trends and IOSH training. Stay ahead in safety leadership.",
  },
  {
    path: "/contact",
    jsonLd: [contactPageLd()],
    title:
      "Contact SafetyTech Academy | Get in Touch for IOSH Training Enquiries",
    description:
      "Contact the SafetyTech Academy team for enrolment enquiries, corporate training, partnerships, or general questions about our IOSH-approved Safety 4.0 certification.",
  },
  {
    path: "/ebook",
    title: "Free Safety 4.0 eBook | Digital Safety Leadership Guide Download",
    description:
      "Download the free Safety 4.0 eBook — your guide to leading safety in the digital age. Learn about AI, IoT, and SafetyTech for modern workplace safety management.",
  },
  {
    path: "/privacy-policy",
    title: "Privacy Policy | SafetyTech Academy",
    description:
      "SafetyTech Academy's Privacy Policy. Learn how we collect, use, and protect your personal data in compliance with GDPR and international privacy standards.",
  },
  {
    path: "/terms-conditions",
    title: "Terms & Conditions | SafetyTech Academy",
    description:
      "Read the Terms and Conditions for SafetyTech Academy's IOSH-approved digital safety leadership training. Covers enrolment, payment, intellectual property, and refund policies.",
  },
  {
    path: "/cookies-policy",
    title: "Cookies Policy | SafetyTech Academy",
    description:
      "Learn how SafetyTech Academy uses cookies to improve your experience. Understand the types of cookies we use, how to manage them, and your consent options.",
  },
  {
    path: "/anti-piracy-policy",
    title: "Anti-Piracy Policy | SafetyTech Academy",
    description:
      "SafetyTech Academy's Anti-Piracy Policy. Learn about our intellectual property protection measures for IOSH-approved course materials and digital content.",
  },
  {
    path: "/for-professionals",
    title: "Professional Development Courses for EHS Leaders | SafetyTech Academy",
    description:
      "IOSH-approved professional development courses for EHS professionals. Master AI, Safety 4.0, and digital transformation. Advance your career with expert-led training.",
  },
  {
    path: "/verify",
    title: "Verify a Certificate | SafetyTech Academy",
    description:
      "Check that a SafetyTech Academy certificate is genuine. Enter the certificate number to confirm the holder, course and date of completion.",
  },
  {
    path: "/events/incident-investigations-copilot",
    jsonLd: [incidentEventLd()],
    title: "Incident Investigations with Copilot: live session | SafetyTech Academy",
    description:
      "Live session with Lucas Domingues on using Microsoft 365 Copilot for incident investigations. Wednesday 9 December 2026, 3:00 PM UK time, online. £59.",
  },
  {
    path: "/events",
    title: "Live AI & Safety 4.0 Events for EHS Professionals",
    description:
      "Live online sessions and masterclasses on AI, Safety 4.0 and modern EHS leadership, led by Lucas Domingues.",
  },
  {
    path: "/events/copilot-hse-30-september",
    title: "Copilot in HSE — Past event | SafetyTech Academy",
    description:
      "The live Microsoft 365 Copilot crash course for HSE ran on Wednesday 30 September 2026. Upcoming sessions are listed on our Events page.",
  },
  {
    path: "/brochure",
    title: "Course Brochure — AI & Safety 4.0 Training for EHS Teams",
    description: "Our courses in AI and Safety 4.0 for EHS professionals: IOSH-approved eLearning, AI Fundamentals, the Safety 4.0 Accelerator and Copilot team training.",
  },
  {
    path: "/events/copilot-hse",
    title: "Copilot in EHS — Past event | SafetyTech Academy",
    description:
      "The live Microsoft 365 Copilot crash course for EHS ran on Thursday 15 October 2026. Upcoming sessions are listed on our Events page.",
  },
];

/**
 * Blog posts that duplicate a guide on the same topic. vercel.json 301s each
 * one to its guide, so they are left out of the prerendered pages, the /blog
 * index and llms.txt: two pages chasing one query split the ranking, and
 * Google indexed neither.
 */
const POSTS_REDIRECTED_TO_GUIDES: Record<string, string> = {
  "what-is-safety-4-0": "/guides/what-is-safety-4-0",
};

/** Course links every article ends with, so readers and crawlers reach the courses. */
const courseLinks = courses.map((c) => ({ href: c.path, label: c.name, text: c.format }));

/** "Further reading" for an article: every guide except the page itself. */
const guideLinks = (exceptPath?: string) =>
  guides
    .filter((g) => `/guides/${g.slug}` !== exceptPath)
    .map((g) => ({ href: `/guides/${g.slug}`, label: g.title }));

interface BlogPostSeoRow {
  slug: string;
  title: string;
  meta_description: string;
  featured_image: string;
  excerpt: string | null;
  content: string;
  publish_date: string | null;
}

/**
 * Renders a post's markdown to static HTML the same way BlogPost.tsx does
 * (react-markdown + GFM). Markdown H1s become H2s so the post title stays the
 * page's only H1.
 */
function renderPostMarkdown(markdown: string): string {
  return renderToStaticMarkup(
    createElement(
      ReactMarkdown,
      { remarkPlugins: [remarkGfm], components: { h1: "h2" } },
      markdown,
    ),
  );
}

/**
 * Fetches published posts from Supabase at build time. Throws on failure —
 * a build that can't reach the DB should fail loudly, not silently ship a
 * site with zero blog SEO pages.
 */
async function getBlogRoutes(supabaseUrl: string, supabaseKey: string): Promise<RouteSeo[]> {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "seo-prerender: VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY are not set — cannot fetch blog posts for prerendering.",
    );
  }
  const supabase = createClient(supabaseUrl, supabaseKey);
  const { data, error } = await supabase
    .from("blog_posts")
    .select("slug,title,meta_description,featured_image,excerpt,content,publish_date")
    .eq("published", true)
    .order("publish_date", { ascending: false });
  if (error) {
    throw new Error(`seo-prerender: failed to fetch blog posts for prerendering — ${error.message}`);
  }
  const posts = ((data ?? []) as BlogPostSeoRow[]).filter((p) => !POSTS_REDIRECTED_TO_GUIDES[p.slug]);
  const postRoutes = posts.map((post): RouteSeo => ({
    path: `/blog/${post.slug}`,
    title: blogPostTitle(post.title),
    description: clampDescription(post.meta_description),
    ogImage: post.featured_image.startsWith("http") ? post.featured_image : `${BASE}${post.featured_image}`,
    ogType: "article",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: post.title,
        description: post.meta_description,
        image: post.featured_image.startsWith("http") ? post.featured_image : `${BASE}${post.featured_image}`,
        url: `${BASE}/blog/${post.slug}`,
        mainEntityOfPage: `${BASE}/blog/${post.slug}`,
        inLanguage: "en-GB",
        ...(post.publish_date ? { datePublished: post.publish_date } : {}),
        author: founderLd(),
        publisher: { "@id": `${BASE}/#organization` },
      },
      breadcrumbLd([
        { name: "Blog", path: "/blog" },
        { name: post.title, path: `/blog/${post.slug}` },
      ]),
    ],
    body: {
      h1: post.title,
      sections: [
        ...(post.excerpt ? [{ heading: "", paragraphs: [post.excerpt] }] : []),
        { heading: "", paragraphs: ["By Lucas Domingues, MSc, CMIOSH, founder of SafetyTech Academy"] },
      ],
      html: renderPostMarkdown(post.content),
      after: [
        { heading: "Further reading", links: guideLinks() },
        { heading: "Courses", links: courseLinks },
      ],
    },
  }));
  // The /blog index lists the live posts, so it needs them too.
  const blogIndex = routeBodies["/blog"];
  const indexBody: RouteBody = {
    ...blogIndex,
    sections: [
      ...blogIndex.sections,
      {
        heading: "Latest articles",
        links: posts.map((p) => ({
          href: `/blog/${p.slug}`,
          label: p.title,
          text: p.excerpt || p.meta_description,
        })),
      },
    ],
  };
  const blogIndexSeo = staticRoutes.find((r) => r.path === "/blog")!;
  const blogLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": `${BASE}/blog#blog`,
    name: "Safety 4.0 Insights — SafetyTech Academy Blog",
    url: `${BASE}/blog`,
    inLanguage: "en-GB",
    publisher: { "@id": `${BASE}/#organization` },
    blogPost: posts.map((p) => ({
      "@type": "BlogPosting",
      headline: p.title,
      url: `${BASE}/blog/${p.slug}`,
      ...(p.publish_date ? { datePublished: p.publish_date } : {}),
    })),
  };
  return [{ ...blogIndexSeo, jsonLd: [blogLd], body: indexBody }, ...postRoutes];
}

const guideRoutes: RouteSeo[] = [
  {
    path: "/guides",
    body: {
      ...routeBodies["/guides"],
      sections: [
        ...routeBodies["/guides"].sections,
        {
          heading: "All guides",
          links: guides.map((g) => ({ href: `/guides/${g.slug}`, label: g.title, text: g.summary })),
        },
      ],
    },
    title: "Guides — AI, Safety 4.0 and IOSH Training Explained",
    description:
      "In-depth, practitioner-written guides on AI in health and safety, AI risk assessment, Safety 4.0 and IOSH-approved training. Free to read.",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "SafetyTech Academy Guides",
        url: `${BASE}/guides`,
        hasPart: guides.map((g) => ({
          "@type": "Article",
          headline: g.title,
          abstract: g.summary,
          url: `${BASE}/guides/${g.slug}`,
        })),
      },
    ],
  },
  ...guides.map((guide): RouteSeo => {
    const url = `${BASE}/guides/${guide.slug}`;
    return {
      path: `/guides/${guide.slug}`,
      title: guide.metaTitle,
      description: guide.metaDescription,
      ogType: "article",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: guide.title,
          description: guide.metaDescription,
          abstract: guide.summary,
          inLanguage: "en-GB",
          datePublished: guide.updated,
          dateModified: guide.updated,
          mainEntityOfPage: { "@type": "WebPage", "@id": url },
          author: founderLd(),
          publisher: { "@id": `${BASE}/#organization` },
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: guide.faqs.map((f) => ({
            "@type": "Question",
            name: f.question,
            acceptedAnswer: { "@type": "Answer", text: f.answer },
          })),
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: BASE },
            { "@type": "ListItem", position: 2, name: "Guides", item: `${BASE}/guides` },
            { "@type": "ListItem", position: 3, name: guide.shortLabel, item: url },
          ],
        },
      ],
      body: {
        h1: guide.title,
        sections: [
          { heading: "", paragraphs: [guide.summary] },
          { heading: "Key takeaways", bullets: guide.keyTakeaways },
          ...guide.sections.map((s) => ({
            heading: s.heading,
            paragraphs: s.body,
            bullets: s.bullets,
          })),
          { heading: "Frequently asked questions" },
          ...guide.faqs.map((f) => ({ heading: f.question, level: 3 as const, paragraphs: [f.answer] })),
          { heading: "Related guides", links: guideLinks(`/guides/${guide.slug}`) },
          { heading: "Courses", links: courseLinks },
        ],
      },
    };
  }),
];

export async function getPrerenderRoutes(supabaseUrl: string, supabaseKey: string): Promise<RouteSeo[]> {
  const blogRoutes = await getBlogRoutes(supabaseUrl, supabaseKey);
  const routes = [
    // /blog is emitted by getBlogRoutes so its body can list the live posts.
    ...staticRoutes
      .filter((r) => r.path !== "/blog")
      .map((r) => ({ ...r, body: r.body ?? routeBodies[r.path] })),
    ...blogRoutes,
    ...guideRoutes,
  ].map(withSiteWideExtras);
  // Fail the build rather than ship a route that falls back to the homepage
  // body — that duplicate text is what kept pages out of Google's index.
  const missing = routes.filter((r) => !r.body?.h1).map((r) => r.path);
  if (missing.length) {
    throw new Error(`seo-prerender: no body content for ${missing.join(", ")} — add it to scripts/route-bodies.ts`);
  }
  return routes;
}


/** Apply a route's SEO metadata to the built index.html template string. */
export function applyRouteSeo(template: string, route: RouteSeo): string {
  const canonical = route.canonical ?? `${BASE}${route.path}`;
  const ogImage = route.ogImage ?? DEFAULT_OG;
  const ogType = route.ogType ?? "website";
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const t = esc(route.title);
  const d = esc(route.description);

  let html = template;

  // <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`);

  // Simple meta by name/property
  const setAttr = (attr: "name" | "property", key: string, value: string) => {
    const re = new RegExp(
      `<meta ${attr}="${key.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}"[^>]*>`,
    );
    const tag = `<meta ${attr}="${key}" content="${value}" />`;
    if (re.test(html)) html = html.replace(re, tag);
    else html = html.replace(/<\/head>/, `    ${tag}\n  </head>`);
  };

  setAttr("name", "title", t);
  setAttr("name", "description", d);
  setAttr("property", "og:title", t);
  setAttr("property", "og:description", d);
  setAttr("property", "og:url", canonical);
  setAttr("property", "og:image", ogImage);
  setAttr("property", "og:type", ogType);
  setAttr("name", "twitter:title", t);
  setAttr("name", "twitter:description", d);
  setAttr("name", "twitter:url", canonical);
  setAttr("name", "twitter:image", ogImage);

  // Canonical link — replace existing or inject after <title>
  const canonicalTag = `<link rel="canonical" href="${canonical}" />`;
  if (/<link rel="canonical"[^>]*>/.test(html)) {
    html = html.replace(/<link rel="canonical"[^>]*>/, canonicalTag);
  } else {
    html = html.replace(/<\/title>/, `</title>\n    ${canonicalTag}`);
  }

  // hreflang alternates must self-reference this route, not the homepage.
  const setAlternate = (lang: string) => {
    const re = new RegExp(
      `<link rel="alternate" hreflang="${lang.replace("-", "\\-")}"[^>]*>`,
    );
    const tag = `<link rel="alternate" hreflang="${lang}" href="${canonical}" />`;
    if (re.test(html)) html = html.replace(re, tag);
    else html = html.replace(/<\/head>/, `    ${tag}\n  </head>`);
  };
  setAlternate("en");
  setAlternate("x-default");


  // Structured data baked in at build time — visible to crawlers and AI
  // assistants that never execute JavaScript.
  if (route.jsonLd?.length) {
    const blocks = route.jsonLd
      .map(
        (block) =>
          `    <script type="application/ld+json" data-prerendered="${route.path}">${JSON.stringify(block).replace(
            /</g,
            "\\u003c",
          )}</script>`,
      )
      .join("\n");
    html = html.replace(/<\/head>/, `${blocks}\n  </head>`);
  }

  // The template's <noscript> block is the homepage's text. Every other route
  // replaces it with its own H1 and main content, so crawlers and AI
  // assistants that don't run JS see a distinct page rather than a copy of
  // the homepage.
  html = html.replace(/\s*<!-- Rich noscript fallback[\s\S]*?<\/noscript>/, "");
  if (route.body) {
    const nsBlock = `    <noscript>\n${renderBodyHtml(route.body)}\n    </noscript>\n`;
    html = html.replace(/<div id="root"><\/div>/, `${nsBlock}    <div id="root"></div>`);
  }

  return html;

}
