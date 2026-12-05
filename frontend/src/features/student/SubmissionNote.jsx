import { get } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import { noAnswersSubmitted } from '../../utils/presentation';

export function SubmissionNote({ item }) {
  // A zero can also come from wrong answers. Fetch the immutable review before labeling a skipped attempt.
  const resource = useResource(
    (signal) =>
      Number(item.score) === 0 && !noAnswersSubmitted(item)
        ? get(`/attempts/${item.id}/result`, undefined, signal)
        : Promise.resolve(null),
    [item.id, item.score],
  );
  return noAnswersSubmitted(item) || (resource.data && noAnswersSubmitted(resource.data)) ? (
    <span className="student-empty-submission">No answers submitted</span>
  ) : null;
}
