import { problemCsv } from './api';

describe('problemCsv', () => {
  it('quotes commas and neutralises spreadsheet formulas', () => {
    expect(
      problemCsv([
        { row: 3, email: '=HYPERLINK("x")', reasons: ['Office code "X" not found', 'Bad email'] },
      ]),
    ).toBe(
      'row,email,problems\n3,"\'=HYPERLINK(""x"")","Office code ""X"" not found; Bad email"\n',
    );
  });
});
