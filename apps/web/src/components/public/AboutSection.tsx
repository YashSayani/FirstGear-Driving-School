import { CheckCircle2 } from 'lucide-react';

interface AboutSectionProps {
  branchName: string;
  cityRegion: string;
}

const PILLARS = [
  'Organized training plans for beginners, licence seekers, and refresher drivers.',
  'Coordinated instructor schedules to avoid double-booked sessions and confusion.',
  'Transparent billing that keeps school charges and government/RTO fees clearly separated.',
  'Practical focus on defensive habits, traffic signals, and responsible road sharing.',
] as const;

export function AboutSection({ branchName, cityRegion }: AboutSectionProps) {
  return (
    <section id="about" className="fgp-section fgp-section-alt" aria-labelledby="fgp-about-heading">
      <div className="fgp-container fgp-about-grid">
        <div className="fgp-about-copy fgp-reveal">
          <p className="fgp-eyebrow">About FirstGear</p>
          <h2 id="fgp-about-heading" className="fgp-h2">
            Modern driving education rooted in clarity and calm instruction.
          </h2>
          <p className="fgp-about-text">
            {branchName} ({cityRegion}) is built to replace scattered phone calls, paper timetables,
            and unclear fee records with a structured, learner-friendly driving school experience.
          </p>
          <p className="fgp-about-text">
            Whether you are holding a steering wheel for the first time, balancing a scooter on
            city roads, or returning after a break, our goal is simple: steady guidance, clear
            communication, and responsible driving habits that last beyond your course.
          </p>
        </div>

        <div className="fgp-about-panel fgp-reveal">
          <h3 className="fgp-about-panel-title">What you can expect</h3>
          <ul className="fgp-pillars-list">
            {PILLARS.map((point) => (
              <li key={point} className="fgp-pillar-item">
                <CheckCircle2 size={18} className="fgp-pillar-icon" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
