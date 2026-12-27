import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { PUBLIC_FAQS } from '../../config/publicSite';

export function FAQSection() {
  const [openId, setOpenId] = useState<string>(PUBLIC_FAQS[0].id);

  return (
    <section id="faq" className="fgp-section" aria-labelledby="fgp-faq-heading">
      <div className="fgp-container fgp-faq-wrap">
        <div className="fgp-section-head">
          <p className="fgp-eyebrow">FAQ</p>
          <h2 id="fgp-faq-heading" className="fgp-h2">
            Frequently asked questions
          </h2>
          <p className="fgp-section-sub">
            Clear answers based on our current courses and school policies.
          </p>
        </div>

        <div className="fgp-faq-list">
          {PUBLIC_FAQS.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `${item.id}-panel`;
            return (
              <div key={item.id} className={`fgp-faq-item${isOpen ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="fgp-faq-trigger"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenId(isOpen ? '' : item.id)}
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`fgp-faq-chevron${isOpen ? ' is-open' : ''}`}
                  />
                </button>
                {isOpen && (
                  <div id={panelId} className="fgp-faq-panel" role="region" aria-label={item.question}>
                    <p>{item.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
