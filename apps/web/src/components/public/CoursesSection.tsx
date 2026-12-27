import type { PublicCourseDTO } from '@firstgear/shared';
import { ArrowRight, Bike, Car, Clock } from 'lucide-react';
import { formatInrPaise } from '../../api/client';

interface CoursesSectionProps {
  courses: PublicCourseDTO[];
  loading: boolean;
  onSelectCourse: (courseCode: string) => void;
}

export function CoursesSection({ courses, loading, onSelectCourse }: CoursesSectionProps) {
  return (
    <section id="courses" className="fgp-section" aria-labelledby="fgp-courses-heading">
      <div className="fgp-container">
        <div className="fgp-section-head row">
          <div>
            <p className="fgp-eyebrow">Our Courses</p>
            <h2 id="fgp-courses-heading" className="fgp-h2">
              Find the right training track for your stage.
            </h2>
          </div>
          <p className="fgp-section-sub right">
            Displayed pricing reflects currently configured course fees. Final terms, applicable
            taxes, and government/RTO charges are confirmed during enrolment.
          </p>
        </div>

        {loading && courses.length === 0 ? (
          <div className="fgp-courses-grid" role="status" aria-live="polite" aria-label="Loading courses">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="fgp-course-card">
                <div className="fg-skeleton" style={{ width: '40%' }} />
                <div className="fg-skeleton" style={{ width: '75%', height: 22 }} />
                <div className="fg-skeleton" style={{ height: 48 }} />
              </div>
            ))}
          </div>
        ) : (
          <div className="fgp-courses-grid">
            {courses.map((course) => {
              const isTwoWheeler = course.vehicleCategory === 'TWO_WHEELER';
              const isFeatured = course.code === 'CAR-LICENCE';
              return (
                <article
                  key={course.code}
                  className={`fgp-course-card fgp-reveal${isFeatured ? ' is-featured' : ''}`}
                >
                  <div className="fgp-course-top">
                    <span className="fgp-course-badge">
                      {isTwoWheeler ? (
                        <Bike size={14} aria-hidden="true" />
                      ) : (
                        <Car size={14} aria-hidden="true" />
                      )}
                      <span>{isTwoWheeler ? 'Two-Wheeler' : 'Four-Wheeler'}</span>
                    </span>
                    {isFeatured && <span className="fgp-course-tag">Includes licence help</span>}
                  </div>

                  <h3 className="fgp-course-name">{course.name}</h3>
                  {course.description && (
                    <p className="fgp-course-desc">{course.description}</p>
                  )}

                  <div className="fgp-course-meta">
                    <div className="fgp-course-price fg-tnum">
                      {formatInrPaise(course.basePricePaise)}
                      {course.code === 'REFRESHER' && (
                        <span className="fgp-course-unit"> / lesson</span>
                      )}
                    </div>
                    <div className="fgp-course-duration fg-tnum">
                      <Clock size={14} aria-hidden="true" />
                      <span>{course.lessonDurationMinutes} min / lesson</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`fgp-course-cta${isFeatured ? ' primary' : ''}`}
                    onClick={() => onSelectCourse(course.code)}
                  >
                    <span>Enquire about {course.name}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
