import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { http } from '@/service/http';
import { errorsFrom } from '@/features/auth/pages/form-errors';
import { downloadText } from '../api';
import { problemCsv, type ImportPreview as Preview } from './api';

const BASE = '/api/v1/admin/users/import';

/** W6 bulk personnel import: template, upload and preview, then commit (FR-064, R-19). */
export function UserImportPage() {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview>();
  const [result, setResult] = useState<{ importId: string; created: number; skipped: number }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const upload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Choose a CSV file.');
    setBusy(true);
    setError(undefined);
    try {
      const body = new FormData();
      body.append('file', file);
      setPreview((await http.post<Preview>('/admin/users/import/preview', body)).data);
    } catch (err) {
      const { fields, page } = errorsFrom(err, 'We could not read that file. Try again.');
      setError(page ?? Object.values(fields)[0]);
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      setResult(
        (await http.post('/admin/users/import/commit', { previewId: preview.previewId })).data,
      );
      await qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    } catch (err) {
      setError(errorsFrom(err, 'The import did not finish. Try again.').page);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setPreview(undefined);
    setFile(null);
    setError(undefined);
  };

  return (
    <>
      <PageHeader
        title="Bulk import"
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Users', to: '/admin/users' },
          { label: 'Bulk import' },
        ]}
      />
      {result ? (
        <section
          role="status"
          className="space-y-3 rounded-lg border border-success-200 bg-success-50 p-5"
        >
          <h2 className="text-lg font-semibold">Import finished</h2>
          <p>
            {result.created} users added. {result.skipped} rows skipped. Each new user receives a
            link to set their password.
          </p>
          <div className="flex gap-2">
            <a
              href={`${BASE}/${result.importId}/result.csv`}
              className={buttonVariants({ variant: 'secondary' })}
            >
              Download result report
            </a>
            <Link to="/admin/users" className={buttonVariants()}>
              Back to users
            </Link>
          </div>
        </section>
      ) : (
        <ol className="max-w-3xl space-y-6">
          <li className="space-y-2">
            <h2 className="font-semibold">Step 1. Download the CSV template</h2>
            <p className="text-slate-600">
              Columns: last name, first name, middle name, rank, office code, email, contact number,
              roles (separated by ;).
            </p>
            <a href={`${BASE}/template`} className={buttonVariants({ variant: 'secondary' })}>
              Download CSV template
            </a>
          </li>
          <li className="space-y-2">
            <h2 className="font-semibold">Step 2. Upload the completed file</h2>
            <form noValidate onSubmit={upload} className="flex flex-wrap items-end gap-3">
              <FormField name="file" label="CSV file" required error={!preview ? error : undefined}>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    reset();
                    setFile(e.target.files?.[0] ?? null);
                  }}
                  className="block"
                />
              </FormField>
              <Button type="submit" variant="secondary" disabled={busy}>
                {busy && !preview ? 'Checking…' : 'Check file'}
              </Button>
            </form>
          </li>
          {preview && (
            <li className="space-y-4">
              <h2 className="font-semibold">Step 3. Review</h2>
              <div className="flex flex-wrap gap-3" role="status">
                <p className="flex items-center gap-2 rounded-lg border border-success-200 bg-success-50 px-4 py-2">
                  <CircleCheck aria-hidden className="size-4 text-success-700" />
                  {preview.validCount} rows ready to import
                </p>
                {preview.invalid.length > 0 && (
                  <p className="flex items-center gap-2 rounded-lg border border-danger-200 bg-danger-50 px-4 py-2">
                    <CircleAlert aria-hidden className="size-4 text-danger-700" />
                    {preview.invalid.length} rows have problems
                  </p>
                )}
              </div>
              {preview.invalid.length > 0 && (
                <table className="w-full rounded-lg border border-slate-200 bg-white text-left">
                  <caption className="mb-2 text-left font-medium">Rows with problems</caption>
                  <thead className="bg-slate-50">
                    <tr>
                      <th scope="col" className="p-2">
                        Row
                      </th>
                      <th scope="col" className="p-2">
                        Email
                      </th>
                      <th scope="col" className="p-2">
                        Problem
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.invalid.map((r) => (
                      <tr key={r.row} className="border-t border-slate-100">
                        <td className="p-2">{r.row}</td>
                        <td className="p-2">{r.email || '—'}</td>
                        <td className="p-2">{r.reasons.join('; ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {error && (
                <p role="alert" className="text-danger-700">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                {preview.invalid.length > 0 && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      downloadText('isupport-import-problems.csv', problemCsv(preview.invalid))
                    }
                  >
                    Download problem report
                  </Button>
                )}
                <Button variant="secondary" onClick={reset}>
                  Cancel
                </Button>
                <Button onClick={() => void commit()} disabled={busy || preview.validCount === 0}>
                  {busy ? 'Importing…' : `Import ${preview.validCount} users`}
                </Button>
              </div>
            </li>
          )}
        </ol>
      )}
    </>
  );
}
