<?php

declare(strict_types=1);

namespace Tests\Fixtures;

final class CommerceSnapshot
{
    public static function create(): array
    {
        return ['version' => 1,
            'exam' => ['id' => 1, 'title' => 'Commerce fixture', 'pass_percentage' => '40.00'],
            'questions' => [
                ['id' => 1, 'subject' => 'Accountancy', 'marks' => '2.00', 'negative_marks' => '0.50',
                    'correct_option_id' => 12, 'prompt' => 'Which is an asset?', 'difficulty' => 'easy',
                    'explanation' => 'Cash is an asset.', 'options' => [
                        ['id' => 11, 'text' => 'Capital', 'is_correct' => false],
                        ['id' => 12, 'text' => 'Cash', 'is_correct' => true],
                        ['id' => 13, 'text' => 'Sales', 'is_correct' => false],
                        ['id' => 14, 'text' => 'Loan payable', 'is_correct' => false],
                    ]],
                ['id' => 2, 'subject' => 'Banking', 'marks' => '3.00', 'negative_marks' => '0.75',
                    'correct_option_id' => 21, 'prompt' => 'Which is a deposit account?', 'difficulty' => 'medium',
                    'explanation' => 'A savings account is a deposit.', 'options' => [
                        ['id' => 21, 'text' => 'Savings account', 'is_correct' => true],
                        ['id' => 22, 'text' => 'Overdraft', 'is_correct' => false],
                        ['id' => 23, 'text' => 'Credit card balance', 'is_correct' => false],
                        ['id' => 24, 'text' => 'Term loan', 'is_correct' => false],
                    ]],
            ]];
    }
}
