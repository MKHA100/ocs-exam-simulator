---
name: ocs-exam-simulator
description: Set up and run a practice CIMA Operational Case Study (OCS) exam on the student's own computer. Use when a student asks to load a paper or variant (for example "load May 2026 variant 3"), start or open the exam simulator, mark an attempt, or add a new post-exam pack or their own mock paper.
---

# OCS exam simulator: instructions for the agent

You set this up for the student. They should only need to tell you which paper they want. Run all commands from the folder that contains this file.

## Rules

- **Do not spoil the paper.** Never tell the student what is in a paper they have not sat: no topics, exhibits or answers.
- **Do not publish CIMA's material.** The papers are CIMA's copyright and say "No reproduction without prior consent". The loader downloads a pack from CIMA to the student's computer for their own study. Keep `papers/`, `downloads/` and `attempts/` out of git; `.gitignore` already does this. Never commit, upload or share them, including in a fork.
- **Ask before you install software.** The loader needs Python 3.9 or newer and one package, `pymupdf` (about 70 MB installed), which goes in this folder's `.venv`. If Python itself is missing, ask the student before you install it.

## Load a paper and start the exam

1. Once per computer:
   ```
   python3 -m venv .venv
   .venv/bin/python -m pip install -r requirements.txt
   ```
   On Windows use `py -m venv .venv` and `.venv\Scripts\python`.

2. Match the student's words to a pack:

   | Pack id | Exam sittings | Variants |
   |---|---|---|
   | `pilot` | 2026 pilot papers | 1 to 2 |
   | `2026b` | May and August 2026 | 1 to 6 |
   | `2026a` | November 2025 and February 2026 | 1 to 6 |
   | `2025b` | May and August 2025 | 1 to 6 |
   | `2025a` | November 2024 and February 2025 | 1 to 6 |
   | `2024b` | May and August 2024 | 1 to 6 |
   | `2024a` | November 2023 and February 2024 | 1 to 6 |
   | `2023b` | May and August 2023 | 1 to 6 |
   | `2023a` | November 2022 and February 2023 | 1 to 6 |
   | `2022b` | May and August 2022 | 1 to 6 |

   A pack covers two sittings and CIMA does not say which variant was used in which month. If the student gives no variant, run `list`, choose one that is not loaded yet, and say which you chose. Packs before `2026b` were written for the older syllabus. The format is the same, but some topics have changed.

3. Load it. If the student names a paper, load that one first so they can start. If they want every paper, or name none, load them all: 56 variants, about 220 MB to download and 450 MB on disk. Tell them the size before you start. It takes a few minutes, and you can run it again if the connection drops.
   ```
   .venv/bin/python scripts/load_paper.py install all
   ```
   For one paper:
   ```
   .venv/bin/python scripts/load_paper.py list
   .venv/bin/python scripts/load_paper.py install 2026b 3
   ```
   Leave out the number for every variant in that pack. If the student already has the PDF, add `--pdf FILE`. If the download fails, give the student the page address the script prints. They download the PDF and you use `--pdf`.

   For a ten-minute trial of the screens, run `scripts/load_paper.py demo`.

4. Start the server in the background and leave it running for the whole exam:
   ```
   python3 server.py --open 2026b-v3
   ```
   The id is `<pack>-v<variant>`. If the port is busy, the simulator is probably already running: open `http://localhost:8765/?paper=2026b-v3`.

5. Tell the student: enter a name, choose the full exam or some of its tasks, and click Begin. Each task has its own 45 minutes, moves on when time ends, and cannot be reopened. If the browser closes, "Resume" continues with the time that was left.

## Mark an attempt

Do this only for a finished attempt, or when the student asks you to mark an unfinished one.

1. Open the newest folder in `attempts/`. `answers.md` has the answers, the time used and the word counts. `attempt.json` gives the paper id and which tasks were sat.
2. Open `papers/<paper id>/paper.json`. `tasks` holds the question and exhibit images; read them. `review` gives page ranges in the pack PDF: `answers` (suggested answers), `marking` (marking guidance with levels) and `examiner` (report on the whole sitting). Read those pages. If they are scans with no text, render them to images. A hand-made paper has `review.html` instead.
3. Mark each sub-task against the level descriptions in the marking guidance. Give credit for valid points that are not in the suggested answer, as the guidance says. Quote the student's own words for each point you credit or criticise. Do not credit something they only implied.
4. Write `attempts/<attempt id>/feedback.md` in plain text (the app shows it as written). For each sub-task give: level and mark, what earned it, the one change that would earn the most extra marks, and a rewritten sentence or short paragraph that shows the change. Then compare time used with the suggested minutes per sub-task.
5. Say that the marks are your estimate. CIMA converts raw marks to a scaled score out of 150, with 80 to pass, and does not publish the conversion, so never state a scaled score.

## Add a paper that is not in the list

**A student's own mock, or a tutor's.** Create `papers/<id>/paper.json`, with the folder name equal to `id`. Copy the structure of `examples/demo/paper.json`. Every `question`, `prompt`, exhibit and pre-seen page is either `{"html": "..."}` or `{"image": "file.png", "width": 990}` (a file in the same folder and its width in CSS pixels). In HTML you can use `<div class="email">` for the boxed message and `<p class="weight">` for the sub-task percentage. `weights` must add up to 100 for each task. Check it:
```
.venv/bin/python scripts/load_paper.py check papers/<id>
```

**A new official pack from CIMA.** Add an entry to `catalog/packs.json`:

1. Find the pack on CIMA's hub (`https://hub.cimaglobal.com/resources/`) and download the PDF into `downloads/`.
2. Find the page ranges: pre-seen, suggested answers and marking guidance for each variant, examiner's report. Record the PDF's `sha256`, size in bytes and page count.
3. For each task find the question screen, the exhibit screens and the answer screen. If a question appears twice, as a normal and a tall screenshot, use the tall one, which shows all of it. Export each screen with `load_paper.py page FILE.pdf PAGE out.png`.
4. Measure `box` as `[left, top, right, bottom]` in pixels of that exported image. Include the question text or exhibit only, not the blue bars, buttons or scroll bar.
5. Install the variant, look at every cropped image, and check that each table or schedule a question names is among its exhibits. The catalog holds only numbers and tab names. Do not add question text to it.

## If something is wrong

- "This PDF is not the edition the page map was made for": CIMA replaced the file. Use `--force`, then check every crop by eye, and correct the catalog if pages have moved.
- "The local server is not running": start `server.py` again and reload the page. Answers are also kept in the browser until the attempt is finished.
- To use a different port, add `--port 8790`. The browser keeps an unfinished attempt per port, so resume on the same one.
