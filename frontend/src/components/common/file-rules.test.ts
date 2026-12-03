import { acceptFor, fileProblem, formatSize } from './file-rules';

const limits = {
  maxBytes: 10 * 1024 * 1024,
  maxPerMessage: 5,
  maxPerTicket: 20,
  allowedKinds: ['png', 'jpeg', 'pdf'],
};

describe('file rules', () => {
  it('builds the accept list from the allowed kinds', () => {
    expect(acceptFor(limits)).toBe('.png,.jpg,.jpeg,.pdf');
  });

  it('flags a disallowed type, an oversized file and an empty one', () => {
    expect(fileProblem({ name: 'Shot.PNG', size: 10 }, limits)).toBeNull();
    expect(fileProblem({ name: 'run.exe', size: 10 }, limits)).toMatch(/not allowed/);
    expect(fileProblem({ name: 'noext', size: 10 }, limits)).toMatch(/not allowed/);
    expect(fileProblem({ name: 'big.pdf', size: 11 * 1024 * 1024 }, limits)).toBe(
      'big.pdf is larger than 10 MB.',
    );
    expect(fileProblem({ name: 'e.pdf', size: 0 }, limits)).toMatch(/empty/);
  });

  it('formats sizes', () => {
    expect(formatSize(412 * 1024)).toBe('412 KB');
    expect(formatSize(1536 * 1024)).toBe('1.5 MB');
    expect(formatSize(200)).toBe('1 KB');
  });
});
