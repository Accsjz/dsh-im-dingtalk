---
name: code-review
description: 审查代码变更中的正确性、安全、回归风险与测试缺口，按严重性给出可执行的反馈。
---

# Code review

Use this review procedure when asked to review a change, branch, or pull request.

1. Read the change and the surrounding code it depends on. Check the stated goal before proposing edits.
2. Focus first on correctness, security, data loss, concurrency, and backward compatibility.
3. Look for missing regression tests and for existing tests that should have failed.
4. Report only actionable findings. For each finding give the file and location, the triggering scenario, the impact, and the smallest safe fix.
5. Keep style preferences separate from blocking defects. If nothing significant is found, say so and name any remaining test gaps.
6. Finish with a short merge recommendation: block, fix before merge, or acceptable with follow-ups.
