/**
 * Single segmented session meter showing Used, Reserved, and Available
 * with exact numbers written out in tabular-nums.
 * Keeps `reserved` optional/honest: bookings reserving sessions is a
 * proposed-not-yet-approved policy rule.
 */
export function SessionMeter({
  purchased,
  consumed,
  reserved = 0,
  showReservePolicyNote = false,
  label = 'Practical sessions',
}: {
  purchased: number;
  consumed: number;
  reserved?: number;
  showReservePolicyNote?: boolean;
  label?: string;
}) {
  const safePurchased = Math.max(0, purchased);
  const safeUsed = Math.max(0, consumed);
  const safeReserved = Math.max(0, reserved);
  const available = Math.max(0, safePurchased - safeUsed - safeReserved);
  const denom = Math.max(1, safePurchased);

  const usedPct = Math.min(100, (safeUsed / denom) * 100);
  const reservedPct = Math.min(100 - usedPct, (safeReserved / denom) * 100);
  const availPct = Math.max(0, 100 - usedPct - reservedPct);

  return (
    <div className="fg-meter" aria-label={`${label}: ${safeUsed} used, ${safeReserved} reserved, ${available} available of ${safePurchased}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span className="fg-small" style={{ fontWeight: 700 }}>{label}</span>
        <span className="fg-small fg-muted fg-tnum">{safePurchased} total</span>
      </div>
      <div className="fg-meter-track" role="img" aria-hidden="true">
        {usedPct > 0 && <div className="fg-meter-seg-used" style={{ width: `${usedPct}%` }} />}
        {reservedPct > 0 && <div className="fg-meter-seg-reserved" style={{ width: `${reservedPct}%` }} />}
        {availPct > 0 && <div className="fg-meter-seg-available" style={{ width: `${availPct}%` }} />}
      </div>
      <div className="fg-meter-legend">
        <span>
          <span className="fg-meter-dot" style={{ background: 'var(--fg-primary)' }} />
          <strong>{safeUsed}</strong> used
        </span>
        <span>
          <span className="fg-meter-dot" style={{ background: 'var(--fg-accent)' }} />
          <strong>{safeReserved}</strong> reserved
        </span>
        <span>
          <span className="fg-meter-dot" style={{ background: 'var(--fg-success-soft)', border: '1px solid var(--fg-success)' }} />
          <strong>{available}</strong> available
        </span>
        {showReservePolicyNote && (
          <span className="fg-muted">Policy pending (reservation rule)</span>
        )}
      </div>
    </div>
  );
}
