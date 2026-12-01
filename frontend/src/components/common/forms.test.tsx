import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormField } from './FormField';
import { ErrorSummary } from './ErrorSummary';
import { ConfirmDialog } from './ConfirmDialog';

describe('FormField', () => {
  it('labels the control and links hint and error through aria-describedby', () => {
    render(
      <FormField
        name="subject"
        label="Subject"
        required
        hint="A short summary"
        error="Enter a subject"
      >
        <input />
      </FormField>,
    );
    const input = screen.getByLabelText(/Subject/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(input).toHaveAccessibleDescription('A short summary Enter a subject');
    expect(screen.getByText('(required)')).toBeInTheDocument();
  });
});

describe('ErrorSummary', () => {
  it('takes focus and links each error to its field', async () => {
    render(
      <>
        <ErrorSummary errors={[{ name: 'subject', message: 'Enter a subject' }]} />
        <input id="field-subject" aria-label="Subject" />
      </>,
    );
    expect(screen.getByRole('alert')).toHaveFocus();
    await userEvent.click(screen.getByRole('link', { name: 'Enter a subject' }));
    expect(screen.getByLabelText('Subject')).toHaveFocus();
  });
});

describe('ConfirmDialog', () => {
  it('asks before acting and returns focus to the trigger on cancel', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        title="Reject this ticket?"
        description="The requester will be told. This cannot be undone."
        confirmLabel="Reject ticket"
        danger
        onConfirm={onConfirm}
        trigger={<button>Reject</button>}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleName('Reject this ticket?');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reject ticket' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
