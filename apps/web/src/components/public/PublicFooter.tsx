import { Link } from 'react-router-dom';
import type { PublicCourseDTO } from '@firstgear/shared';
import { formatOperatingHour } from '../../config/publicSite';
import { Brand } from '../Brand';

interface PublicFooterProps {
  branchName: string;
  cityRegion: string;
  operatingHours: { start: string; end: string; timezone: string };
  courses: PublicCourseDTO[];
  onNavigateSection: (sectionId: string) => void;
  onSelectCourse: (courseCode: string) => void;
}

export function PublicFooter({
  branchName,
  cityRegion,
  operatingHours,
  courses,
  onNavigateSection,
  onSelectCourse,
}: PublicFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="fgp-footer">
      <div className="fgp-container fgp-footer-grid">
        <div className="fgp-footer-brand">
          <Brand darkSurface />
          <p className="fgp-footer-desc">
            Structured two-wheeler and four-wheeler driving lessons with organized scheduling and
            calm, instructor-led guidance.
          </p>
        </div>

        <div>
          <h3 className="fgp-footer-heading">Quick Links</h3>
          <ul className="fgp-footer-list">
            {[
              { id: 'home', label: 'Home' },
              { id: 'courses', label: 'Our Courses' },
              { id: 'how-it-works', label: 'How It Works' },
              { id: 'about', label: 'About Us' },
              { id: 'faq', label: 'FAQ' },
              { id: 'contact', label: 'Contact & Enquiry' },
            ].map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateSection(item.id);
                  }}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="fgp-footer-heading">Courses</h3>
          <ul className="fgp-footer-list">
            {courses.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  className="fgp-footer-btn-link"
                  onClick={() => onSelectCourse(c.code)}
                >
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="fgp-footer-heading">Branch &amp; Access</h3>
          <p className="fgp-footer-meta">
            <strong>{branchName}</strong>
            <br />
            {cityRegion}
            <br />
            {formatOperatingHour(operatingHours.start)} –{' '}
            {formatOperatingHour(operatingHours.end)} IST
          </p>
          <Link to="/login" className="fgp-footer-login">
            Staff &amp; Portal Login →
          </Link>
        </div>
      </div>

      <div className="fgp-footer-bottom">
        <div className="fgp-container fgp-footer-bottom-inner">
          <span>© {year} FirstGear Driving School. All rights reserved.</span>
          <span>Use the enquiry form for verified school contact &amp; admissions support.</span>
        </div>
      </div>
    </footer>
  );
}
