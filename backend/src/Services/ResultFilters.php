<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\AdminInput;
use App\Utils\Clock;
use App\Utils\Query;
use App\Utils\Validator;

final class ResultFilters
{
    public function build(array $query): array
    {
        $conditions = ['a.status IN (\'submitted\',\'expired\')'];
        $bindings = [];
        foreach (['exam_id', 'student_id'] as $key) {
            if (isset($query[$key])) {
                $conditions[] = ($key === 'exam_id' ? 'a.exam_id' : 'a.user_id') . '=?';
                $bindings[] = Query::number($query, $key, 1, 999999999);
            }
        }
        $subject = Query::choice($query, 'subject', Query::SUBJECTS);
        if ($subject !== null) {
            $conditions[] = 'JSON_CONTAINS(a.snapshot,JSON_OBJECT(\'subject\',?),\'$.questions\')=1';
            $bindings[] = $subject;
        }
        $passed = Query::choice($query, 'passed', ['true', 'false', '1', '0']);
        if ($passed !== null) {
            $conditions[] = 'a.passed=?';
            $bindings[] = (int) in_array($passed, ['true', '1'], true);
        }
        $dates = [];
        foreach (['date_from', 'date_to'] as $key) {
            if (isset($query[$key])) {
                $date = $query[$key];
                $day = (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date);
                $dates[$key] = AdminInput::date($day ? $date . 'T00:00:00Z' : $date, $key);
                $bound = $day && $key === 'date_to' ? Clock::add($dates[$key], 86400) : $dates[$key];
                $conditions[] = 'a.submitted_at' . ($key === 'date_from' ? '>=' : ($day ? '<' : '<=')) . '?';
                $bindings[] = $bound;
            }
        }
        if (isset($dates['date_from'], $dates['date_to']) && $dates['date_from'] > $dates['date_to']) {
            Validator::fail(['date_to' => ['End must not be earlier than start.']]);
        }
        $search = Query::search($query);
        if ($search !== null) {
            $conditions[] = '(u.name LIKE ? ESCAPE \'=\' OR u.email LIKE ? ESCAPE \'=\' '
                . 'OR JSON_UNQUOTE(JSON_EXTRACT(a.snapshot,\'$.exam.title\')) LIKE ? ESCAPE \'=\')';
            array_push($bindings, $search, $search, $search);
        }
        return [' FROM attempts a JOIN users u ON u.id=a.user_id WHERE ' . implode(' AND ', $conditions), $bindings];
    }

    public function order(array $query): string
    {
        $columns = ['submitted_at' => 'a.submitted_at', 'score' => 'a.score', 'percentage' => 'a.percentage',
            'student_name' => 'u.name', 'exam_title' => 'exam_title'];
        $sort = Query::choice($query, 'sort', array_keys($columns)) ?? 'submitted_at';
        $direction = strtoupper(Query::choice($query, 'direction', ['asc', 'desc']) ?? 'desc');
        return $columns[$sort] . ' ' . $direction . ',a.id ' . $direction;
    }
}
