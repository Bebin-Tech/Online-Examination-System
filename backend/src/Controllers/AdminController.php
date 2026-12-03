<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Services\AdminAuthoringService;
use App\Services\AdminDirectoryService;
use App\Services\AdminReportService;
use App\Services\CsvQuestionService;
use App\Services\RateLimiter;
use App\Utils\AdminInput;
use App\Utils\ApiException;
use App\Utils\Query;
use App\Utils\Request;
use App\Utils\Response;
use App\Utils\Validator;

final class AdminController
{
    private const RESULT_FILTERS = ['exam_id', 'student_id', 'subject', 'passed', 'date_from', 'date_to',
        'search', 'sort', 'direction'];

    public function __construct(
        private readonly AdminAuthoringService $authoring,
        private readonly AdminDirectoryService $directory,
        private readonly CsvQuestionService $csv,
        private readonly AdminReportService $reports,
        private readonly RateLimiter $limiter
    ) {
    }

    public function exams(Request $request): Response
    {
        return new Response($this->directory->exams(Query::read([
            'page', 'per_page', 'status', 'is_active', 'search',
        ])));
    }

    public function exam(Request $request, array $params): Response
    {
        Query::read([]);
        return new Response(['exam' => $this->authoring->presentExam($this->authoring->exam((int) $params['id']))]);
    }

    public function createExam(Request $request): Response
    {
        $this->mutation($request);
        return new Response(
            ['exam' => $this->authoring->saveExam($request->user, $request->json(), null)],
            'Exam created.',
            201
        );
    }

    public function updateExam(Request $request, array $params): Response
    {
        $this->mutation($request);
        return new Response(
            ['exam' => $this->authoring->saveExam($request->user, $request->json(), (int) $params['id'])],
            'Exam updated.'
        );
    }

    public function deleteExam(Request $request, array $params): Response
    {
        $this->mutation($request);
        $this->emptyBody($request);
        return new Response(
            ['exam' => $this->authoring->deleteExam($request->user, (int) $params['id'])],
            'Exam archived.'
        );
    }

    public function questions(Request $request): Response
    {
        return new Response($this->directory->questions(Query::read([
            'page', 'per_page', 'exam_id', 'subject', 'difficulty', 'search',
        ])));
    }

    public function question(Request $request, array $params): Response
    {
        Query::read([]);
        return new Response(['question' => $this->authoring->question((int) $params['id'])]);
    }

    public function createQuestion(Request $request): Response
    {
        $this->mutation($request);
        return new Response(
            ['question' => $this->authoring->saveQuestion($request->user, $request->json(), null)],
            'Question created.',
            201
        );
    }

    public function updateQuestion(Request $request, array $params): Response
    {
        $this->mutation($request);
        return new Response(
            ['question' => $this->authoring->saveQuestion($request->user, $request->json(), (int) $params['id'])],
            'Question updated.'
        );
    }

    public function deleteQuestion(Request $request, array $params): Response
    {
        $this->mutation($request);
        $this->emptyBody($request);
        return new Response($this->authoring->deleteQuestion($request->user, (int) $params['id']), 'Question deleted.');
    }

    public function importCsv(Request $request): Response
    {
        $this->mutation($request);
        $this->limiter->consume('csv:user:' . $request->user['id'], 20);
        if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 2162688) {
            throw new ApiException(413, 'CSV request body exceeds the upload limit.');
        }
        $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
        if ($type !== 'multipart/form-data') {
            throw new ApiException(415, 'Send a multipart/form-data CSV upload.');
        }
        Validator::only($_POST, ['exam_id', 'mode']);
        Validator::only($_FILES, ['file']);
        if (!is_string($_POST['exam_id'] ?? null) || !preg_match('/^[1-9][0-9]{0,8}$/D', $_POST['exam_id'])) {
            Validator::fail(['exam_id' => ['Provide a positive exam ID.']]);
        }
        $mode = $_POST['mode'] ?? 'preview';
        if (!in_array($mode, ['preview', 'commit'], true)) {
            Validator::fail(['mode' => ['Choose preview or commit.']]);
        }
        $file = $_FILES['file'] ?? null;
        if (!is_array($file) || !is_int($file['error'] ?? null)) {
            Validator::fail(['file' => ['Upload one CSV file.']]);
        }
        if (in_array($file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
            throw new ApiException(413, 'CSV upload exceeds the PHP or application limit.');
        }
        if ($file['error'] !== UPLOAD_ERR_OK || !is_string($file['tmp_name']) || !is_uploaded_file($file['tmp_name'])) {
            throw new ApiException(422, 'CSV upload failed or is incomplete.');
        }
        if ($file['size'] > 2097152) {
            throw new ApiException(413, 'CSV upload exceeds 2 MB.');
        }
        $content = file_get_contents($file['tmp_name'], false, null, 0, 2097153);
        if ($content === false) {
            throw new ApiException(422, 'Cannot read uploaded CSV.');
        }
        $examId = (int) $_POST['exam_id'];
        $preview = $this->csv->parse($content, $examId);
        if (!$preview['valid']) {
            return new Response(
                ['valid' => false, 'row_count' => $preview['row_count'], 'rows' => $preview['rows']],
                'CSV validation failed. Nothing was imported.',
                422,
                ['rows' => $preview['errors']]
            );
        }
        if ($mode === 'preview') {
            return new Response($preview, 'CSV preview is valid. Nothing has been imported.');
        }
        return new Response(
            $this->csv->commit($request->user, $examId, $preview, $content),
            'Questions imported.',
            201
        );
    }

    public function results(Request $request): Response
    {
        return new Response($this->reports->results(Query::read([...self::RESULT_FILTERS, 'page', 'per_page'])));
    }

    public function review(Request $request, array $params): Response
    {
        Query::read([]);
        return new Response($this->reports->review((int) $params['id']));
    }

    public function export(Request $request): Response
    {
        $this->limiter->consume('exports:user:' . $request->user['id'], 10);
        return $this->reports->export($request->user, Query::read([...self::RESULT_FILTERS, 'format']));
    }

    public function students(Request $request): Response
    {
        return new Response($this->directory->students(Query::read(['page', 'per_page', 'search', 'is_active'])));
    }

    public function activate(Request $request, array $params): Response
    {
        $this->mutation($request);
        $data = $request->json();
        Validator::only($data, ['is_active', 'reason']);
        $active = (bool) AdminInput::flag($data['is_active'] ?? null, 'is_active');
        $reason = AdminInput::text($data['reason'] ?? null, 'reason', 500);
        return new Response(
            $this->directory->activate($request->user, (int) $params['id'], $active, $reason),
            'Student activation updated.'
        );
    }

    public function stats(Request $request): Response
    {
        return new Response($this->reports->stats(Query::read(['exam_id', 'date_from', 'date_to'])));
    }

    public function audits(Request $request): Response
    {
        return new Response($this->directory->audits(Query::read(['page', 'per_page', 'actor_id'])));
    }

    private function mutation(Request $request): void
    {
        $this->limiter->consume('admin-write:user:' . $request->user['id'], 120, 60, 60);
    }

    private function emptyBody(Request $request): void
    {
        if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0 || isset($_SERVER['CONTENT_TYPE'])) {
            Validator::only($request->json(), []);
        }
    }
}
