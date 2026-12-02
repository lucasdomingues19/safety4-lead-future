import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, Navigate, useParams } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import Index from "./pages/Index";
import { ProtectedRoute } from "./components/ProtectedRoute";
const WhatsAppButton = lazy(() => import("./components/WhatsAppButton").then(m => ({ default: m.WhatsAppButton })));
const ChatWidget = lazy(() => import("./components/ChatWidget").then(m => ({ default: m.ChatWidget })));
const GovernanceReadinessGate = lazy(() => import("./components/GovernanceReadinessGate"));
const CookieConsent = lazy(() => import("./components/CookieConsent"));

// Lazy load pages for better performance


const EBook = lazy(() => import("./pages/EBook"));
const Contact = lazy(() => import("./pages/Contact"));
const FAQ = lazy(() => import("./pages/FAQ"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const VerifyCertificate = lazy(() => import("./pages/VerifyCertificate"));
const LinkedInCallback = lazy(() => import("./pages/LinkedInCallback"));

const NotFound = lazy(() => import("./pages/NotFound"));
const AntiPiracyPolicy = lazy(() => import("./pages/AntiPiracyPolicy"));
const CookiesPolicy = lazy(() => import("./pages/CookiesPolicy"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsConditions = lazy(() => import("./pages/TermsConditions"));
const Auth = lazy(() => import("./pages/Auth"));
const Admin = lazy(() => import("./pages/Admin"));
const Scorecard = lazy(() => import("./pages/Scorecard"));
const Syllabus = lazy(() => import("./pages/Syllabus"));
const Courses = lazy(() => import("./pages/Courses"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const ForProfessionals = lazy(() => import("./pages/ForProfessionals"));

const Cohort = lazy(() => import("./pages/Cohort"));
const CaseStudies = lazy(() => import("./pages/CaseStudies"));
const Enroll = lazy(() => import("./pages/Enroll"));
const AIFundamentals = lazy(() => import("./pages/AIFundamentals"));
const CopilotEHS = lazy(() => import("./pages/CopilotEHS"));
const GovernanceReadiness = lazy(() => import("./pages/GovernanceReadiness"));
const GuidesHub = lazy(() => import("./pages/Guides"));
const GuidePage = lazy(() => import("./pages/Guide"));
const ProposalPage = lazy(() => import("./pages/Proposal"));
const Events = lazy(() => import("./pages/Events"));
const EventPage = lazy(() => import("./pages/EventPage"));
const IncidentInvestigationsEvent = lazy(() => import("./pages/IncidentInvestigationsEvent"));
const Brochure = lazy(() => import("./pages/BrochureInteractive"));

// Learning platform (LMS)
const LearnAuth = lazy(() => import("./pages/learn/LearnAuth"));
const ResetPassword = lazy(() => import("./pages/learn/ResetPassword"));
const AuthConfirm = lazy(() => import("./pages/learn/AuthConfirm"));
const WelcomeLink = lazy(() => import("./pages/learn/WelcomeLink"));
const LmsInterface = lazy(() => import("./pages/learn/LmsInterface"));
const CourseView = lazy(() => import("./pages/learn/CourseView"));
const LessonView = lazy(() => import("./pages/learn/LessonView"));
const FinalAssessmentView = lazy(() => import("./pages/learn/FinalAssessmentView"));
const CourseManager = lazy(() => import("./pages/admin/CourseManager"));

// Student platform
const Dashboard = lazy(() => import("./pages/Dashboard"));
const EnrollmentCheckout = lazy(() => import("./pages/student/EnrollmentCheckout"));
const Support = lazy(() => import("./pages/Support"));



// Loading fallback component
const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-black">
    <div className="text-white text-xl">Loading...</div>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 10, // 10 minutes
    },
  },
});

// React Router keeps the browser's scroll position across client-side
// navigations by default, so clicking a link near the bottom of a page
// (e.g. a Related Courses card) lands on the new page still scrolled
// down. Reset to the top on every route change, unless the URL carries
// a hash — pages with their own hash-scroll behavior (e.g. #waitlist)
// handle that themselves.
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);
  return null;
};

// Floating widgets/popups — hidden on private proposal pages and inside the
// LMS (learner pages, checkout and the course builder), where they cover the player,
// and on certificate verification pages, which employers open to check a credential.
const GlobalWidgets = () => {
  const { pathname } = useLocation();
  // Trackers never load inside the LMS app (see index.html), so the cookie
  // banner is only needed on public pages.
  const consent = /^\/(learn|student|admin)(\/|$)/.test(pathname) ? null : (
    <Suspense fallback={null}><CookieConsent /></Suspense>
  );
  if (/^\/(proposal|learn|student|admin\/courses|verify)/.test(pathname)) return consent;
  return (
    <Suspense fallback={null}>
      {consent}
      <WhatsAppButton />
      <GovernanceReadinessGate />
      <ChatWidget />
    </Suspense>
  );
};

