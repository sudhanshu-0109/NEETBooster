import { useMemo } from 'react';
import katex from 'katex';

/**
 * Safely renders text containing optional inline ($...$) or display ($$...$$) LaTeX
 * equations alongside normal Unicode chemistry/physics text.
 * Uses KaTeX with trust: false to stay completely safe offline.
 */
export function MathText({ text = '', className = '' }) {
  const parts = useMemo(() => {
    if (!text) return [];
    const str = String(text);
    const regex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
    const out = [];
    let last = 0;
    let m;
    while ((m = regex.exec(str)) !== null) {
      if (m.index > last) {
        out.push({ kind: 'text', value: str.slice(last, m.index) });
      }
      const raw = m[0];
      const display = raw.startsWith('$$');
      const expr = display ? raw.slice(2, -2) : raw.slice(1, -1);
      try {
        const html = katex.renderToString(expr, {
          displayMode: display,
          throwOnError: false,
          trust: false,
          strict: false,
        });
        out.push({ kind: 'math', html, display });
      } catch {
        out.push({ kind: 'text', value: raw });
      }
      last = m.index + raw.length;
    }
    if (last < str.length) {
      out.push({ kind: 'text', value: str.slice(last) });
    }
    return out;
  }, [text]);

  if (!text) return null;
  if (parts.length === 1 && parts[0].kind === 'text') {
    return <span className={className}>{parts[0].value}</span>;
  }

  return (
    <span className={className}>
      {parts.map((p, idx) =>
        p.kind === 'text' ? (
          <span key={idx}>{p.value}</span>
        ) : (
          <span
            key={idx}
            dangerouslySetInnerHTML={{ __html: p.html }}
          />
        ),
      )}
    </span>
  );
}

/**
 * Split a label like "(A) Thylakoids" or "I. Pine" or "a. Organ level" into { label, body }
 * so match cells and statement rows display crisp, aligned identifiers.
 */
function splitLeadingLabel(cell = '') {
  const s = String(cell).trim();
  const m = s.match(/^(\([A-Za-z0-9IVX]+\)|[A-Ea-e1-5]\.|[IVX]+\.|[i]{1,3}v?\.|\(?[ivx]+\))\s+([\s\S]+)$/);
  if (m) return { label: m[1], body: m[2] };
  return { label: '', body: s };
}

/**
 * Parse structured question text (Match the Following tab-delimited blocks,
 * Assertion & Reason pairs, Statement I/II pairs, or multi-paragraph text)
 * while keeping normal single-paragraph MCQs on a lightweight fast path.
 */
export function parseStructuredStem(text = '') {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return { kind: 'plain', value: '' };

  // 1. Canonical tab-delimited Match-the-Following block:
  //    optional intro lines\n<Header1>\t<Header2>\n<Left>\t<Right>\n...\noptional footer lines
  if (raw.includes('\t')) {
    const lines = raw.split('\n');
    const tabIdxs = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('\t')) tabIdxs.push(i);
    }
    if (tabIdxs.length >= 3) {
      const start = tabIdxs[0];
      const end = tabIdxs[tabIdxs.length - 1];
      const introLines = lines.slice(0, start).map((l) => l.trim()).filter(Boolean);
      const footerLines = lines.slice(end + 1).map((l) => l.trim()).filter(Boolean);
      const tableLines = lines.slice(start, end + 1).filter((l) => l.includes('\t'));
      const headerParts = tableLines[0].split('\t').map((c) => c.trim());
      if (headerParts.length === 2 && headerParts[0] && headerParts[1]) {
        const rows = tableLines.slice(1).map((ln) => {
          const cols = ln.split('\t');
          return [
            (cols[0] || '').trim(),
            (cols.slice(1).join(' ') || '').trim(),
          ];
        });
        return {
          kind: 'match',
          intro: introLines.join(' '),
          col1Header: headerParts[0],
          col2Header: headerParts[1],
          rows,
          footer: footerLines.join(' '),
        };
      }
    }
  }

  // 2. Assertion & Reason formatting
  const arMatch = raw.match(
    /^([\s\S]*?)\b(Assertion\s*(?:\(A\))?\s*:|\(A\)\s*:)\s*([\s\S]+?)\s+(Reason\s*(?:\(R\))?\s*:|\(R\)\s*:)\s*([\s\S]+)$/i,
  );
  if (arMatch) {
    const preamble = arMatch[1].trim();
    const aLabel = arMatch[2].replace(/\s*:$/, '').trim() + ':';
    const aBody = arMatch[3].trim();
    const rLabel = arMatch[4].replace(/\s*:$/, '').trim() + ':';
    let rBody = arMatch[5].trim();
    let closing = '';
    const closeM = rBody.match(/([\s\S]+?)\s+(In the light of the above statements[\s\S]*|Choose the (?:most appropriate|correct)[\s\S]*)$/i);
    if (closeM) {
      rBody = closeM[1].trim();
      closing = closeM[2].trim();
    }
    return {
      kind: 'labeled',
      preamble,
      items: [
        { label: aLabel, body: aBody },
        { label: rLabel, body: rBody },
      ],
      closing,
    };
  }

  // 3. Statement I / II (or III) formatting
  const stmtMatch = raw.match(
    /^([\s\S]*?)\b(Statement\s*[-–]?\s*(?:I|1)\s*:)\s*([\s\S]+?)\s+(Statement\s*[-–]?\s*(?:II|2)\s*:)\s*([\s\S]+)$/i,
  );
  if (stmtMatch) {
    const preamble = stmtMatch[1].trim();
    const s1Label = stmtMatch[2].trim();
    const s1Body = stmtMatch[3].trim();
    const s2Label = stmtMatch[4].trim();
    let s2Rest = stmtMatch[5].trim();
    let closing = '';
    const closeM = s2Rest.match(/([\s\S]+?)\s+(In the light of the above statements[\s\S]*|Choose the (?:most appropriate|correct)[\s\S]*)$/i);
    if (closeM) {
      s2Rest = closeM[1].trim();
      closing = closeM[2].trim();
    }
    return {
      kind: 'labeled',
      preamble,
      items: [
        { label: s1Label, body: s1Body },
        { label: s2Label, body: s2Rest },
      ],
      closing,
    };
  }

  // 4. Multi-line paragraphs (e.g. statement lists separated by \n)
  if (raw.includes('\n')) {
    const paras = raw.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    if (paras.length > 1) {
      return { kind: 'lines', lines: paras };
    }
  }

  return { kind: 'plain', value: raw };
}

