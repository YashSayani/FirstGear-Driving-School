import { ArrowRight, Clock, MapPin } from 'lucide-react';
import { formatOperatingHour } from '../../config/publicSite';
import { RoadArt } from '../Brand';

interface HeroSectionProps {
  branchName: string;
  cityRegion: string;
  operatingHours: { start: string; end: string; timezone: string };
  onExploreCourses: () => void;
  onEnquireNow: () => void;
}

export function HeroSection({
  branchName,
  cityRegion,
  operatingHours,
  onExploreCourses,
  onEnquireNow,
}: HeroSectionProps) {
  return (
    <section id="home" className="fgp-hero" aria-labelledby="fgp-hero-heading">
      <div className="fgp-hero-media" aria-hidden="true">
        <img
          src="/images/hero-driving.jpg"
          alt=""
          className="fgp-hero-img"
          loading="eager"
          decoding="async"
        />
        <div className="fgp-hero-scrim" />
        <div className="fgp-hero-road-overlay">
          <RoadArt />
        </div>
      </div>

      <div className="fgp-container fgp-hero-content">
        <div className="fgp-hero-copy">
          <p className="fgp-eyebrow light">
            <MapPin size={14} aria-hidden="true" />
            <span>{branchName} · {cityRegion}</span>
          </p>
          <h1 id="fgp-hero-heading" className="fgp-hero-title">
            Your Journey to Confident Driving Starts Here.
          </h1>
          <p className="fgp-hero-subtitle">
            Learn with structured driving lessons, instructor-led guidance, and a learning
            experience designed to help you become a confident and responsible driver.
          </p>

          <div className="fgp-hero-ctas">
            <button type="button" className="fgp-btn-amber lg" onClick={onExploreCourses}>
              <span>Explore Courses</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className="fgp-btn-ghost-light lg" onClick={onEnquireNow}>
              Enquire Now
            </button>
          </div>

          <div className="fgp-hero-meta" aria-label="School highlights">
            <span className="fgp-hero-meta-item">
              <Clock size={15} aria-hidden="true" />
              <span>
                Training hours: {formatOperatingHour(operatingHours.start)} –{' '}
                {formatOperatingHour(operatingHours.end)} IST
              </span>
            </span>
            <span className="fgp-hero-meta-dot" aria-hidden="true" />
            <span className="fgp-hero-meta-item">Two-Wheeler &amp; Four-Wheeler</span>
          </div>
        </div>
      </div>
    </section>
  );
}
