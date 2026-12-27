import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GenericReceiptModal } from '../src/components/GenericReceiptModal';
import { amountInWordsInr } from '../src/utils/amountInWords';

describe('amountInWordsInr', () => {
  it('formats Indian numbering cleanly', () => {
    expect(amountInWordsInr(0)).toBe('');
    expect(amountInWordsInr(750_000)).toBe('Seven Thousand Five Hundred Rupees Only');
    expect(amountInWordsInr(10_205_000)).toBe('One Lakh Two Thousand Fifty Rupees Only');
    expect(amountInWordsInr(100_50)).toBe('One Hundred Rupees and Fifty Paise Only');
  });
});

describe('GenericReceiptModal', () => {
  it('shows non-ledger draft labeling, separates charges, computes total & words, and clears to blank', () => {
    const onClose = vi.fn();
    const { unmount } = render(<GenericReceiptModal onClose={onClose} />);

    expect(document.body.dataset.printReceipt).toBe('true');
    expect(screen.getByText(/not saved to accounting/i)).toBeInTheDocument();
    expect(screen.getAllByText(/non-ledger draft receipt/i).length).toBeGreaterThanOrEqual(2);

    fireEvent.change(screen.getByLabelText(/received from/i), {
      target: { value: 'Rohan Kulkarni' },
    });
    fireEvent.change(screen.getByLabelText(/school training charges/i), {
      target: { value: '7000' },
    });
    fireEvent.change(screen.getByLabelText(/government \/ rto fees/i), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText(/other charges label/i), {
      target: { value: 'Study kit' },
    });
    fireEvent.change(screen.getByLabelText(/other charges \(₹\)/i), {
      target: { value: '200' },
    });

    expect(screen.getAllByText('Seven Thousand Seven Hundred Rupees Only').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: /print preview/i }));
    expect(screen.getByText('DRAFT · NON-LEDGER')).toBeInTheDocument();
    expect(screen.getByText('Rohan Kulkarni')).toBeInTheDocument();
    expect(screen.getByText('Other charges (Study kit)')).toBeInTheDocument();
    expect(screen.getAllByText(/policy pending/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /clear to blank/i }));
    expect(screen.queryByText('Rohan Kulkarni')).not.toBeInTheDocument();

    unmount();
    expect(document.body.dataset.printReceipt).toBeUndefined();
  });

  it('blocks printing on negative amounts with an inline error', () => {
    render(<GenericReceiptModal onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/school training charges/i), {
      target: { value: '-100' },
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/valid non-negative rupee amounts/i);
    expect(screen.getByRole('button', { name: /print receipt/i })).toBeDisabled();
  });
});
