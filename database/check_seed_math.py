"""Independently recalculate the 16 numerical seed answers using Decimal.

Run: python database/check_seed_math.py
These checks guard educational answer keys, not application grading logic.
"""

import json
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path


def main() -> None:
    exams = json.loads((Path(__file__).resolve().parent / "seeds" / "commerce.json").read_text(encoding="utf-8"))["exams"]
    d = Decimal
    # (exam ID, one-based question position, independent expected calculation,
    #  prefix/suffix in that question's correct answer text)
    cases = [
        (1, 1, d(180000) - d(65000), "INR ", ""),
        (1, 3, (d(120000) - d(20000)) / d(5), "INR ", ""),
        (1, 4, d(210000) - (d(30000) + d(150000) - d(40000)), "INR ", ""),
        (1, 6, (d(240000) - d(60000) - d(20000)) / d(80000), "", ":1"),
        (2, 3, abs(d(-10) / d(5)), "", ""),
        (2, 6, d(550) / (d(110) / d(100)), "INR ", " billion"),
        (2, 9, d(50000) * d("0.06") * d(2), "INR ", ""),
        (2, 11, d(1) / d("0.10"), "", ""),
        (2, 12, d(10000) * d("1.10") ** 2, "INR ", ""),
        (3, 3, d(120000) / (d(100) - d(60)), "", " units"),
        (3, 4, d(300000) - d(180000), "INR ", ""),
        (3, 6, (-d(100000) + d(60000) / d("1.10") + d(60000) / d("1.10") ** 2).quantize(d("1"), rounding=ROUND_HALF_UP), "INR ", ""),
        (3, 9, d(20000) * (d(1) + d("0.18")), "INR ", ""),
        (3, 10, d(9000) - d(5400), "INR ", ""),
        (3, 11, d(800000) - d(150000), "INR ", ""),
        (3, 12, d(300000) * d(0) + d(300000) * d("0.05") + (d(750000) - d(600000)) * d("0.10"), "INR ", ""),
    ]
    for exam_id, position, expected, prefix, suffix in cases:
        question = exams[exam_id - 1]["questions"][position - 1]
        answer = question["options"]["ABCD".index(question["correct_option"])]
        assert answer.startswith(prefix) and answer.endswith(suffix)
        number = answer[len(prefix):len(answer) - len(suffix) if suffix else None].replace(",", "")
        assert d(number) == expected, f"Exam {exam_id} Q{position}: expected {expected}, got {answer}"
        print(f"PASS: Exam {exam_id} Q{position:02d}: {answer}")
    print(f"\n{len(cases)} independently calculated numerical answer keys passed.")


if __name__ == "__main__":
    main()
