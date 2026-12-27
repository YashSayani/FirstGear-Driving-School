import { useEffect, useState } from 'react';
import { PAYMENT_METHODS, type PaymentMethod } from '@firstgear/shared';
import { AlertCircle, AlertTriangle, Eye, PencilLine, Printer, RotateCcw } from 'lucide-react';
import { formatInrPaise, todayIstIso } from '../api/client';
import { amountInWordsInr } from '../utils/amountInWords';
import { Brand } from './Brand';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface GenericReceiptModalProps {
  onClose: () => void;
}

function parseOptionalRupees(text: string): { paise: number; invalid: boolean } {
  const trimmed = text.trim();
  if (!trimmed) return { paise: 0, invalid: false };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 99_99_99_999) {
    return { paise: 0, invalid: true };
  }
  return { paise: Math.round(num * 100), invalid: false };
}

function formatDisplayDate(dateIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return '';
  const [y, m, d] = dateIso.split('-');
  return `${d}/${m}/${y}`;
}

export function GenericReceiptModal({ onClose }: GenericReceiptModalProps) {
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [receiptDate, setReceiptDate] = useState(() => todayIstIso());
  const [manualRef, setManualRef] = useState('');
  const [receivedFrom, setReceivedFrom] = useState('');
  const [phone, setPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [schoolRupees, setSchoolRupees] = useState('');
  const [govtRupees, setGovtRupees] = useState('');
  const [otherDesc, setOtherDesc] = useState('');
  const [otherRupees, setOtherRupees] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [paymentRef, setPaymentRef] = useState('');
  const [notes, setNotes] = useState('');
  const [blankMethod, setBlankMethod] = useState(false);

  // Scope @media print so printing this modal omits the background Payments table.
  useEffect(() => {
    document.body.dataset.printReceipt = 'true';
    return () => {
      delete document.body.dataset.printReceipt;
    };
  }, []);

  const school = parseOptionalRupees(schoolRupees);
  const govt = parseOptionalRupees(govtRupees);
  const other = parseOptionalRupees(otherRupees);
  const hasInvalidAmount = school.invalid || govt.invalid || other.invalid;
  const totalPaise = hasInvalidAmount ? 0 : school.paise + govt.paise + other.paise;
  const words = amountInWordsInr(totalPaise);

  const handleClearToBlank = () => {
    setReceiptDate('');
    setManualRef('');
    setReceivedFrom('');
    setPhone('');
    setPurpose('');
    setSchoolRupees('');
    setGovtRupees('');
    setOtherDesc('');
    setOtherRupees('');
    setPaymentRef('');
    setNotes('');
    setBlankMethod(true);
  };

  const handlePrint = () => {
    if (hasInvalidAmount) return;
    window.print();
  };

  return (
    <Modal
      title="Generic receipt"
      subtitle="Blank or fillable draft template for manual issue or print preview."
      onClose={onClose}
      maxWidth={720}
      ariaLabelledBy="generic-receipt-title"
    >
      <div className="fg-no-print" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          className="fg-alert"
          role="note"
          style={{
            background: 'var(--fg-warning-soft)',
            color: 'var(--fg-warning-text)',
            borderColor: 'var(--fg-accent)',
          }}
        >
          <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Non-ledger draft receipt</strong>
              <StatusBadge tone="warning" label="Not saved to accounting" />
            </div>
            <span className="fg-small">
              This sheet is for preview or manual printing only. It is not stored in FirstGear
              invoices, payments, or revenue totals, and does not assign an official receipt number.
            </span>
          </div>
        </div>

        <div
          className="fg-toolbar"
          style={{ justifyContent: 'space-between', marginBottom: 0, gap: 8 }}
        >
          <div className="fg-chip-row" role="tablist" aria-label="Receipt view mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'edit'}
              className={`fg-chip${mode === 'edit' ? ' active' : ''}`}
              onClick={() => setMode('edit')}
            >
              <PencilLine size={14} aria-hidden="true" />
              <span>Fill details</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'preview'}
              className={`fg-chip${mode === 'preview' ? ' active' : ''}`}
              onClick={() => setMode('preview')}
            >
              <Eye size={14} aria-hidden="true" />
              <span>Print preview</span>
            </button>
          </div>

          <button type="button" className="fg-btn" onClick={handleClearToBlank}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Clear to blank</span>
          </button>
        </div>

        {hasInvalidAmount && (
          <div className="fg-alert fg-alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>Enter valid non-negative rupee amounts before printing.</span>
          </div>
        )}

        {mode === 'edit' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-date">
                  Date (optional)
                </label>
                <input
                  id="gr-date"
                  type="date"
                  className="fg-input"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-ref">
                  Manual reference (optional)
                </label>
                <input
                  id="gr-ref"
                  className="fg-input"
                  placeholder="e.g., Paper book #104"
                  maxLength={60}
                  value={manualRef}
                  onChange={(e) => setManualRef(e.target.value)}
                />
              </div>
            </div>

            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-name">
                  Received from (optional)
                </label>
                <input
                  id="gr-name"
                  className="fg-input"
                  placeholder="Payer or learner full name"
                  maxLength={120}
                  value={receivedFrom}
                  onChange={(e) => setReceivedFrom(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-phone">
                  Phone (optional)
                </label>
                <input
                  id="gr-phone"
                  className="fg-input"
                  placeholder="Contact number"
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="fg-field">
              <label className="fg-label" htmlFor="gr-purpose">
                Purpose / Course (optional)
              </label>
              <input
                id="gr-purpose"
                className="fg-input"
                placeholder="e.g., Car Learner training fees, refresher lesson"
                maxLength={160}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
              />
            </div>

            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-school">
                  School training charges (₹)
                </label>
                <input
                  id="gr-school"
                  className="fg-input fg-tabular"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={schoolRupees}
                  onChange={(e) => setSchoolRupees(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-govt">
                  Government / RTO fees (₹)
                </label>
                <input
                  id="gr-govt"
                  className="fg-input fg-tabular"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={govtRupees}
                  onChange={(e) => setGovtRupees(e.target.value)}
                />
              </div>
            </div>

            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-other-desc">
                  Other charges label (optional)
                </label>
                <input
                  id="gr-other-desc"
                  className="fg-input"
                  placeholder="e.g., Extra simulator, study kit, misc"
                  maxLength={120}
                  value={otherDesc}
                  onChange={(e) => setOtherDesc(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-other">
                  Other charges (₹)
                </label>
                <input
                  id="gr-other"
                  className="fg-input fg-tabular"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={otherRupees}
                  onChange={(e) => setOtherRupees(e.target.value)}
                />
              </div>
            </div>

            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-method">
                  Payment method
                </label>
                <select
                  id="gr-method"
                  className="fg-select"
                  value={blankMethod ? '' : method}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setBlankMethod(true);
                    } else {
                      setBlankMethod(false);
                      setMethod(val as PaymentMethod);
                    }
                  }}
                >
                  <option value="">Leave blank for print</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="gr-payref">
                  Payment reference (optional)
                </label>
                <input
                  id="gr-payref"
                  className="fg-input"
                  placeholder="UTR / card last 4 / cheque #"
                  maxLength={80}
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                />
              </div>
            </div>

            <div className="fg-field">
              <label className="fg-label" htmlFor="gr-notes">
                Notes (optional)
              </label>
              <input
                id="gr-notes"
                className="fg-input"
                placeholder="Any remarks shown on the printed receipt"
                maxLength={240}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="fg-receipt-summary-bar">
              <div>
                <div className="fg-small fg-muted">Draft total</div>
                <div className="fg-tabular" style={{ fontWeight: 700, fontSize: 18 }}>
                  {totalPaise > 0 ? formatInrPaise(totalPaise) : 'Blank template'}
                </div>
              </div>
              <div className="fg-small fg-muted" style={{ textAlign: 'right', maxWidth: 340 }}>
                {words || 'Leave amounts empty to print a blank manual receipt sheet.'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Printable receipt sheet — shown on screen in Preview mode and always shown on print */}
      <article
        className={`fg-receipt-sheet${mode === 'preview' ? ' is-preview' : ''}`}
        aria-label="Printable generic receipt sheet"
      >
        <header className="fg-receipt-head">
          <Brand darkSurface={false} />
          <div style={{ textAlign: 'right' }}>
            <div className="fg-receipt-doc-title">PAYMENT RECEIPT</div>
            <div className="fg-receipt-draft-tag">DRAFT · NON-LEDGER</div>
          </div>
        </header>

        <div className="fg-receipt-meta-grid">
          <div>
            <span className="fg-receipt-meta-label">Date</span>
            <div className="fg-receipt-meta-value">
              {formatDisplayDate(receiptDate) || <span className="fg-receipt-blank-line" />}
            </div>
          </div>
          <div>
            <span className="fg-receipt-meta-label">Manual reference</span>
            <div className="fg-receipt-meta-value">
              {manualRef.trim() || <span className="fg-receipt-blank-line" />}
            </div>
          </div>
          <div>
            <span className="fg-receipt-meta-label">Payment method</span>
            <div className="fg-receipt-meta-value">
              {blankMethod ? <span className="fg-receipt-blank-line" /> : method}
            </div>
          </div>
          <div>
            <span className="fg-receipt-meta-label">Payment reference</span>
            <div className="fg-receipt-meta-value">
              {paymentRef.trim() || <span className="fg-receipt-blank-line" />}
            </div>
          </div>
        </div>

        <div className="fg-receipt-party">
          <div className="fg-receipt-party-row">
            <span className="fg-receipt-meta-label">Received from</span>
            <span className="fg-receipt-party-val">
              {receivedFrom.trim() || <span className="fg-receipt-blank-line wide" />}
            </span>
          </div>
          <div className="fg-receipt-party-row">
            <span className="fg-receipt-meta-label">Phone</span>
            <span className="fg-receipt-party-val">
              {phone.trim() || <span className="fg-receipt-blank-line wide" />}
            </span>
          </div>
          <div className="fg-receipt-party-row">
            <span className="fg-receipt-meta-label">Purpose / Course</span>
            <span className="fg-receipt-party-val">
              {purpose.trim() || <span className="fg-receipt-blank-line wide" />}
            </span>
          </div>
        </div>

        <table className="fg-table fg-receipt-table">
          <thead>
            <tr>
              <th>Particulars</th>
              <th style={{ textAlign: 'right', width: 170 }}>Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>School training charges</td>
              <td className="fg-tabular" style={{ textAlign: 'right' }}>
                {school.paise > 0 ? formatInrPaise(school.paise) : <span className="fg-receipt-blank-line short" />}
              </td>
            </tr>
            <tr>
              <td>Government / RTO pass-through fees</td>
              <td className="fg-tabular" style={{ textAlign: 'right' }}>
                {govt.paise > 0 ? formatInrPaise(govt.paise) : <span className="fg-receipt-blank-line short" />}
              </td>
            </tr>
            <tr>
              <td>
                {otherDesc.trim() ? `Other charges (${otherDesc.trim()})` : 'Other charges'}
              </td>
              <td className="fg-tabular" style={{ textAlign: 'right' }}>
                {other.paise > 0 ? formatInrPaise(other.paise) : <span className="fg-receipt-blank-line short" />}
              </td>
            </tr>
            <tr>
              <td className="fg-small fg-muted">GST / Tax (policy pending — OD-06)</td>
              <td className="fg-small fg-muted" style={{ textAlign: 'right' }}>
                Policy pending
              </td>
            </tr>
            <tr className="fg-receipt-total-row">
              <td>
                <strong>Total</strong>
              </td>
              <td className="fg-tabular" style={{ textAlign: 'right' }}>
                <strong>
                  {totalPaise > 0 ? formatInrPaise(totalPaise) : <span className="fg-receipt-blank-line short" />}
                </strong>
              </td>
            </tr>
          </tbody>
        </table>

        <div className="fg-receipt-words">
          <span className="fg-receipt-meta-label">Amount in words</span>
          <div>{words || <span className="fg-receipt-blank-line wide" />}</div>
        </div>

        <div className="fg-receipt-words">
          <span className="fg-receipt-meta-label">Notes</span>
          <div>{notes.trim() || <span className="fg-receipt-blank-line wide" />}</div>
        </div>

        <div className="fg-receipt-signatures">
          <div className="fg-receipt-sig-box">
            <div className="fg-receipt-sig-line" />
            <div className="fg-small fg-muted">Payer signature</div>
          </div>
          <div className="fg-receipt-sig-box">
            <div className="fg-receipt-sig-line" />
            <div className="fg-small fg-muted">Authorized signatory (FirstGear)</div>
          </div>
        </div>

        <footer className="fg-receipt-footer">
          Non-ledger draft receipt — for manual issue or preview only. Not recorded in FirstGear
          accounting, invoices, or payment totals.
        </footer>
      </article>

      <div className="fg-row-actions fg-no-print" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
        <button type="button" className="fg-btn" onClick={onClose}>
          Close
        </button>
        <button
          type="button"
          className="fg-btn fg-btn-primary"
          disabled={hasInvalidAmount}
          onClick={handlePrint}
        >
          <Printer size={15} aria-hidden="true" />
          <span>Print receipt</span>
        </button>
      </div>
    </Modal>
  );
}
