# CaseTurn

Spoken practice for consulting case interviews. It generates a beginner profitability case, checks the numbers in code, runs the interview out loud grounded in that fixed case, then debriefs against the hidden solution.

## Run it

```bash
npm install
cp .env.example .env.local   # add a free Gemini key from https://aistudio.google.com/apikey
npm run dev                  # http://localhost:4330
```

Every model call and check in a session is listed at `/s/<id>/trace`. Add `?mode=full` to the home page URL to give the interviewer all exhibits up front instead of retrieval.
