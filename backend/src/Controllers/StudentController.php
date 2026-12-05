<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Services\AttemptService;
use App\Services\AttemptIntegrityService;
use App\Services\RateLimiter;
use App\Services\StudentCatalogService;
use App\Utils\Query;
use App\Utils\Request;
use App\Utils\Response;
use App\Utils\Validator;

final class StudentController
{
    public function __construct(
        private readonly StudentCatalogService $catalog,
        private readonly AttemptService $attempts,
        private readonly RateLimiter $limiter
    ) {
    }

    public function exams(Request $request): Response
    {
        return new Response($this->catalog->exams($request->user, Query::read([
            'page', 'per_page', 'subject', 'search', 'availability',
        ])));
    }

    public function exam(Request $request, array $params): Response
    {
        Query::read([]);
        return new Response($this->catalog->exams($request->user, [], (int) $params['id']));
    }

    public function start(Request $request, array $params): Response
    {
        $this->emptyBody($request);
        $this->limiter->consume('start:user:' . $request->user['id'], 60, 60, 60);
        $result = $this->attempts->start($request->user, (int) $params['id']);
        $created = $result['created'];
        unset($result['created']);
        return new Response($result, $created ? 'Attempt started.' : 'Active attempt resumed.', $created ? 201 : 200);
    }

    public function resume(Request $request, array $params): Response
    {
        Query::read([]);
        return new Response(['attempt' => $this->attempts->resume($request->user, (int) $params['id'])]);
    }

    public function answer(Request $request, array $params): Response
    {
        $this->limiter->consume('answers:user:' . $request->user['id'], 120, 60, 60);
        $data = $request->json();
        Validator::only($data, ['revision', 'answers']);
        if (!is_int($data['revision'] ?? null) || $data['revision'] < 1 || $data['revision'] > 4294967295) {
            Validator::fail(['revision' => ['Revision must be a positive unsigned 32-bit integer.']]);
        }
        if (!is_array($data['answers'] ?? null) || count($data['answers']) < 1 || count($data['answers']) > 100) {
            Validator::fail(['answers' => ['Send between 1 and 100 answer objects.']]);
        }
        $changes = [];
        $seen = [];
        foreach ($data['answers'] as $row) {
            if (!$row instanceof \stdClass) {
                Validator::fail(['answers' => ['Each answer must be an object.']]);
            }
            $row = (array) $row;
            Validator::only($row, ['question_id', 'selected_option_id', 'marked_for_review']);
            if (
                !is_int($row['question_id'] ?? null) || $row['question_id'] < 1
                || isset($seen[$row['question_id']]) || !array_key_exists('selected_option_id', $row)
                || ($row['selected_option_id'] !== null
                    && (!is_int($row['selected_option_id']) || $row['selected_option_id'] < 1))
                || !is_bool($row['marked_for_review'] ?? null)
            ) {
                Validator::fail(['answers' => [
                    'Use unique positive question IDs, an option ID or null, and a boolean review flag.',
                ]]);
            }
            $seen[$row['question_id']] = true;
            $changes[] = $row;
        }
        return new Response(
            $this->attempts->answer($request->user, (int) $params['id'], $data['revision'], $changes),
            'Answers saved.'
        );
    }

    public function submit(Request $request, array $params): Response
    {
        $this->emptyBody($request);
        return new Response($this->attempts->submit($request->user, (int) $params['id']), 'Attempt finalized.');
    }

    public function result(Request $request, array $params): Response
    {
        Query::read([]);
        return new Response($this->attempts->result($request->user, (int) $params['id']));
    }

    public function integrity(Request $request, array $params): Response
    {
        Query::read([]);
        return new Response($this->attempts->integrity($request->user, (int) $params['id']));
    }

    public function events(Request $request, array $params): Response
    {
        Query::read([]);
        $this->limiter->consume('events:user:' . $request->user['id'], 60, 60, 60);
        $events = AttemptIntegrityService::validate($request->json());
        return new Response(
            $this->attempts->integrity($request->user, (int) $params['id'], $events),
            'Events recorded.'
        );
    }

    public function results(Request $request): Response
    {
        return new Response($this->catalog->results($request->user, Query::read([
            'page', 'per_page', 'subject', 'exam_id', 'passed',
        ])));
    }

    public function stats(Request $request): Response
    {
        Query::read([]);
        return new Response($this->catalog->stats($request->user));
    }

    public function leaderboard(Request $request): Response
    {
        return new Response($this->catalog->leaderboard($request->user, Query::read(['page', 'per_page'])));
    }

    private function emptyBody(Request $request): void
    {
        if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0 || isset($_SERVER['CONTENT_TYPE'])) {
            Validator::only($request->json(), []);
        }
    }
}
