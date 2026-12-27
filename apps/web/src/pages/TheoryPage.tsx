import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  PERMISSIONS,
  ROLES,
  THEORY_CATEGORIES,
  type TheoryAttemptDTO,
  type TheoryCategory,
  type TheoryQuestionDTO,
} from '@firstgear/shared';
import { AlertCircle, BookCheck, Plus } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

interface GradedFeedback {
  questionId: string;
  selectedOptionIndex: number;
  isCorrect: boolean;
  correctOptionIndex: number;
  explanation: string | null;
}

export function TheoryPage() {
  const { session, activeRole, hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRead = hasPermission(PERMISSIONS.COURSE_READ);
  const canManage = hasPermission(PERMISSIONS.COURSE_MANAGE);
  const canAccessTheory =
    canRead &&
    activeRole !== ROLES.RECEPTIONIST &&
    Boolean(
      session?.user.roles.some(
        (r) => r === ROLES.ADMIN || r === ROLES.INSTRUCTOR || r === ROLES.LEARNER,
      ),
    );
  const canAddQuestion = canManage || Boolean(session?.user.roles.includes(ROLES.INSTRUCTOR));

  const [questions, setQuestions] = useState<TheoryQuestionDTO[]>([]);
  const [attempts, setAttempts] = useState<TheoryAttemptDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [lastResult, setLastResult] = useState<{
    scorePercent: number;
    correctAnswers: number;
    totalQuestions: number;
    feedback: GradedFeedback[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [cat, setCat] = useState<TheoryCategory>('ROAD_SIGNS');
  const [prompt, setPrompt] = useState('');
  const [opt0, setOpt0] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');
  const [correctIdx, setCorrectIdx] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!canAccessTheory) return;
    setLoading(true);
    setError(null);
    try {
      const [qRes, aRes] = await Promise.all([
        apiRequest<{ data: TheoryQuestionDTO[] }>('/theory/questions'),
        apiRequest<{ data: TheoryAttemptDTO[] }>('/theory/attempts'),
      ]);
      setQuestions(qRes.data);
      setAttempts(aRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load theory tests.');
    } finally {
      setLoading(false);
    }
  }, [canAccessTheory]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!canAccessTheory) return <ForbiddenPage />;

  const handleAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const options = [opt0, opt1, opt2, opt3].map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) {
      setError('Provide at least 2 options.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/theory/questions', {
        method: 'POST',
        body: {
          category: cat,
          prompt: prompt.trim(),
          options,
          correctOptionIndex: Math.min(correctIdx, options.length - 1),
          ...(explanation.trim() ? { explanation: explanation.trim() } : {}),
        },
      });
      setShowAdd(false);
      setPrompt('');
      setOpt0('');
      setOpt1('');
      setOpt2('');
      setOpt3('');
      setExplanation('');
      setFeedback('Theory question added.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to add question.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitQuiz = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const answers = Object.entries(selections).map(([questionId, selectedOptionIndex]) => ({
      questionId,
      selectedOptionIndex,
    }));
    if (answers.length === 0) {
      setError('Select an answer for at least one question before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        data: {
          scorePercent: number;
          correctAnswers: number;
          totalQuestions: number;
          feedback: GradedFeedback[];
        };
      }>('/theory/attempts', { method: 'POST', body: { answers } });
      setLastResult(res.data);
      const msg = `Practice test scored server-side: ${res.data.scorePercent}% (${res.data.correctAnswers}/${res.data.totalQuestions}).`;
      setFeedback(msg);
      pushToast('success', msg);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to submit practice attempt.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeQuestions = questions.filter((q) => q.isActive);

  return (
    <div>
      <PageHeader
        kicker="Readiness"
        title="Theory Practice Tests"
        subtitle="Practice road signs and traffic rules. Results are scored server-side and do not guarantee passing the official RTO test."
        actions={
          canAddQuestion ? (
            <button type="button" className="fg-btn fg-btn-primary" onClick={() => setShowAdd(true)}>
              <Plus size={16} aria-hidden="true" />
              <span>Add question</span>
            </button>
          ) : undefined
        }
      />

      {feedback && <div className="fg-alert fg-alert-success" role="status">{feedback}</div>}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {lastResult && (
        <div className="fg-card" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <h2 className="fg-h3" style={{ margin: 0 }}>Latest Practice Result</h2>
            <StatusBadge
              tone={lastResult.scorePercent >= 70 ? 'success' : 'warning'}
              label={`${lastResult.scorePercent}% (${lastResult.correctAnswers}/${lastResult.totalQuestions})`}
            />
          </div>
          <p className="fg-small fg-muted" style={{ margin: '6px 0 0' }}>
            Readiness aid only — does not automatically guarantee readiness for the official RTO test.
          </p>
        </div>
      )}

      <div className="fg-card" style={{ marginBottom: 24 }}>
        <h2 className="fg-h3" style={{ marginBottom: 12 }}>Practice Quiz ({activeQuestions.length} active question(s))</h2>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} role="status" aria-live="polite">
            <div className="fg-skeleton" style={{ width: '60%' }} />
            <div className="fg-skeleton" />
          </div>
        ) : activeQuestions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <BookCheck size={24} className="fg-muted" aria-hidden="true" />
            <p className="fg-muted" style={{ marginTop: 8 }}>No active theory questions yet. Admins can add questions above.</p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitQuiz(e)} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {activeQuestions.map((q, idx) => {
              const fb = lastResult?.feedback.find((f) => f.questionId === q.id);
              return (
                <div key={q.id} style={{ paddingBottom: 14, borderBottom: '1px solid var(--fg-border)' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                    <StatusBadge tone="info" label={q.category.replace(/_/g, ' ')} />
                    <span style={{ fontWeight: 600 }}>Q{idx + 1}. {q.prompt}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                    {q.options.map((opt, optIdx) => (
                      <label key={optIdx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={selections[q.id] === optIdx}
                          onChange={() => setSelections((prev) => ({ ...prev, [q.id]: optIdx }))}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                  {fb && (
                    <div className="fg-small" style={{ marginTop: 6, color: fb.isCorrect ? 'var(--fg-success)' : 'var(--fg-danger)' }}>
                      {fb.isCorrect ? 'Correct!' : `Incorrect — correct option #${fb.correctOptionIndex + 1}.`}
                      {fb.explanation ? ` ${fb.explanation}` : ''}
                    </div>
                  )}
                </div>
              );
            })}
            <div>
              <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                {submitting ? 'Scoring…' : 'Submit practice test'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="fg-card">
        <h2 className="fg-h3" style={{ marginBottom: 12 }}>Recent Attempts</h2>
        {attempts.length === 0 ? (
          <p className="fg-small fg-muted">No attempts recorded yet.</p>
        ) : (
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Score</th>
                  <th>Correct</th>
                  <th>Categories</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="fg-small">{formatIstDateTime(a.createdAt)}</td>
                    <td style={{ fontWeight: 700 }}>{a.scorePercent}%</td>
                    <td>{a.correctAnswers} / {a.totalQuestions}</td>
                    <td className="fg-small fg-muted">
                      {Object.entries(a.categoryBreakdown)
                        .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v.correct}/${v.total}`)
                        .join(' · ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <Modal
          title="Add Theory Question"
          maxWidth={560}
          onClose={() => setShowAdd(false)}
          ariaLabelledBy="th-modal-title"
        >
            <form onSubmit={(e) => void handleAddQuestion(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="th-cat">Category</label>
                <select id="th-cat" className="fg-select" value={cat} onChange={(e) => setCat(e.target.value as TheoryCategory)}>
                  {THEORY_CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="th-prompt">Question</label>
                <input id="th-prompt" className="fg-input" value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
              </div>
              <input className="fg-input" placeholder="Option 1" value={opt0} onChange={(e) => setOpt0(e.target.value)} required />
              <input className="fg-input" placeholder="Option 2" value={opt1} onChange={(e) => setOpt1(e.target.value)} required />
              <input className="fg-input" placeholder="Option 3 (optional)" value={opt2} onChange={(e) => setOpt2(e.target.value)} />
              <input className="fg-input" placeholder="Option 4 (optional)" value={opt3} onChange={(e) => setOpt3(e.target.value)} />
              <div className="fg-field">
                <label className="fg-label" htmlFor="th-correct">Correct option</label>
                <select id="th-correct" className="fg-select" value={correctIdx} onChange={(e) => setCorrectIdx(Number(e.target.value))}>
                  <option value={0}>Option 1</option>
                  <option value={1}>Option 2</option>
                  <option value={2}>Option 3</option>
                  <option value={3}>Option 4</option>
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="th-exp">Explanation (optional)</label>
                <input id="th-exp" className="fg-input" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>Save question</button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
