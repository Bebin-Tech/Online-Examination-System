<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use App\Utils\DownloadResponse;
use Dompdf\Dompdf;
use Dompdf\Options;
use App\Utils\PrivateStorage;

final class ResultsExportService
{
    public function __construct(private readonly Config $config)
    {
    }

    public function render(array $items, string $format, array $filters): DownloadResponse
    {
        $filename = 'exam-results-' . gmdate('Ymd-His');
        if ($format === 'csv') {
            $stream = fopen('php://temp', 'w+');
            fwrite($stream, "\xEF\xBB\xBF");
            fputcsv($stream, ['Attempt ID', 'Student', 'Email', 'Exam', 'Attempt number', 'Status',
                'Score', 'Maximum marks', 'Percentage', 'Passed', 'Submitted at (UTC)'], ',', '"', '', "\r\n");
            foreach ($items as $item) {
                $cells = [$item['id'], $item['student_name'], $item['student_email'], $item['exam_title'],
                    $item['attempt_number'], $item['status'], $item['score'], $item['max_score'],
                    $item['percentage'], $item['passed'] ? 'Yes' : 'No', $item['submitted_at']];
                fputcsv($stream, array_map([self::class, 'csvCell'], $cells), ',', '"', '', "\r\n");
            }
            rewind($stream);
            $content = stream_get_contents($stream);
            fclose($stream);
            return new DownloadResponse($content, 'text/csv; charset=utf-8', $filename . '.csv');
        }
        $directory = PrivateStorage::directory($this->config, 'pdf');
        PrivateStorage::directory($this->config, 'pdf/cache');
        PrivateStorage::directory($this->config, 'pdf/tmp');
        $options = new Options();
        $options->set('isRemoteEnabled', false);
        $options->set('isPhpEnabled', false);
        $options->set('isJavascriptEnabled', false);
        $options->set('chroot', $this->config->root . '/vendor/dompdf/dompdf');
        $options->set('fontCache', $directory . '/cache');
        $options->set('tempDir', $directory . '/tmp');
        $options->set('defaultFont', 'DejaVu Sans');
        $pdf = new Dompdf($options);
        $pdf->setPaper('A4', 'landscape');
        $generatedAt = gmdate('Y-m-d H:i:s') . ' UTC';
        $labels = ['exam_id' => 'Exam', 'student_id' => 'Student', 'subject' => 'Subject',
            'passed' => 'Outcome', 'date_from' => 'From (UTC)', 'date_to' => 'Through (UTC)', 'search' => 'Search'];
        $filterText = [];
        foreach ($filters as $key => $value) {
            if ($key === 'passed') {
                $value = in_array($value, ['true', '1'], true) ? 'Pass' : 'Fail';
            }
            $filterText[] = ($labels[$key] ?? $key) . ': ' . $value;
        }
        ob_start();
        try {
            require $this->config->root . '/templates/results-report.php';
            $html = ob_get_contents();
        } finally {
            ob_end_clean();
        }
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->render();
        $pdf->getCanvas()->page_text(
            36,
            567,
            'Commerce Examinations  |  Page {PAGE_NUM} of {PAGE_COUNT}',
            $pdf->getFontMetrics()->getFont('DejaVu Sans'),
            8,
            [0.35, 0.4, 0.45]
        );
        return new DownloadResponse($pdf->output(), 'application/pdf', $filename . '.pdf');
    }

    public static function csvCell(mixed $value): string
    {
        $value = (string) $value;
        // Defuse formulas even when prefixed by spaces, tabs, CR, or other ASCII controls.
        return preg_match('/^[\x00-\x20]*[=+@-]/u', $value) ? "'" . $value : $value;
    }
}
