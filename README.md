# CaseTurn

Spoken practice for consulting case interviews. It researches recent news, writes a beginner profitability case, checks the numbers in code, runs the interview out loud grounded in that fixed case, then debriefs against the hidden solution.

## Run it

You need Node.js 20.9 or newer and an OpenAI API key.

```bash
git clone https://github.com/gabrieleghioneusc/caseturn.git
cd caseturn
npm install
cp .env.example .env.local   # then add your OPENAI_API_KEY
npm run dev                  # http://localhost:4330
```

Only `OPENAI_API_KEY` is required. The other keys in `.env.example` are optional:

- `GOOGLE_GENERATIVE_AI_API_KEY`: Gemini as a backup model if an OpenAI call fails.
- `ELEVENLABS_API_KEY`: the ElevenLabs voice. Without it the interviewer speaks with OpenAI's voice.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: store sessions in Supabase (run `supabase/schema.sql` once). Without them, sessions are saved as files in `.data/`.
- `CASETURN_PASSCODE`: a shared passcode in front of the app, used on the deployed version. Leave it empty locally.

## Tests

```bash
npm run eval -- --runs 3
```

This runs the eight tests (normal interview, calculation error, missing information, speech, reload, and the failure probes) with a scripted student against the real models, and writes the results to `evals/`. Use `--only 1,2` to run specific tests, and `--only 9,10` for the two extra tests (leaking between cases, and a debrief after a barely started interview).

## Inspect a session

Every model call, tool call and check in a session is listed at `/s/<id>/trace`.
