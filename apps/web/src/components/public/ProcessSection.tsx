import { PUBLIC_STEPS } from '../../config/publicSite';

export function ProcessSection() {
  return (
    <section id="how-it-works" className="fgp-section fgp-section-dark" aria-labelledby="fgp-process-heading">
      <div className="fgp-container">
        <div className="fgp-section-head">
          <p className="fgp-eyebrow light">How It Works</p>
          <h2 id="fgp-process-heading" className="fgp-h2 light">
            Four clear steps to get on the road.
          </h2>
          <p className="fgp-section-sub light">
            Every enrolment is confirmed directly by our school team so you get accurate guidance
            before training begins.
          </p>
        </div>

        <ol className="fgp-steps-grid">
          {PUBLIC_STEPS.map((item) => (
            <li key={item.step} className="fgp-step-card fgp-reveal">
              <div className="fgp-step-num fg-tnum">{item.step}</div>
              <h3 className="fgp-step-title">{item.title}</h3>
              <p className="fgp-step-desc">{item.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
