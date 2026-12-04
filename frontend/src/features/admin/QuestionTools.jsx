import { QuestionOrder } from './actions';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Bold, Code, Italic, List } from 'lucide-react';
import { Button, Card, RadioCard, Textarea } from '../../components/ui/index.js';
import { FormattedText } from '../../components/shared/FormattedText';
import { useResource } from '../../hooks/useResource';
import { get } from '../../api/client';
import { ResourceState } from '../../components/admin/AdminUI';

export function RichTextField({
  label,
  registration,
  value,
  onValueChange,
  error,
  maxLength = 10000,
  rows = 5,
}) {
  const input = useRef(null);
  function wrap(before, after = before) {
    const field = input.current;
    const start = field?.selectionStart || 0;
    const end = field?.selectionEnd || start;
    const next =
      value.slice(0, start) + before + value.slice(start, end) + after + value.slice(end);
    onValueChange(next);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + before.length, end + before.length);
    });
  }
  return (
    <div className="admin-rich-field">
      <div role="toolbar" aria-label={`${label} formatting`}>
        <Button variant="ghost" size="icon" aria-label="Bold text" onClick={() => wrap('**')}>
          <Bold size={16} />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Italic text" onClick={() => wrap('*')}>
          <Italic size={16} />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Code text" onClick={() => wrap('`')}>
          <Code size={16} />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Bullet line" onClick={() => wrap('- ', '')}>
          <List size={16} />
        </Button>
        <span>Formatting preview appears below</span>
      </div>
      <Textarea
        label={label}
        {...registration}
        ref={(node) => {
          input.current = node;
          registration.ref(node);
        }}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        error={error}
        rows={rows}
        maxLength={maxLength}
      />
    </div>
  );
}
export function LiveQuestionPreview({ values }) {
  return (
    <Card className="admin-live-preview">
      <span className="portal-eyebrow">LIVE STUDENT PREVIEW</span>
      <h3>
        <FormattedText>{values.prompt || 'Your question will appear here.'}</FormattedText>
      </h3>
      <fieldset disabled>
        <legend className="sr-only">Preview answer options</legend>
        {values.options.map((option, index) => (
          <RadioCard
            key={index}
            name="student-preview-answer"
            letter={String.fromCharCode(65 + index)}
            label={
              <FormattedText>
                {option.text || `Option ${String.fromCharCode(65 + index)}`}
              </FormattedText>
            }
            checked={false}
            readOnly
          />
        ))}
      </fieldset>
      <p className="ui-description">The correct-answer selection stays private until submission.</p>
      <details>
        <summary>Explanation preview after submission</summary>
        <p>
          <FormattedText>{values.explanation || 'No explanation entered.'}</FormattedText>
        </p>
      </details>
    </Card>
  );
}
export function QuestionSidebar({ examId, currentId, onPositionsSaved }) {
  const resource = useResource(
    (signal) =>
      examId
        ? get('/admin/questions', { exam_id: examId, per_page: 100 }, signal)
        : Promise.resolve({ items: [], pagination: { total: 0 } }),
    [examId],
  );
  return (
    <aside className="admin-question-rail">
      <h2>In this examination</h2>
      <ResourceState resource={resource}>
        {(data) => (
          <>
            <p className="ui-description">{data.pagination.total} questions · first 100 shown</p>
            <QuestionOrder
              key={data.items.map((item) => `${item.id}:${item.position}`).join(',')}
              items={data.items}
              onSaved={(positions) => {
                onPositionsSaved?.(positions);
                resource.reload();
              }}
            />
            <nav aria-label="Question editor navigation">
              {data.items.map((item) => (
                <Link
                  key={item.id}
                  to={`/admin/questions/${item.id}/edit`}
                  aria-current={String(item.id) === String(currentId) ? 'page' : undefined}
                >
                  <span>{item.position}</span>
                  {item.prompt.slice(0, 90)}
                </Link>
              ))}
            </nav>
            <Link className="text-link" to={`/admin/questions?exam_id=${examId}`}>
              Manage all questions
            </Link>
          </>
        )}
      </ResourceState>
    </aside>
  );
}
