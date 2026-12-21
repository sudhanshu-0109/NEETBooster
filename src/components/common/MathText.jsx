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
