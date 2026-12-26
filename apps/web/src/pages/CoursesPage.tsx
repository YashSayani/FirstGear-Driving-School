import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  PERMISSIONS,
  type CourseDTO,
  type VehicleCategory,
} from '@firstgear/shared';
import { AlertCircle, Plus } from 'lucide-react';
import { ApiClientError, apiRequest, formatInrPaise } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

export function CoursesPage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.COURSE_READ);
  const canManage = hasPermission(PERMISSIONS.COURSE_MANAGE);

  const [courses, setCourses] = useState<CourseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory>('CAR');
  const [priceRupees, setPriceRupees] = useState('7500');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [practicalQty, setPracticalQty] = useState('20');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: CourseDTO[] }>('/courses');
      setCourses(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load courses.');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  if (!canRead) return <ForbiddenPage />;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const priceNum = Number(priceRupees);
      if (!Number.isFinite(priceNum) || priceNum < 0) {
        setFormError('Enter a valid non-negative price in rupees.');
        setSubmitting(false);
        return;
      }
      await apiRequest('/courses', {
        method: 'POST',
        body: {
          code: code.trim().toUpperCase(),
          name: name.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          vehicleCategory,
          basePricePaise: Math.round(priceNum * 100),
          lessonDurationMinutes: Number(durationMinutes),
          entitlements: [{ entitlementType: 'PRACTICAL', quantity: Number(practicalQty) }],
        },
      });
      setShowCreate(false);
      setCode('');
      setName('');
      setDescription('');
      setFeedback('Course added. Price changes apply to new enrolments only.');
      await loadCourses();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to create course.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Courses</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            Configurable packages. Enrolments snapshot price and entitlements at purchase time.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            className="fg-btn fg-btn-primary"
            onClick={() => {
              setFormError(null);
              setShowCreate(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Add course</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="fg-alert fg-alert-success" role="status">
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="fg-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '40%' }} />
          <div className="fg-skeleton" />
        </div>
      ) : courses.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No courses configured</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Add your first driving course package to begin enrolling learners.
          </p>
        </div>
      ) : (
        <div className="fg-grid-cards">
          {courses.map((course) => (
            <div key={course.id} className="fg-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span className="fg-small fg-muted">{course.code}</span>
                <StatusBadge
                  tone={course.isActive ? 'success' : 'warning'}
                  label={course.isActive ? 'Active' : 'Inactive'}
                />
              </div>
              <h2 className="fg-h2" style={{ marginTop: 8 }}>
                {course.name}
              </h2>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--fg-primary)', marginTop: 6 }}>
                {formatInrPaise(course.basePricePaise)}
              </div>
              <div className="fg-small fg-muted" style={{ marginTop: 4 }}>
                {course.vehicleCategory === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'} ·{' '}
                {course.lessonDurationMinutes} min / lesson
              </div>
              {course.description && (
                <p className="fg-small" style={{ marginTop: 8 }}>
                  {course.description}
                </p>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                {course.entitlements.map((ent) => (
                  <span key={ent.entitlementType} className="fg-badge fg-badge-info">
                    {ent.quantity}× {ent.entitlementType.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="create-course-title">
          <div className="fg-card fg-modal">
            <h2 id="create-course-title" className="fg-h2" style={{ marginBottom: 16 }}>
              Add course
            </h2>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleCreate(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="course-code">
                  Code
                </label>
                <input
                  id="course-code"
                  className="fg-input"
                  placeholder="CAR-WEEKEND"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="course-name">
                  Course name
                </label>
                <input
                  id="course-name"
                  className="fg-input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="course-cat">
                  Vehicle category
                </label>
                <select
                  id="course-cat"
                  className="fg-select"
                  value={vehicleCategory}
                  onChange={(e) => setVehicleCategory(e.target.value as VehicleCategory)}
                >
                  <option value="CAR">Car</option>
                  <option value="TWO_WHEELER">Two-Wheeler</option>
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="course-price">
                  Price (₹)
                </label>
                <input
                  id="course-price"
                  className="fg-input"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={priceRupees}
                  onChange={(e) => setPriceRupees(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="course-duration">
                  Lesson duration (minutes)
                </label>
                <input
                  id="course-duration"
                  className="fg-input"
                  type="number"
                  min="15"
                  max="240"
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="course-qty">
                  Practical lessons included
                </label>
                <input
                  id="course-qty"
                  className="fg-input"
                  type="number"
                  min="1"
                  max="200"
                  required
                  value={practicalQty}
                  onChange={(e) => setPracticalQty(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="course-desc">
                  Description (optional)
                </label>
                <input
                  id="course-desc"
                  className="fg-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving…' : 'Save course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
