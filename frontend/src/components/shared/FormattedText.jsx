import { Fragment } from 'react';

// A deliberately small formatting grammar. React escapes all text; HTML and URLs are never interpreted.
function inline(value) {
  return value
    .split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g)
    .map((part, index) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : part.startsWith('*') && part.endsWith('*') ? (
        <em key={index}>{part.slice(1, -1)}</em>
      ) : part.startsWith('`') && part.endsWith('`') ? (
        <code key={index}>{part.slice(1, -1)}</code>
      ) : (
        <Fragment key={index}>{part}</Fragment>
      ),
    );
}
export function FormattedText({ children }) {
  return (
    <span className="formatted-text">
      {String(children || '')
        .split('\n')
        .map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {inline(line.startsWith('- ') ? `• ${line.slice(2)}` : line)}
          </Fragment>
        ))}
    </span>
  );
}
