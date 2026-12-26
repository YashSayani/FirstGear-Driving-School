import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../src/components/Modal';

function TestEnquiryFormModal({
  onCloseSpy,
}: {
  onCloseSpy?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        New enquiry
      </button>
      {open && (
        <Modal
          title="New enquiry"
          onClose={() => {
            onCloseSpy?.();
            setOpen(false);
          }}
        >
          <form>
            <label htmlFor="t-name">Full name</label>
            <input
              id="t-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <label htmlFor="t-phone">Phone number</label>
            <input
              id="t-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </form>
        </Modal>
      )}
    </div>
  );
}

describe('Modal focus management', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps focus on the phone input while typing with an inline onClose callback', () => {
    render(<TestEnquiryFormModal />);

    fireEvent.click(screen.getByRole('button', { name: 'New enquiry' }));
    act(() => {
      vi.runAllTimers();
    });

    const nameInput = screen.getByLabelText('Full name');
    const phoneInput = screen.getByLabelText('Phone number');

    expect(document.activeElement).toBe(nameInput);

    phoneInput.focus();
    expect(document.activeElement).toBe(phoneInput);

    for (const value of ['9', '98', '987', '9876543210']) {
      fireEvent.change(phoneInput, { target: { value } });
      act(() => {
        vi.runAllTimers();
      });
      expect(document.activeElement).toBe(phoneInput);
    }

    expect(phoneInput).toHaveValue('9876543210');
  });

  it('calls the latest onClose handler on Escape and restores trigger focus', () => {
    const firstClose = vi.fn();
    const secondClose = vi.fn();

    const { rerender } = render(
      <div>
        <button type="button">Trigger</button>
      </div>,
    );
    const trigger = screen.getByRole('button', { name: 'Trigger' });
    trigger.focus();

    rerender(
      <div>
        <button type="button">Trigger</button>
        <Modal title="Dialog" onClose={firstClose}>
          <input aria-label="First field" />
        </Modal>
      </div>,
    );
    act(() => {
      vi.runAllTimers();
    });

    rerender(
      <div>
        <button type="button">Trigger</button>
        <Modal title="Dialog" onClose={secondClose}>
          <input aria-label="First field" />
        </Modal>
      </div>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(firstClose).not.toHaveBeenCalled();
    expect(secondClose).toHaveBeenCalledTimes(1);

    rerender(
      <div>
        <button type="button">Trigger</button>
      </div>,
    );
    expect(document.activeElement).toBe(trigger);
  });
});
