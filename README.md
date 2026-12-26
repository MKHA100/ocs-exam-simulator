# OCS exam simulator

Practise the CIMA Operational Case Study exam on screens laid out like the real one, with a separate 45-minute clock for each task.

You tell an AI agent (Claude Code, Codex, Cursor or similar) which paper you want. It downloads that paper from CIMA and opens the exam in your browser.

## Start

1. Clone or download this repository and open the folder in your AI agent.
2. Say, for example:

   > Read SKILL.md and load the May 2026 variant 3 paper.

3. When you have finished, say:

   > Read SKILL.md and mark my latest attempt.

There are 56 official variants to choose from: 2 pilot papers for the 2026 syllabus and 54 papers from May 2022 to August 2026.

<details>
<summary>Without an agent</summary>

You need Python 3.9 or newer.

```
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python scripts/load_paper.py install 2026b 3
python3 server.py --open 2026b-v3
```

`scripts/load_paper.py list` shows every pack. `scripts/load_paper.py demo` loads a ten-minute demo.
</details>

## What it copies from the exam

- The welcome, structure, question, answer and end screens.
- Reference material in a movable window with tabs, and the pre-seen on screen.
- 45 minutes for each task. You can leave a task early, but you cannot go back, and the exam moves on when time ends.
- The answer editor with its two-row toolbar and no spell check.
- Scratch pad, calculator, and present value, cumulative present value and normal distribution tables.

It also has some things the real exam does not: you can sit only some of the tasks, and resume after a closed browser. Your answers are saved in `attempts/` on your computer.

## What may differ

The layout comes from the screenshots in CIMA's own post-exam packs. These details could not be checked against the real software:

- the calculator's exact buttons
- the full contents of "Tables and Formulae"
- whether the scratch pad is cleared between tasks
- the wording of confirmation messages, and any low-time warning

Use CIMA's and Pearson VUE's own tutorials as well before exam day.

## Copyright

This is an unofficial study tool. It is not affiliated with or endorsed by CIMA, AICPA or Pearson VUE.

The repository contains no exam papers. It has a list of page numbers and crop positions, and the loader downloads the pack from CIMA to your own computer. The papers remain CIMA's copyright, so keep them for your own study and do not share or commit them.

The code is under the [MIT licence](LICENSE).
