import React from 'react';

interface RichTextProps {
  text: string;
  className?: string;
}

/** Safe inline markdown renderer (bold + inline code + paragraphs) without dangerouslySetInnerHTML. */
export const RichText: React.FC<RichTextProps> = ({ text, className = '' }) => {
  const lines = text.split('\n');

  const renderInline = (line: string, keyPrefix: string) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return tokens.map((tok, idx) => {
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-white">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return (
          <code
            key={`${keyPrefix}-${idx}`}
            className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[12px] text-cyan-300 border border-slate-700/60"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${idx}`}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className={`space-y-1.5 leading-relaxed ${className}`}>
      {lines.map((line, i) =>
        line.trim() === '' ? (
          <div key={i} className="h-1" />
        ) : (
          <p key={i}>{renderInline(line, `l${i}`)}</p>
        )
      )}
    </div>
  );
};
