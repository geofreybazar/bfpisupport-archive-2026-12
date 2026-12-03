import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { ApiClientError, http } from '@/service/http';
import { FileUpload } from './FileUpload';

const limits = { maxBytes: 1024, maxPerMessage: 2, maxPerTicket: 20, allowedKinds: ['png', 'pdf'] };

function setup() {
  vi.spyOn(http, 'get').mockResolvedValue({ data: limits });
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FileUpload onChange={onChange} />
    </QueryClientProvider>,
  );
  return { onChange, user: userEvent.setup({ applyAccept: false }) };
}
const file = (name: string, size = 10) => new File(['x'.repeat(size)], name, { type: 'image/png' });
const chooser = () => document.querySelector<HTMLInputElement>('input[type=file]')!;

describe('FileUpload', () => {
  afterEach(() => vi.restoreAllMocks());

  it('uploads, reports the id, and lets a failed upload be retried', async () => {
    const { onChange, user } = setup();
    await screen.findByText(/up to 1 KB each · up to 2 files/);
    const post = vi
      .spyOn(http, 'post')
      .mockRejectedValueOnce(new ApiClientError(0, { code: 'INTERNAL', message: 'offline' }))
      .mockResolvedValue({ data: { id: 'a1', scanStatus: 'CLEAN' } });

    await user.upload(chooser(), file('shot.png'));
    expect(await screen.findByText(/The upload failed/)).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith([], false);

    await user.click(screen.getByRole('button', { name: 'Try shot.png again' }));
    expect(await screen.findByText('Uploaded')).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith(['a1'], false);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('refuses a disallowed or oversized file before uploading, and caps the count', async () => {
    const { user } = setup();
    await screen.findByText(/up to 2 files/);
    const post = vi
      .spyOn(http, 'post')
      .mockResolvedValue({ data: { id: 'x', scanStatus: 'CLEAN' } });
    await user.upload(chooser(), [file('a.exe'), file('big.png', 2048)]);
    expect(screen.getByRole('status')).toHaveTextContent(
      'a.exe: this type of file is not allowed. big.png is larger than 1 KB.',
    );
    await user.upload(chooser(), [file('1.png'), file('2.png'), file('3.png')]);
    expect(screen.getByRole('status')).toHaveTextContent('You can attach up to 2 files.');
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
  });

  it('removes a file and deletes the staged copy', async () => {
    const { onChange, user } = setup();
    await screen.findByText(/up to 2 files/);
    vi.spyOn(http, 'post').mockResolvedValue({ data: { id: 'a1', scanStatus: 'CLEAN' } });
    const del = vi.spyOn(http, 'delete').mockResolvedValue({});
    await user.upload(chooser(), file('shot.png'));
    await screen.findByText('Uploaded');
    await user.click(screen.getByRole('button', { name: 'Remove shot.png' }));
    expect(del).toHaveBeenCalledWith('/attachments/a1');
    expect(onChange).toHaveBeenLastCalledWith([], false);
  });
});
