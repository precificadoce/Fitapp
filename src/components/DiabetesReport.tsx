import React, { useMemo, useState } from 'react';
import { Printer, MessageCircle, Copy, Check, FileText } from 'lucide-react';

interface DiabetesReportProps {
  markdown: string;
  patientName: string;
  lowLimit: number;
  highLimit: number;
}

type Block =
  | { type: 'h1' | 'h2' | 'h3'; text: string }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: Array<{ text: string; level: number }> }
  | { type: 'table'; headers: string[]; rows: string[][] };

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function cleanBulletPrefix(rawLine: string): { marker: 'bullet' | 'ordered' | null; text: string; level: number } {
  const leadingSpaces = rawLine.length - rawLine.trimStart().length;
  const level = leadingSpaces >= 2 ? 1 : 0;
  const trimmed = rawLine.trim();

  // Fix Gemini quirk like "* **Label:**" or "* * **Label:**"
  const doubleBullet = trimmed.match(/^[-*•]\s+[-*•]\s+([\s\S]+)$/);
  if (doubleBullet) {
    return { marker: 'bullet', text: doubleBullet[1].trim(), level: Math.max(level, 1) };
  }

  const bullet = trimmed.match(/^[-*•]\s+([\s\S]+)$/);
  if (bullet) {
    return { marker: 'bullet', text: bullet[1].trim(), level };
  }

  const ordered = trimmed.match(/^(\d{1,2})[.)]\s+([\s\S]+)$/);
  if (ordered) {
    return { marker: 'ordered', text: ordered[2].trim(), level };
  }

  return { marker: null, text: trimmed, level };
}

function parseReportBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    const h3 = trimmed.match(/^###\s+([\s\S]+)$/);
    if (h3) {
      blocks.push({ type: 'h3', text: h3[1].trim() });
      i += 1;
      continue;
    }
    const h2 = trimmed.match(/^##\s+([\s\S]+)$/);
    if (h2) {
      blocks.push({ type: 'h2', text: h2[1].trim() });
      i += 1;
      continue;
    }
    const h1 = trimmed.match(/^#\s+([\s\S]+)$/);
    if (h1) {
      blocks.push({ type: 'h1', text: h1[1].trim() });
      i += 1;
      continue;
    }

    // Markdown pipe table detection
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        if (isTableSeparator(lines[i])) {
          i += 1;
          continue;
        }
        const cells = splitTableRow(lines[i]);
        while (cells.length < headers.length) cells.push('');
        rows.push(cells.slice(0, headers.length));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // List detection (bullet or numbered)
    const first = cleanBulletPrefix(line);
    if (first.marker) {
      const ordered = first.marker === 'ordered';
      const items: Array<{ text: string; level: number }> = [{ text: first.text, level: first.level }];
      i += 1;
      while (i < lines.length) {
        const nextLine = lines[i];
        const nextTrim = nextLine.trim();
        if (!nextTrim) break;
        if (/^#{1,3}\s+/.test(nextTrim) || /^(-{3,}|\*{3,})$/.test(nextTrim)) break;
        if (nextTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) break;
        const parsed = cleanBulletPrefix(nextLine);
        if (parsed.marker) {
          items.push({ text: parsed.text, level: parsed.level });
          i += 1;
        } else {
          // Continuation of previous list item (e.g. italic disclaimer on next line)
          items[items.length - 1].text += ` ${nextTrim}`;
          i += 1;
        }
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next) break;
      if (/^#{1,3}\s+/.test(next) || /^(-{3,}|\*{3,})$/.test(next)) break;
      if (cleanBulletPrefix(lines[i]).marker) break;
      if (next.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) break;
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Safely tokenize **bold**, *italic*, and `code` without raw HTML injection
  const cleaned = text.replace(/\*\s+\*$/g, '').trim();
  const pattern = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;
  const parts = cleaned.split(pattern);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const inner = part.slice(2, -2);
      return (
        <strong key={idx} className="font-semibold text-ink print:text-slate-950">
          {renderInlineFormatting(inner)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      const inner = part.slice(1, -1);
      return (
        <em key={idx} className="italic text-ink-soft print:text-slate-700">
          {inner}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-surface-alt border border-line text-[0.9em] font-mono text-ink print:bg-slate-100 print:border-slate-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    // Strip stray orphaned double/single asterisks at boundaries left by LLM output
    return <React.Fragment key={idx}>{part.replace(/\*{2,}/g, '')}</React.Fragment>;
  });
}

function stripInlineMarkdownForPlainText(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '*$1*')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*{2,}/g, '')
    .trim();
}

function buildWhatsAppText(
  blocks: Block[],
  patientName: string,
  lowLimit: number,
  highLimit: number,
  dateLabel: string,
): string {
  const lines: string[] = [
    `*meushape — Resumo para Consulta*`,
    `Paciente: ${patientName} | Data: ${dateLabel}`,
    `Limites configurados: ${lowLimit}–${highLimit} mg/dL`,
    `━━━━━━━━━━━━━━━━`,
  ];

  for (const block of blocks) {
    if (block.type === 'hr') {
      lines.push('');
      continue;
    }
    if (block.type === 'h1') {
      lines.push('');
      lines.push(`*${stripInlineMarkdownForPlainText(block.text).toUpperCase()}*`);
      continue;
    }
    if (block.type === 'h2') {
      lines.push('');
      lines.push(`*${stripInlineMarkdownForPlainText(block.text)}*`);
      continue;
    }
    if (block.type === 'h3') {
      lines.push('');
      lines.push(`_${stripInlineMarkdownForPlainText(block.text)}_`);
      continue;
    }
    if (block.type === 'paragraph') {
      lines.push(stripInlineMarkdownForPlainText(block.text));
      continue;
    }
    if (block.type === 'list') {
      block.items.forEach((item, idx) => {
        const prefix = block.ordered ? `${idx + 1}. ` : item.level > 0 ? '  ◦ ' : '• ';
        lines.push(`${prefix}${stripInlineMarkdownForPlainText(item.text)}`);
      });
      continue;
    }
    if (block.type === 'table') {
      block.rows.forEach((row) => {
        const summary = block.headers
          .map((h, colIdx) => {
            const val = stripInlineMarkdownForPlainText(row[colIdx] || '');
            if (!val) return '';
            return `${h}: ${val}`;
          })
          .filter(Boolean)
          .join(' | ');
        if (summary) lines.push(`• ${summary}`);
      });
    }
  }

  lines.push('');
  lines.push(`_Resumo organizacional gerado pelo meushape. Não substitui orientação médica._`);

  const joined = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // Keep URL safe for wa.me links on mobile browsers and Android WebView
  if (joined.length > 3500) {
    return `${joined.slice(0, 3420).trim()}\n\n_(Resumo reduzido para caber no WhatsApp. Use "Imprimir / PDF" para ver tudo.)_`;
  }
  return joined;
}

export function DiabetesReport({
  markdown,
  patientName,
  lowLimit,
  highLimit,
}: DiabetesReportProps) {
  const [copied, setCopied] = useState(false);

  const dateLabel = useMemo(() => {
    const now = new Date();
    return now.toLocaleDateString('pt-BR');
  }, []);

  const blocks = useMemo(() => parseReportBlocks(markdown), [markdown]);

  const whatsAppText = useMemo(
    () => buildWhatsAppText(blocks, patientName, lowLimit, highLimit, dateLabel),
    [blocks, patientName, lowLimit, highLimit, dateLabel],
  );

  const whatsAppHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(whatsAppText)}`,
    [whatsAppText],
  );

  const handlePrint = () => {
    window.print();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsAppText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for older WebViews
      const textarea = document.createElement('textarea');
      textarea.value = whatsAppText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div className="diabetes-report-print-root space-y-4">
      {/* Action Bar (hidden when printing) */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-accent-ink text-xs font-bold hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          Imprimir / PDF
        </button>

        <a
          href={whatsAppHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] text-[#052310] text-xs font-bold hover:brightness-105 active:scale-[0.98] transition whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4" />
          Enviar no WhatsApp
        </a>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-elevated border border-line text-ink-soft hover:text-ink text-xs font-semibold transition whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copiado!' : 'Copiar'}
        </button>
      </div>

      {/* Visually Organized Consultation Report Sheet */}
      <article className="diabetes-report-sheet rounded-2xl bg-surface-alt border border-line overflow-hidden print:bg-white print:border-slate-300 print:rounded-none print:shadow-none">
        {/* Report Letterhead */}
        <header className="px-5 py-4 bg-elevated border-b border-line flex flex-wrap items-start justify-between gap-3 print:bg-slate-50 print:border-slate-300">
          <div className="space-y-1">
            <p className="text-xs font-bold text-accent-2 inline-flex items-center gap-1.5 print:text-orange-700">
              <FileText className="w-3.5 h-3.5" />
              meushape · Resumo para Consulta
            </p>
            <p className="text-sm font-semibold text-ink print:text-slate-900">
              Paciente: {patientName}
            </p>
          </div>
          <div className="text-xs text-ink-muted space-y-0.5 sm:text-right font-mono tabular-nums print:text-slate-600">
            <p>Gerado em {dateLabel}</p>
            <p>Faixa configurada: {lowLimit}–{highLimit} mg/dL</p>
          </div>
        </header>

        {/* Rendered Structured Blocks */}
        <div className="p-5 space-y-4 text-[15px] leading-[1.65] text-ink-body print:text-slate-800 print:text-[12px] print:leading-[1.55]">
          {blocks.map((block, idx) => {
            if (block.type === 'hr') {
              return <hr key={idx} className="border-line my-3 print:border-slate-200" />;
            }

            if (block.type === 'h1') {
              return (
                <h3
                  key={idx}
                  className="text-xl font-extrabold tracking-tight text-ink leading-snug pt-1 print:text-slate-950"
                >
                  {renderInlineFormatting(block.text)}
                </h3>
              );
            }

            if (block.type === 'h2') {
              return (
                <div key={idx} className="pt-2 border-t border-line first:border-t-0 first:pt-0 print:border-slate-200">
                  <h4 className="text-base font-bold text-ink leading-snug print:text-slate-950">
                    {renderInlineFormatting(block.text)}
                  </h4>
                </div>
              );
            }

            if (block.type === 'h3') {
              return (
                <h5
                  key={idx}
                  className="text-sm font-bold text-accent-2 pt-1 print:text-orange-700"
                >
                  {renderInlineFormatting(block.text)}
                </h5>
              );
            }

            if (block.type === 'paragraph') {
              return (
                <p key={idx} className="text-ink-body print:text-slate-800">
                  {renderInlineFormatting(block.text)}
                </p>
              );
            }

            if (block.type === 'list') {
              return (
                <div key={idx} className="space-y-2">
                  {block.items.map((item, itemIdx) => (
                    <div
                      key={itemIdx}
                      className={`flex items-start gap-2.5 ${item.level > 0 ? 'pl-5' : ''}`}
                    >
                      {block.ordered ? (
                        <span className="mt-0.5 min-w-[1.4rem] h-5 px-1 rounded bg-accent-2/15 text-accent-2 text-xs font-bold font-mono flex items-center justify-center shrink-0 print:bg-orange-100 print:text-orange-800">
                          {itemIdx + 1}
                        </span>
                      ) : (
                        <span
                          className={`mt-2.5 rounded-full shrink-0 ${
                            item.level > 0
                              ? 'w-1.5 h-1.5 border border-accent-2 print:border-orange-700'
                              : 'w-2 h-2 bg-accent-2 print:bg-orange-700'
                          }`}
                        />
                      )}
                      <p className="flex-1 min-w-0">{renderInlineFormatting(item.text)}</p>
                    </div>
                  ))}
                </div>
              );
            }

            if (block.type === 'table') {
              return (
                <div
                  key={idx}
                  className="overflow-x-auto rounded-xl border border-line print:overflow-visible print:border-slate-300"
                >
                  <table className="w-full text-left border-collapse text-xs sm:text-sm print:text-[11px]">
                    <thead>
                      <tr className="bg-elevated border-b border-line print:bg-slate-100 print:border-slate-300">
                        {block.headers.map((h, hIdx) => (
                          <th
                            key={hIdx}
                            className="py-2.5 px-3 font-bold text-ink whitespace-nowrap print:whitespace-normal print:text-slate-900"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="border-b border-line last:border-b-0 odd:bg-surface/40 print:odd:bg-slate-50/60 print:border-slate-200"
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="py-2.5 px-3 align-top text-ink-body tabular-nums print:text-slate-800"
                            >
                              {renderInlineFormatting(cell || '—')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }

            return null;
          })}
        </div>

        {/* Footer Disclaimer */}
        <footer className="px-5 py-3 bg-elevated/70 border-t border-line text-[11px] text-ink-muted leading-relaxed print:bg-slate-50 print:border-slate-300 print:text-slate-600">
          Documento educativo e organizacional gerado pelo meushape para apoio em consulta. Não prescreve nem altera doses de insulina ou medicamentos e não substitui avaliação médica ou nutricional.
        </footer>
      </article>
    </div>
  );
}
