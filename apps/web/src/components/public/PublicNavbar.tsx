import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, Menu, X } from 'lucide-react';
import { Brand } from '../Brand';

const NAV_LINKS = [
  { id: 'home', label: 'Home' },
  { id: 'courses', label: 'Our Courses' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'about', label: 'About Us' },
  { id: 'contact', label: 'Contact' },
] as const;

interface PublicNavbarProps {
  activeSection: string;
  onNavigateSection: (sectionId: string) => void;
}

export function PublicNavbar({ activeSection, onNavigateSection }: PublicNavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 960) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

  const handleLinkClick = (id: string) => {
    setMenuOpen(false);
    onNavigateSection(id);
  };

  return (
    <header className={`fgp-nav${scrolled ? ' is-scrolled' : ''}`}>
      <div className="fgp-container fgp-nav-inner">
        <a
          href="#home"
          className="fgp-nav-brand"
          aria-label="FirstGear Driving School home"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('home');
          }}
        >
          <Brand darkSurface={!scrolled} />
        </a>

        <nav className="fgp-nav-links" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`fgp-nav-link${activeSection === item.id ? ' is-active' : ''}`}
              aria-current={activeSection === item.id ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(item.id);
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="fgp-nav-actions">
          <Link to="/login" className="fgp-btn-login">
            <LogIn size={15} aria-hidden="true" />
            <span>Staff Login</span>
          </Link>
          <a
            href="#contact"
            className="fgp-btn-amber"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('contact');
            }}
          >
            Enquire Now
          </a>
        </div>

        <button
          type="button"
          className="fgp-nav-toggle"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="fgp-mobile-menu"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>

      {menuOpen && (
        <div id="fgp-mobile-menu" className="fgp-mobile-menu" role="navigation" aria-label="Mobile navigation">
          {NAV_LINKS.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`fgp-mobile-link${activeSection === item.id ? ' is-active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(item.id);
              }}
            >
              {item.label}
            </a>
          ))}
          <div className="fgp-mobile-actions">
            <Link to="/login" className="fgp-btn-outline-dark" onClick={() => setMenuOpen(false)}>
              <LogIn size={16} aria-hidden="true" />
              <span>Staff Login</span>
            </Link>
            <a
              href="#contact"
              className="fgp-btn-amber"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('contact');
              }}
            >
              Enquire Now
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
