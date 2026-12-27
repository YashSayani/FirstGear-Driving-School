import {
  Bike,
  BookOpenCheck,
  CalendarCheck,
  HeadphonesIcon,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PUBLIC_FEATURES } from '../../config/publicSite';

const ICONS = {
  'structured-courses': BookOpenCheck,
  'instructor-led': UserCheck,
  'two-and-four': Bike,
  'organized-scheduling': CalendarCheck,
  'learner-focused': ShieldCheck,
  'admin-support': HeadphonesIcon,
} as const;

export function FeaturesSection() {
  return (
    <section className="fgp-section fgp-section-alt" aria-labelledby="fgp-why-heading">
      <div className="fgp-container">
        <div className="fgp-section-head">
          <p className="fgp-eyebrow">Why Choose FirstGear</p>
          <h2 id="fgp-why-heading" className="fgp-h2">
            Thoughtfully structured training, built around safety and clarity.
          </h2>
          <p className="fgp-section-sub">
            From your first enquiry to structured practical sessions, FirstGear keeps every step
            organized for learners and families.
          </p>
        </div>

        <div className="fgp-features-grid">
          {PUBLIC_FEATURES.map((item) => {
            const Icon = ICONS[item.id];
            return (
              <article key={item.id} className="fgp-feature-item fgp-reveal">
                <div className="fgp-feature-icon" aria-hidden="true">
                  <Icon size={20} />
                </div>
                <h3 className="fgp-feature-title">{item.title}</h3>
                <p className="fgp-feature-desc">{item.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
