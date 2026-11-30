'use client';

import { useRef, useState } from 'react';
import Papa from 'papaparse';
import { importStudents } from '../../lib/adminActions';
import { userKey } from '../../lib/constants';
import type { Season } from '../../lib/types';
import { downloadCsv, isGsuEmail, isValidEmail, rosterDisplayName } from '../../lib/utils';
import { Notice, Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';
import { AdminSection } from './AdminSection';

interface ParsedRow {
  line: number;
  name: string;
  email: string;
  major: string | null;
  classYear: string | null;
  pantherId: string | null;
  phone: string | null;
  problem: string | null;
  nonGsu: boolean; // valid email, but not a GSU address — imports with a hint
  skip: boolean; // already on the rolls
}

/** CSV import: `name, email, class, major`. Students arrive unsorted — the ceremony assigns houses. */
export function StudentImport({ activeSeason, existingIds }: { activeSeason: Season | null; existingIds: Set<string> }) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [batchLabel, setBatchLabel] = useState(() => `csv-${new Date().toISOString().slice(0, 10)}`);
  const [lastResult, setLastResult] = useState<{ created: number; skipped: number; invalid: number } | null>(null);

  const clear = () => {
    setRows([]);
    setFileName(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  /** Maps header-keyed records (keys already lowercased/trimmed) into preview rows. */
  const ingest = (fields: string[], records: Record<string, string>[]) => {
    const missing: string[] = [];
    if (!fields.includes('name') && !fields.includes('student name')) missing.push('name');
    if (!fields.includes('email')) missing.push('email');
    if (missing.length) {
      setRows([]);
      setParseError(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. The header row needs at least name (or "Student Name") and email. Optional: class, major, id, phone.`);
      return;
    }
    const seen = new Set<string>();
    setRows(
      records.map((r, i) => {
        const name = rosterDisplayName(r.name ?? r['student name'] ?? '');
        const email = userKey(r.email ?? '');
        const major = (r.major ?? '').trim() || null;
        const classYear = (r.class ?? r['class year'] ?? r.classyear ?? '').trim() || null;
        const pantherId = (r.id ?? r['panther id'] ?? r['student id'] ?? r.pantherid ?? '').trim() || null;
        const phone = (r.phone ?? r['phone number'] ?? '').trim() || null;
        let problem: string | null = null;
        if (!name) problem = 'Missing name';
        else if (!email) problem = 'Missing email';
        else if (!isValidEmail(email)) problem = 'Not a valid email';
        else if (seen.has(email)) problem = 'Duplicate in file';
        seen.add(email);
        const nonGsu = !problem && !isGsuEmail(email);
        return { line: i + 2, name, email, major, classYear, pantherId, phone, problem, nonGsu, skip: !problem && existingIds.has(email) };
      }),
    );
  };

  const parseCsv = (file: File) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim().toLowerCase(),
      complete: (result) => ingest(result.meta.fields ?? [], result.data),
      error: (err) => setParseError(err.message),
    });
  };

  const parseXlsx = async (file: File) => {
    try {
      // Lazy-loaded browser build: keeps the Excel parser out of the server render and the main bundle.
      const readXlsxFile = (await import('read-excel-file/browser')).default;
      // v9 returns an array of sheets ({ sheet, data }); the roster is the first sheet's `data` (rows of cells).
      const sheets = (await readXlsxFile(file)) as unknown as Array<{ sheet: string; data: unknown[][] }>;
      const grid: unknown[][] = sheets?.[0]?.data ?? [];
      const cells = (row: unknown[]) => row.map((c) => String(c ?? '').trim());
      // Keep only rows with any content, then find the header row (handles GoSOLAR preamble rows above it).
      const rowsOnly = grid.filter((row) => Array.isArray(row) && row.some((c) => c != null && String(c).trim() !== ''));
      if (rowsOnly.length === 0) {
        setParseError('That sheet looks empty.');
        return;
      }
      let headerIdx = rowsOnly.findIndex((row) => {
        const h = cells(row).map((c) => c.toLowerCase());
        return (h.includes('name') || h.includes('student name')) && h.includes('email');
      });
      if (headerIdx < 0) headerIdx = 0;
      const header = cells(rowsOnly[headerIdx]).map((c) => c.toLowerCase());
      const records = rowsOnly.slice(headerIdx + 1).map((row) => {
        const vals = cells(row);
        const rec: Record<string, string> = {};
        header.forEach((h, i) => {
          if (h) rec[h] = vals[i] ?? '';
        });
        return rec;
      });
      ingest(header, records);
    } catch (err) {
      setParseError((err as Error).message || 'Could not read that Excel file.');
    }
  };

  const parseFile = (file: File) => {
    setFileName(file.name);
    setParseError(null);
    setLastResult(null);
    const isExcel = /\.xlsx?$/i.test(file.name) || file.type.includes('spreadsheet') || file.type.includes('excel');
    if (isExcel) void parseXlsx(file);
    else parseCsv(file);
  };

  const ready = rows.filter((r) => !r.problem && !r.skip);
  const invalid = rows.filter((r) => r.problem);
  const skipped = rows.filter((r) => r.skip);

  const runImport = async () => {
    if (!activeSeason || ready.length === 0) return;
    setImporting(true);
    try {
      const result = await importStudents(ready, activeSeason.id, existingIds, batchLabel.trim() || null);
      setLastResult({ created: result.created, skipped: result.skipped + skipped.length, invalid: invalid.length });
      toast(`Imported ${result.created} student${result.created === 1 ? '' : 's'}. They’re ready for the sorting ceremony.`, 'success');
      clear();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <AdminSection
      title="Import roster"
      description="Drop a GoSOLAR export (.xlsx) or a CSV — it imports as-is. Required columns: name (or Student Name) and email. Optional: class, major, id (Panther ID), phone. Everyone arrives unsorted and gets a house at the sorting ceremony, then creates an account with that email."
      actions={
        <button
          type="button"
          className="btn-text"
          onClick={() =>
            downloadCsv('house-points-students-template.csv', [
              ['name', 'email', 'class', 'major', 'id', 'phone'],
              ['Tristan Adams', 'tadams@student.gsu.edu', 'Freshman', 'Game Design', '002000001', '4045550101'],
              ['Maya Johnson', 'mjohnson@student.gsu.edu', 'Senior', 'Media Entrepreneurship', '002000002', '4045550102'],
            ])
          }
        >
          Download template
        </button>
      }
    >
      <label
        className="flex cursor-pointer flex-col items-center justify-center rounded-card border-2 border-dashed border-gold/30 bg-royal/40 px-4 py-7 text-center transition hover:border-gold/60"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files[0];
          if (file) parseFile(file);
        }}
      >
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#D4A843" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 16 V4 M7 9 L12 4 L17 9" />
          <path d="M4 15 V19 A1 1 0 0 0 5 20 H19 A1 1 0 0 0 20 19 V15" />
        </svg>
        <span className="mt-2 font-heading text-sm font-bold text-gold-light">{fileName ?? 'Choose an Excel (.xlsx) or CSV file'}</span>
        <span className="mt-0.5 text-xs text-white/45">or drop it here</span>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) parseFile(file);
          }}
        />
      </label>

      {parseError && <Notice tone="error" className="mt-3">{parseError}</Notice>}
      {lastResult && (
        <Notice tone="success" className="mt-3">
          {lastResult.created} imported
          {lastResult.skipped > 0 && ` · ${lastResult.skipped} already on the rolls`}
          {lastResult.invalid > 0 && ` · ${lastResult.invalid} rows had errors and were skipped`}
        </Notice>
      )}

      {rows.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap gap-3 text-xs">
            <span className="text-emerald-300">{ready.length} ready</span>
            {skipped.length > 0 && <span className="text-white/50">{skipped.length} already on the rolls</span>}
            {invalid.length > 0 && <span className="text-red-300">{invalid.length} with errors</span>}
          </div>
          <div className="max-h-72 overflow-auto rounded-lg border border-white/10 scroll-thin">
            <table className="w-full min-w-[660px] text-left text-sm">
              <thead className="sticky top-0 bg-royal-panel font-heading text-[10px] uppercase tracking-[0.14em] text-white/50">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Panther ID</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Major</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {rows.map((r) => (
                  <tr key={r.line} className={r.problem ? 'bg-red-500/[0.06]' : undefined}>
                    <td className="px-3 py-2 text-white/40">{r.line}</td>
                    <td className="px-3 py-2">{r.name || '—'}</td>
                    <td className="px-3 py-2 text-white/55 tabular-nums">{r.pantherId ?? '—'}</td>
                    <td className="px-3 py-2 text-white/70">{r.email || '—'}</td>
                    <td className="px-3 py-2 text-white/55">{r.classYear ?? '—'}</td>
                    <td className="px-3 py-2 text-white/55">{r.major ?? '—'}</td>
                    <td className="px-3 py-2 text-xs">
                      {r.problem ? (
                        <span className="text-red-300">{r.problem}</span>
                      ) : r.skip ? (
                        <span className="text-white/45">Skip — exists</span>
                      ) : r.nonGsu ? (
                        <span className="text-amber-300" title="Not a GSU address — imports fine, but real students should use their GSU email">Ready · non-GSU</span>
                      ) : (
                        <span className="text-emerald-300">Ready</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 rounded-lg border border-white/10 bg-royal/30 px-3 py-2.5">
            <label className="label" htmlFor="import-batch">Batch label</label>
            <input
              id="import-batch"
              className="input py-1.5 text-sm"
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              placeholder="e.g. gosolar-fall-2026"
              autoComplete="off"
            />
            <p className="mt-1 text-[11px] text-white/40">
              Tags every student in this import so the whole batch can be removed later in one step — people already on the rolls are never tagged or touched.
            </p>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" className="btn btn-gold" disabled={!activeSeason || ready.length === 0 || importing} onClick={runImport}>
              {importing && <Spinner size={14} />}
              Import {ready.length} student{ready.length === 1 ? '' : 's'}
            </button>
            <button type="button" className="btn-text" onClick={clear}>
              Clear
            </button>
          </div>
        </div>
      )}
    </AdminSection>
  );
}
