import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import { getRoleHomePath, type PublicSiteInfoDTO } from '@firstgear/shared';
import { apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AboutSection } from '../components/public/AboutSection';
import { CoursesSection } from '../components/public/CoursesSection';
import { EnquirySection } from '../components/public/EnquirySection';
import { FAQSection } from '../components/public/FAQSection';
import { FeaturesSection } from '../components/public/FeaturesSection';
import { HeroSection } from '../components/public/HeroSection';
import { ProcessSection } from '../components/public/ProcessSection';
import { PublicFooter } from '../components/public/PublicFooter';
import { PublicNavbar } from '../components/public/PublicNavbar';
import { VehicleSection } from '../components/public/VehicleSection';
import { PUBLIC_SITE_DEFAULTS } from '../config/publicSite';
import '../styles/public.css';

const OBSERVED_SECTION_IDS = ['home', 'courses', 'how-it-works', 'about', 'contact'] as const;

export function PublicLandingPage() {
  const { session, isLoading: authLoading, activeRole, needsWorkspaceChoice } = useAuth();

  const [siteInfo, setSiteInfo] = useState<PublicSiteInfoDTO>({
    branchName: PUBLIC_SITE_DEFAULTS.branchName,
    cityRegion: PUBLIC_SITE_DEFAULTS.cityRegion,
    operatingHours: PUBLIC_SITE_DEFAULTS.operatingHours,
    courses: PUBLIC_SITE_DEFAULTS.fallbackCourses,
  });
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<string>('home');
  const [preselectedCourseCode, setPreselectedCourseCode] = useState<string>('');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const didFetchSiteInfoRef = useRef(false);

  // Load verified public-safe branch & course config (no auth required; deduped in StrictMode)
  useEffect(() => {
    if (didFetchSiteInfoRef.current) return;
    didFetchSiteInfoRef.current = true;
    setCoursesLoading(true);
    apiRequest<{ data: PublicSiteInfoDTO }>('/public/site-info')
      .then((res) => {
        if (!res?.data) return;
        setSiteInfo({
          branchName: res.data.branchName || PUBLIC_SITE_DEFAULTS.branchName,
          cityRegion: res.data.cityRegion || PUBLIC_SITE_DEFAULTS.cityRegion,
          operatingHours: res.data.operatingHours || PUBLIC_SITE_DEFAULTS.operatingHours,
          courses:
            Array.isArray(res.data.courses) && res.data.courses.length > 0
              ? res.data.courses
              : PUBLIC_SITE_DEFAULTS.fallbackCourses,
        });
      })
      .catch(() => {
        // Keep safe verified baseline if API is temporarily unreachable
      })
      .finally(() => {
        setCoursesLoading(false);
      });
  }, []);

  // Track back-to-top visibility
  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 520);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Active nav section scroll-spy
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const elements = OBSERVED_SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const top = visible[0];
        if (top?.target?.id) {
          setActiveSection(top.target.id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.25, 0.5] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Subtle scroll-reveal observer (falls back to immediately visible in reduced-motion or jsdom)
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('.fgp-reveal'));
    if (targets.length === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const revealIfInView = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= window.innerHeight * 1.05) {
        el.classList.add('is-visible');
        return true;
      }
      return false;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '80px 0px -4% 0px', threshold: 0.01 },
    );

    targets.forEach((el) => {
      if (!revealIfInView(el)) {
        observer.observe(el);
      }
    });
    return () => observer.disconnect();
  }, [siteInfo.courses.length, coursesLoading]);

  const scrollToSection = useCallback((sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (!target) return;
    setActiveSection(sectionId);
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    }
  }, []);

  const handleSelectCourse = useCallback(
    (courseCode: string) => {
      setPreselectedCourseCode(courseCode);
      scrollToSection('contact');
    },
    [scrollToSection],
  );

  // Authenticated users visiting "/" go straight to their server-verified role home
  if (!authLoading && session) {
    if (session.user.mustChangePassword) return <Navigate to="/change-password" replace />;
    if (needsWorkspaceChoice) return <Navigate to="/choose-workspace" replace />;
    return <Navigate to={getRoleHomePath(activeRole)} replace />;
  }

  return (
    <div className="fgp-page">
      <a href="#fgp-main" className="fgp-skip-link">
        Skip to main content
      </a>

      <PublicNavbar activeSection={activeSection} onNavigateSection={scrollToSection} />

      <main id="fgp-main">
        <HeroSection
          branchName={siteInfo.branchName}
          cityRegion={siteInfo.cityRegion}
          operatingHours={siteInfo.operatingHours}
          onExploreCourses={() => scrollToSection('courses')}
          onEnquireNow={() => scrollToSection('contact')}
        />

        <FeaturesSection />

        <CoursesSection
          courses={siteInfo.courses}
          loading={coursesLoading}
          onSelectCourse={handleSelectCourse}
        />

        <ProcessSection />

        <VehicleSection onSelectCategory={handleSelectCourse} />

        <AboutSection branchName={siteInfo.branchName} cityRegion={siteInfo.cityRegion} />

        <FAQSection />

        <EnquirySection
          branchName={siteInfo.branchName}
          cityRegion={siteInfo.cityRegion}
          operatingHours={siteInfo.operatingHours}
          courses={siteInfo.courses}
          preselectedCourseCode={preselectedCourseCode}
        />
      </main>

      <PublicFooter
        branchName={siteInfo.branchName}
        cityRegion={siteInfo.cityRegion}
        operatingHours={siteInfo.operatingHours}
        courses={siteInfo.courses}
        onNavigateSection={scrollToSection}
        onSelectCourse={handleSelectCourse}
      />

      {showBackToTop && (
        <button
          type="button"
          className="fgp-back-to-top"
          aria-label="Back to top"
          onClick={() => scrollToSection('home')}
        >
          <ArrowUp size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
