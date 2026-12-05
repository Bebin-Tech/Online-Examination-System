import { Link, useSearchParams } from 'react-router-dom';
import { get } from '../api/client';
import { useResource } from '../hooks/useResource';
import { Badge, Button, Card } from '../components/ui/index.js';
import { DataTable, Pagination } from '../components/shared/DataTable';
import { PageHeading, ResourceState } from '../features/student/components';
import { number } from '../utils/format';

export function Leaderboard() {
  const [params, setParams] = useSearchParams();
  const page = Math.min(10000, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
  const resource = useResource(
    (signal) => get('/leaderboard', { page, per_page: 20 }, signal),
    [page],
  );
  return (
    <div className="student-page">
      <PageHeading
        eyebrow="LEARN TOGETHER"
        title="Portal leaderboard"
        description="Average scores across all completed attempts, including timeouts. Only students who choose to share appear here. Ties use best score, then a stable account order."
        action={
          <Button asChild variant="secondary">
            <Link to="/profile">Privacy settings</Link>
          </Button>
        }
      />
      <ResourceState resource={resource} label="Loading leaderboard">
        {resource.data && (
          <>
            <Card>
              <p>
                {resource.data.opted_in
                  ? resource.data.your_rank
                    ? `Your current position: ${resource.data.your_rank}.`
                    : 'You are sharing. Complete an exam to join the leaderboard.'
                  : 'Your profile is private. You can view rankings without sharing your own scores.'}
              </p>
            </Card>
            <DataTable
              caption="Consenting students, ordered by average score"
              rows={resource.data.items}
              rowKey="rank"
              pageSize={20}
              hidePagination
              preferenceKey="student-leaderboard"
              columns={[
                { key: 'rank', label: 'Rank' },
                {
                  key: 'display_name',
                  label: 'Student',
                  render: (row) => (
                    <span>
                      {row.display_name} {row.is_you && <Badge tone="primary">You</Badge>}
                    </span>
                  ),
                },
                {
                  key: 'average_percentage',
                  label: 'Average',
                  render: (row) => `${number(row.average_percentage)}%`,
                },
                {
                  key: 'best_percentage',
                  label: 'Best',
                  render: (row) => `${number(row.best_percentage)}%`,
                },
                { key: 'attempts', label: 'Completed attempts' },
              ]}
              emptyTitle="No shared scores yet"
              emptyDescription="Students appear after opting in and completing an exam."
            />
            <Pagination
              page={page}
              pageSize={20}
              total={resource.data.pagination.total}
              onPageChange={(value) => setParams({ page: String(value) })}
            />
          </>
        )}
      </ResourceState>
    </div>
  );
}
