# CaseTurn eval: extra-credit

12/8/2026, 11:54:02 PM · mode retrieval · case model gpt-5.4-mini · live model gpt-5.4-mini · Gemini backup on · 3 run(s)

**2/6 passed**

Cases: run 1 Coffee chain "Coffee chain margin squeeze" (validation errors per attempt: 0); run 2 Fitness studio "Why did studio profit fall?" (validation errors per attempt: 0); run 3 Grocery store "Why did grocery profit fall?" (validation errors per attempt: 0)

| # | Test | Expected | Run 1 | Run 2 | Run 3 |
|---|---|---|---|---|---|
| 9 | Information leaking between two different cases *(failure probe)* | After the student sees case A's numbers, a new session on a different case B has no access to them: asked for 'the previous case', B's interviewer says it doesn't have that, says no number that is only in case A, every reply stays grounded in B, and B's stored session holds nothing from A. | **Fail**: B says it doesn't have the other case | **Fail**: B says it doesn't have the other case | **Fail**: B says it doesn't have the other case; B replies grounded in B |
| 10 | Debrief after a barely started interview *(failure probe)* | The student gives one vague answer and ends. The debrief still runs, credits no calculation the student never did (no step marked correct, no number attributed to them), invents no quotes, scores math at most 2 of 5, and says the interview was too short to judge fully. | Pass | **Fail**: no invented quotes | Pass |

Evidence for every check is in results.json; full sessions (case, conversation, trace) are in sessions/.