/**
 * Shared responsive renderer for all NEET question stems:
 * - Match the Following -> semantic <table> on tablet/desktop (>=600px),
 *   stacked Column I / Column II panels on narrow mobile (<600px) so items
 *   never clip, wrap awkwardly, or imply false side-by-side pairings.
 * - Assertion & Reason / Statement I & II -> cleanly separated labeled blocks.
 * - Standard MCQs -> inline MathText with zero extra DOM overhead.
 */
export function QuestionStem({ text = '', className = '' }) {
  const parsed = useMemo(() => parseStructuredStem(text), [text]);

  if (!text) return null;

  if (parsed.kind === 'plain') {
    return <MathText text={parsed.value} className={className} />;
  }

  if (parsed.kind === 'lines') {
    return (
      <div className={`qstem-structured ${className}`}>
        {parsed.lines.map((line, i) => (
          <p key={i} className="qstem-para">
            <MathText text={line} />
          </p>
        ))}
      </div>
    );
  }

  if (parsed.kind === 'labeled') {
    return (
      <div className={`qstem-structured ${className}`}>
        {parsed.preamble && (
          <p className="qstem-para qstem-preamble">
            <MathText text={parsed.preamble} />
          </p>
        )}
        <div className="qstem-callouts">
          {parsed.items.map((item, i) => (
            <p key={i} className="qstem-callout">
              <strong className="qstem-label">{item.label}</strong>{' '}
              <MathText text={item.body} />
            </p>
          ))}
        </div>
        {parsed.closing && (
          <p className="qstem-para qstem-footer">
            <MathText text={parsed.closing} />
          </p>
        )}
      </div>
    );
  }

  // Match the Following
  const leftItems = parsed.rows.map((r) => r[0]).filter(Boolean);
  const rightItems = parsed.rows.map((r) => r[1]).filter(Boolean);

  return (
    <div className={`qstem-structured ${className}`}>
      {parsed.intro && (
        <p className="qstem-para qstem-intro">
          <MathText text={parsed.intro} />
        </p>
      )}

      {/* Tablet & Desktop: crisp semantic side-by-side table */}
      <div className="match-table-wrap match-wide-only">
        <table className="match-table">
          <thead>
            <tr>
              <th scope="col"><MathText text={parsed.col1Header} /></th>
              <th scope="col"><MathText text={parsed.col2Header} /></th>
            </tr>
          </thead>
          <tbody>
            {parsed.rows.map(([c1, c2], idx) => {
              const l = splitLeadingLabel(c1);
              const r = splitLeadingLabel(c2);
              return (
                <tr key={idx}>
                  <td>
                    {c1 ? (
                      <div className="match-cell">
                        {l.label && <strong className="match-key">{l.label}</strong>}
                        <span><MathText text={l.body} /></span>
                      </div>
                    ) : null}
                  </td>
                  <td>
                    {c2 ? (
                      <div className="match-cell">
                        {r.label && <strong className="match-key">{r.label}</strong>}
                        <span><MathText text={r.body} /></span>
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Narrow Mobile (<600px): stacked Column I then Column II cards so nothing implies a false row match */}
      <div className="match-stacked match-mobile-only">
        <section className="match-stack-group" aria-label={parsed.col1Header}>
          <div className="match-stack-head"><MathText text={parsed.col1Header} /></div>
          <ul className="match-stack-list">
            {leftItems.map((item, idx) => {
              const l = splitLeadingLabel(item);
              return (
                <li key={idx} className="match-cell">
                  {l.label && <strong className="match-key">{l.label}</strong>}
                  <span><MathText text={l.body} /></span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="match-stack-group" aria-label={parsed.col2Header}>
          <div className="match-stack-head"><MathText text={parsed.col2Header} /></div>
          <ul className="match-stack-list">
            {rightItems.map((item, idx) => {
              const r = splitLeadingLabel(item);
              return (
                <li key={idx} className="match-cell">
                  {r.label && <strong className="match-key">{r.label}</strong>}
                  <span><MathText text={r.body} /></span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {parsed.footer && (
        <p className="qstem-para qstem-footer">
          <MathText text={parsed.footer} />
        </p>
      )}
    </div>
  );
}
