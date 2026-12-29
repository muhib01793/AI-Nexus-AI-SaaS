import { Fragment } from 'react';

function InlineText({ text }: { text: string }) {
  const pieces = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return <>{pieces.map((piece, index) => {
    if (piece.startsWith('`') && piece.endsWith('`')) return <code key={index} className="assistant-inline-code">{piece.slice(1, -1)}</code>;
    if (piece.startsWith('**') && piece.endsWith('**')) return <strong key={index}>{piece.slice(2, -2)}</strong>;
    if (piece.startsWith('*') && piece.endsWith('*')) return <em key={index}>{piece.slice(1, -1)}</em>;
    return <Fragment key={index}>{piece}</Fragment>;
  })}</>;
}

export function AssistantMarkdown({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);
  return <div className="assistant-markdown">{blocks.map((block, index) => {
    if (!block.startsWith('```')) return <span key={index} style={{ whiteSpace: 'pre-wrap' }}><InlineText text={block} /></span>;
    const code = block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
    return <pre key={index} className="assistant-code" style={{ overflowX: 'auto', whiteSpace: 'pre-wrap', margin: '10px 0' }}><code>{code}</code></pre>;
  })}</div>;
}