const OldProposalRedirect = () => {
  const { token } = useParams<{ token: string }>();
  return <Navigate to={`/proposal_${token}`} replace />;
};

// React Router params must be a whole path segment, so `/proposal_:token`
// never matches. Match the single segment and parse the prefix ourselves.
const RESERVED_SLUGS = ['for-professionals', 'about-us', 'courses', 'contact', 'guides', 'learn', 'admin', 'privacy', 'terms', 'anti-piracy', 'blog', 'blog-page', 'faq'];

const ProposalSlugRoute = () => {
  const { slug } = useParams<{ slug: string }>();

  // Exclude reserved slugs from being treated as proposal slugs
  if (RESERVED_SLUGS.includes(slug || '')) {
    return <NotFound />;
  }

  if (slug?.startsWith("proposal_") && slug.length > "proposal_".length) {
    return <ProposalPage token={slug.slice("proposal_".length)} />;
  }
  return <NotFound />;
};


const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Index />} />
            
            <Route path="/certification" element={<Navigate to="/elearning#accreditation" replace />} />
            <Route path="/ebook" element={<EBook />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/verify/:certificateNumber" element={<VerifyCertificate />} />
            <Route path="/verify" element={<VerifyCertificate />} />
            <Route path="/linkedin-callback" element={<LinkedInCallback />} />
            
            <Route path="/anti-piracy-policy" element={<AntiPiracyPolicy />} />
            <Route path="/cookies-policy" element={<CookiesPolicy />} />
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/terms-conditions" element={<TermsConditions />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/scorecard" element={<Scorecard />} />
            <Route path="/assess-readiness" element={<Scorecard />} />
            <Route path="/elearning" element={<Syllabus />} />
            <Route path="/syllabus" element={<Syllabus />} />
            <Route path="/offer" element={<Navigate to="/courses" replace />} />
            <Route path="/pricing" element={<Navigate to="/courses" replace />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/about-us" element={<AboutUs />} />
            <Route path="/for-professionals" element={<ForProfessionals />} />
            <Route path="/teacher/lucas-domingues" element={<Navigate to="/about-us" replace />} />

            <Route path="/accelerator" element={<Cohort />} />
            <Route path="/case-studies" element={<CaseStudies />} />
            <Route path="/enrol" element={<Enroll />} />
            <Route path="/ai-fundamentals" element={<AIFundamentals />} />
            <Route path="/copilot-for-ehs" element={<CopilotEHS />} />
            <Route path="/governance-readiness" element={<GovernanceReadiness />} />
            <Route path="/guides" element={<GuidesHub />} />
            <Route path="/guides/:slug" element={<GuidePage />} />
            <Route path="/events/incident-investigations-copilot" element={<IncidentInvestigationsEvent />} />
            <Route path="/events/copilot-hse" element={<EventPage />} />
            <Route path="/events/copilot-hse-30-september" element={<EventPage past />} />
            <Route path="/events" element={<Events />} />
            <Route path="/brochure" element={<Brochure />} />
            <Route path="/proposal_:token" element={<ProposalPage />} />
            <Route path="/proposal/:token" element={<OldProposalRedirect />} />


            <Route path="/learn/auth" element={<LearnAuth />} />
            <Route path="/learn/reset-password" element={<ResetPassword />} />
            <Route path="/learn/auth/confirm" element={<AuthConfirm />} />
            <Route path="/learn/welcome" element={<WelcomeLink />} />
            <Route path="/learn" element={<ProtectedRoute><LmsInterface /></ProtectedRoute>} />
            <Route path="/learn/:courseSlug" element={<ProtectedRoute><CourseView /></ProtectedRoute>} />
            <Route path="/learn/:courseSlug/lesson/:lessonId" element={<ProtectedRoute><LessonView /></ProtectedRoute>} />
            <Route path="/learn/:courseSlug/final-assessment" element={<ProtectedRoute><FinalAssessmentView /></ProtectedRoute>} />
            <Route path="/admin/courses" element={<CourseManager />} />
            <Route path="/admin/courses/:courseId" element={<CourseManager />} />

            {/* Student Learning Platform */}
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/student/courses" element={<Navigate to="/learn" replace />} />
            <Route path="/student/checkout/:id" element={<EnrollmentCheckout />} />
            <Route path="/support" element={<Support />} />

            {/* Catch-all route for proposal slugs - must be last before wildcard */}
            <Route path="/:slug" element={<ProposalSlugRoute />} />
            <Route path="*" element={<NotFound />} />

          </Routes>
        </Suspense>
        <GlobalWidgets />
      </BrowserRouter>
      <Analytics />
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
