import { ArrowRight, Bike, Car } from 'lucide-react';

interface VehicleSectionProps {
  onSelectCategory: (courseCode: string) => void;
}

export function VehicleSection({ onSelectCategory }: VehicleSectionProps) {
  return (
    <section className="fgp-section" aria-labelledby="fgp-vehicles-heading">
      <div className="fgp-container">
        <div className="fgp-section-head">
          <p className="fgp-eyebrow">Learning Experience</p>
          <h2 id="fgp-vehicles-heading" className="fgp-h2">
            Dedicated training across two-wheelers and four-wheelers.
          </h2>
          <p className="fgp-section-sub">
            Choose the category that fits your goal. Every session focuses on safe posture, road
            awareness, and steady hands-on confidence.
          </p>
        </div>

        <div className="fgp-vehicles-grid">
          <article className="fgp-vehicle-card fgp-reveal">
            <div className="fgp-vehicle-media">
              <img
                src="/images/vehicle-car.jpg"
                alt="Compact hatchback car on a calm tree-lined city road for four-wheeler driving lessons"
                loading="lazy"
                className="fgp-vehicle-img"
              />
            </div>
            <div className="fgp-vehicle-body">
              <div className="fgp-course-badge">
                <Car size={14} aria-hidden="true" />
                <span>Four-Wheeler Training</span>
              </div>
              <h3 className="fgp-vehicle-title">Dual-Control Car Learning</h3>
              <p className="fgp-vehicle-desc">
                Practice steering control, clutch and gear transitions, traffic judgment, and
                parking with instructor supervision inside calm city routes and training areas.
              </p>
              <button
                type="button"
                className="fgp-text-cta"
                onClick={() => onSelectCategory('CAR-LEARNER')}
              >
                <span>Enquire for Car courses</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </article>

          <article className="fgp-vehicle-card fgp-reveal">
            <div className="fgp-vehicle-media">
              <img
                src="/images/vehicle-scooter.jpg"
                alt="Rider wearing a helmet on an automatic scooter along a quiet tree-lined street"
                loading="lazy"
                className="fgp-vehicle-img"
              />
            </div>
            <div className="fgp-vehicle-body">
              <div className="fgp-course-badge">
                <Bike size={14} aria-hidden="true" />
                <span>Two-Wheeler Training</span>
              </div>
              <h3 className="fgp-vehicle-title">Scooter Riding &amp; Road Safety</h3>
              <p className="fgp-vehicle-desc">
                Build balance, braking confidence, lane discipline, and road-sign awareness through
                structured 30-minute scooter sessions tailored for beginners.
              </p>
              <button
                type="button"
                className="fgp-text-cta"
                onClick={() => onSelectCategory('TWO-WHEELER')}
              >
                <span>Enquire for Two-Wheeler</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
