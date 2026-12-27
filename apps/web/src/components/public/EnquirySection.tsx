import { useEffect, useState, type FormEvent } from 'react';
import type { PublicCourseDTO } from '@firstgear/shared';
import { AlertCircle, CheckCircle2, Clock, MapPin, Send } from 'lucide-react';
import { ApiClientError, apiRequest } from '../../api/client';
import { formatOperatingHour } from '../../config/publicSite';

interface EnquirySectionProps {
  branchName: string;
  cityRegion: string;
  operatingHours: { start: string; end: string; timezone: string };
  courses: PublicCourseDTO[];
  preselectedCourseCode: string;
}

const INDIAN_MOBILE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;

export function EnquirySection({
  branchName,
  cityRegion,
  operatingHours,
  courses,
  preselectedCourseCode,
}: EnquirySectionProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [message, setMessage] = useState('');
  const [consentGiven, setConsentGiven] = useState(false);
  // Anti-spam honeypot — must remain empty
  const [website, setWebsite] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedCourseCode) {
      setCourseCode(preselectedCourseCode);
    }
  }, [preselectedCourseCode]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name.';
    }
    const normalizedPhone = phone.replace(/\s+/g, ' ').trim();
    if (!INDIAN_MOBILE_REGEX.test(normalizedPhone)) {
      next.phone = 'Enter a valid 10-digit Indian mobile number (starting with 6–9).';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!consentGiven) {
      next.consentGiven = 'Please confirm permission for FirstGear to contact you.';
    }
    return next;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/public/enquiries', {
        method: 'POST',
        body: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(courseCode ? { interestedCourseCode: courseCode } : {}),
          ...(preferredTime.trim() ? { preferredContactTime: preferredTime.trim() } : {}),
          ...(message.trim() ? { message: message.trim() } : {}),
          consentGiven: true,
          website,
        },
      });
      setSuccessMsg(
        res.message || 'Thank you! Your enquiry has been received. Our team will contact you shortly.',
      );
      setFullName('');
      setPhone('');
      setEmail('');
      setPreferredTime('');
      setMessage('');
      setConsentGiven(false);
      setFieldErrors({});
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to submit your enquiry right now. Please try again in a moment.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="fgp-section fgp-section-alt" aria-labelledby="fgp-contact-heading">
      <div className="fgp-container fgp-contact-grid">
        <div className="fgp-contact-info fgp-reveal">
          <p className="fgp-eyebrow">Contact &amp; Enquiry</p>
          <h2 id="fgp-contact-heading" className="fgp-h2">
            Ready to start? Send us an enquiry.
          </h2>
          <p className="fgp-about-text">
            Tell us which course you are interested in and when it suits you to speak. Our team
            will follow up to explain schedule availability, documents, and next steps.
          </p>

          <div className="fgp-contact-details">
            <div className="fgp-contact-detail">
              <div className="fgp-feature-icon" aria-hidden="true">
                <MapPin size={18} />
              </div>
              <div>
                <div className="fgp-detail-label">Branch</div>
                <div className="fgp-detail-value">{branchName}</div>
                <div className="fgp-detail-sub">{cityRegion}</div>
              </div>
            </div>

            <div className="fgp-contact-detail">
              <div className="fgp-feature-icon" aria-hidden="true">
                <Clock size={18} />
              </div>
              <div>
                <div className="fgp-detail-label">Configured Training Hours</div>
                <div className="fgp-detail-value">
                  {formatOperatingHour(operatingHours.start)} –{' '}
                  {formatOperatingHour(operatingHours.end)} IST
                </div>
                <div className="fgp-detail-sub">Timezone: {operatingHours.timezone}</div>
              </div>
            </div>
          </div>

          <p className="fgp-contact-note">
            Submitting an enquiry does not automatically reserve a slot or confirm enrolment. Our
            front-desk team will contact you directly.
          </p>
        </div>

        <div className="fgp-enquiry-card fgp-reveal">
          {successMsg ? (
            <div className="fgp-enquiry-success" role="status" aria-live="polite">
              <CheckCircle2 size={32} className="fgp-success-icon" aria-hidden="true" />
              <h3 className="fgp-h3">Enquiry received</h3>
              <p>{successMsg}</p>
              <button
                type="button"
                className="fgp-btn-outline-dark"
                onClick={() => setSuccessMsg(null)}
              >
                Submit another enquiry
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="fgp-form">
              <h3 className="fgp-form-title">Enquire Now</h3>

              {error && (
                <div className="fg-alert fg-alert-error" role="alert">
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {/* Anti-spam honeypot hidden from real users & screen readers */}
              <div className="fgp-honeypot" aria-hidden="true">
                <label htmlFor="pub-website">Website</label>
                <input
                  id="pub-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div className="fgp-form-grid-2">
                <div className="fg-field">
                  <label className="fg-label" htmlFor="pub-name">
                    Full Name <span className="fgp-req">*</span>
                  </label>
                  <input
                    id="pub-name"
                    className="fg-input"
                    required
                    autoComplete="name"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                  {fieldErrors.fullName && (
                    <span className="fgp-field-error" role="alert">{fieldErrors.fullName}</span>
                  )}
                </div>

                <div className="fg-field">
                  <label className="fg-label" htmlFor="pub-phone">
                    Mobile Number <span className="fgp-req">*</span>
                  </label>
                  <input
                    id="pub-phone"
                    type="tel"
                    inputMode="tel"
                    className="fg-input"
                    required
                    placeholder="e.g., 9876543210"
                    autoComplete="tel"
                    aria-invalid={Boolean(fieldErrors.phone)}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  {fieldErrors.phone && (
                    <span className="fgp-field-error" role="alert">{fieldErrors.phone}</span>
                  )}
                </div>
              </div>

              <div className="fgp-form-grid-2">
                <div className="fg-field">
                  <label className="fg-label" htmlFor="pub-email">
                    Email (optional)
                  </label>
                  <input
                    id="pub-email"
                    type="email"
                    className="fg-input"
                    autoComplete="email"
                    placeholder="you@example.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {fieldErrors.email && (
                    <span className="fgp-field-error" role="alert">{fieldErrors.email}</span>
                  )}
                </div>

                <div className="fg-field">
                  <label className="fg-label" htmlFor="pub-course">
                    Course of Interest
                  </label>
                  <select
                    id="pub-course"
                    className="fg-select"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                  >
                    <option value="">Not sure yet</option>
                    {courses.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="pub-time">
                  Preferred Contact Time (optional)
                </label>
                <input
                  id="pub-time"
                  className="fg-input"
                  placeholder="e.g., Morning 9–11 AM or Evening 5–7 PM"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                />
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="pub-message">
                  Message (optional)
                </label>
                <textarea
                  id="pub-message"
                  className="fg-textarea"
                  rows={3}
                  placeholder="Questions about pickup, licence assistance, or timing…"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>

              <div>
                <label className="fgp-consent">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    aria-invalid={Boolean(fieldErrors.consentGiven)}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                  />
                  <span>
                    I consent to FirstGear contacting me regarding this enquiry.{' '}
                    <span className="fgp-req">*</span>
                  </span>
                </label>
                {fieldErrors.consentGiven && (
                  <span className="fgp-field-error" role="alert">{fieldErrors.consentGiven}</span>
                )}
              </div>

              <button type="submit" className="fgp-btn-amber lg full" disabled={submitting}>
                <Send size={16} aria-hidden="true" />
                <span>{submitting ? 'Sending enquiry…' : 'Submit Enquiry'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
