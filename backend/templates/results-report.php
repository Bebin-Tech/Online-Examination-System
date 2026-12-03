<?php

declare(strict_types=1);

$escape = static fn (mixed $value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Examination results</title>
<style>
@page { margin: 30px 38px 45px; }
body { font-family: "DejaVu Sans", sans-serif; font-size: 9px; color: #213247; }
.brand { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #137b76; }
h1 { font-size: 25px; margin: 5px 0 8px; color: #132d48; }
.meta { color: #506477; margin-bottom: 8px; }
.filters { background: #eef5f7; padding: 9px 12px; margin: 12px 0 18px; word-wrap: break-word; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
thead { display: table-header-group; }
th { background: #17334e; color: #fff; padding: 9px 6px; text-align: left; font-size: 8px; }
td { border-bottom: 1px solid #dce5ed; padding: 9px 6px; vertical-align: top; word-wrap: break-word; }
tr { page-break-inside: avoid; }
tr:nth-child(even) td { background: #f5f8fa; }
.muted { font-size: 7px; color: #53687c; }
.pass { color: #087563; font-weight: bold; }
.fail { color: #ae3d39; font-weight: bold; }
.empty { padding: 24px; text-align: center; color: #53687c; }
</style>
</head>
<body>
<div class="brand">Commerce Examinations / Administration</div>
<h1>Results report</h1>
<div class="meta">Generated <?= $escape($generatedAt) ?> &nbsp; | &nbsp; <?= count($items) ?> completed attempts</div>
<div class="filters"><strong>Filters:</strong>
<?= $escape($filterText === [] ? 'All completed attempts' : implode(' | ', $filterText)) ?>
</div>
<table>
<thead><tr>
<th style="width:5%">ID</th><th style="width:24%">Student</th><th style="width:27%">Exam</th>
<th style="width:10%">Score</th><th style="width:8%">Percent</th><th style="width:8%">Outcome</th>
<th style="width:18%">Finalized (UTC)</th>
</tr></thead>
<tbody>
<?php foreach ($items as $item) : ?>
<tr>
<td><?= $escape($item['id']) ?></td>
<td><?= $escape($item['student_name']) ?><br><span class="muted"><?= $escape($item['student_email']) ?></span></td>
<td><?= $escape($item['exam_title']) ?><br>
<span class="muted">Attempt <?= $escape($item['attempt_number']) ?></span></td>
<td><?= $escape($item['score']) ?> / <?= $escape($item['max_score']) ?></td>
<td><?= $escape($item['percentage']) ?>%</td>
<td class="<?= $item['passed'] ? 'pass' : 'fail' ?>"><?= $item['passed'] ? 'PASS' : 'FAIL' ?></td>
<td><?= $escape(str_replace(['T', 'Z'], [' ', ''], substr($item['submitted_at'], 0, 19))) ?><br>
<span class="muted"><?= $escape($item['status']) ?></span></td>
</tr>
<?php endforeach; ?>
<?php if ($items === []) : ?>
<tr><td colspan="7" class="empty">No completed attempts match these filters.</td></tr>
<?php endif; ?>
</tbody>
</table>
</body>
</html>
