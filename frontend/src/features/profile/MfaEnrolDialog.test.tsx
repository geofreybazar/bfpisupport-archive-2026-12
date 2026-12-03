import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { http } from '@/service/http';
import { MfaEnrolDialog } from './MfaEnrolDialog';

vi.mock('qrcode', () => ({
  default: { toDataURL: () => Promise.resolve('data:image/png;base64,') },
}));

describe('MfaEnrolDialog', () => {
  it('scans, verifies, and only finishes once the codes are saved', async () => {
    const post = vi.spyOn(http, 'post').mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === '/auth/mfa/enroll'
            ? { otpauthUri: 'otpauth://totp/x', secretForManualEntry: 'JBSWY3DPEHPK3PXP' }
            : { recoveryCodes: ['AAAA-1111', 'BBBB-2222'] },
      }),
    );
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MfaEnrolDialog trigger={(start) => <button onClick={start}>Set up</button>} />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Set up' }));
    expect(await screen.findByTestId('mfa-secret')).toHaveTextContent('JBSW Y3DP EHPK 3PXP');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(screen.getByText('Enter the 6-digit code.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /6-digit code/ }), '123 456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(post).toHaveBeenLastCalledWith('/auth/mfa/activate', { code: '123456' });

    expect(await screen.findByText('AAAA-1111')).toBeInTheDocument();
    const finish = screen.getByRole('button', { name: 'Finish' });
    expect(finish).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    expect(finish).toBeEnabled();
  });
});
