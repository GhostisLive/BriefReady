# Synthetic scoring example

All five cases, times and difficulties are invented to test the calculator. No one took part. These figures cannot establish usability or time savings.

The [session sheet](pilot.md) defines tasks A and B. Cases below exercise an assisted completion, an incomplete attempt and a task that takes longer in the app.

| ID | Order | Manual seconds | App seconds | Simulated unaided success | Simulated difficulty | What to test in person |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Manual A → App B | 360 | 210 | yes | Hesitation over which output to copy | Can users find Copy everything? |
| P2 | App A → Manual B | 240 | 255 | no | Needed a hint to accept a reply | Is the conflict check clear? |
| P3 | Manual B → App A | 420 | 270 | yes | Rechecked the original quote | Is evidence easy to locate? |
| P4 | App B → Manual A | 300 | | no | Stopped before export | Where does the next action become unclear? |
| P5 | Manual A → App B | 390 | 225 | yes | Paused at the tentative choice | Can users tell which choices enter the brief? |

Run `node tests/e2e/score-pilot.mjs tests/e2e/pilot-synthetic.md`.

The simulated unaided count is 3/5, below the 4/5 target. P4 counts as incomplete and contributes neither time to the paired calculation. The four remaining cases include the assisted completion. Their medians are 375 seconds manually and 240 seconds in the app, a simulated 36% reduction. Only the timing threshold passes in this example.
