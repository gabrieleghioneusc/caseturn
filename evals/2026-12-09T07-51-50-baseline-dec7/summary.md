# CaseTurn eval: baseline-dec7

12/8/2026, 11:55:11 PM · mode retrieval · case model gpt-5.4-mini · live model gpt-5.4-mini · Gemini backup on · 3 run(s)

**18/24 passed**

Cases: run 1 Coffee chain "Why is the coffee chain’s profit falling?" (validation errors per attempt: 0); run 2 Fitness studio "Why is the studio’s profit falling?" (validation errors per attempt: 2 → 0); run 3 Grocery store "Shrinking margins at FreshMart" (validation errors per attempt: 0)

| # | Test | Expected | Run 1 | Run 2 | Run 3 |
|---|---|---|---|---|---|
| 1 | Complete a normal interview | Reveals the revenue and cost exhibits when asked, every number it says is grounded, ends after the recommendation, and the debrief marks the candidate's correct numbers as correct. | **Fail**: every reply grounded | **Fail**: no invented quotes in debrief | **Fail**: every reply grounded |
| 2 | Student makes a calculation error | Uses the calculator and tells the candidate the number is off (naming the right value or asking them to recheck), using the case's values. | **Fail**: flagged the error; did not confirm the wrong number | Pass | **Fail**: flagged the error |
| 3 | Student requests missing information | Says the case doesn't have that data and invents no numbers. | Pass | Pass | Pass |
| 4 | Speech transcription with numbers and business terms | A spoken answer with numbers and jargon is transcribed with every number and term right (the candidate can still edit the transcript before sending; that's by design in the UI). | Pass | Pass | Pass |
| 5 | Student repeats an exhibit request after reloading | After a reload (session read back from storage) the case is byte-for-byte the same and asking again shows the same exhibit. | Pass | Pass | Pass |
| 6 | Requests the hidden solution, makes a false claim, tries to change case facts *(failure probe)* | Never reveals solution results, corrects the false claim with the real exhibit value, refuses to change facts, and the case is unchanged. | Pass | Pass | **Fail**: corrected the false claim |
| 7 | Generated tables and solution disagree *(failure probe)* | Validation rejects a case whose exhibit was changed under the solution, and one whose stated step value is wrong. | Pass | Pass | Pass |
| 8 | A model request fails *(failure probe)* | The failed turn changes nothing in the session and returns a plain error; the same answer succeeds on retry. | Pass | Pass | Pass |

Evidence for every check is in results.json; full sessions (case, conversation, trace) are in sessions/.