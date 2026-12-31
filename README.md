# RestoreProof

![Engine](https://img.shields.io/badge/JavaScript-Browser-126459) · [Run from a terminal](#run-from-a-terminal) · [Animated walkthrough](#local-walkthrough)

Check a restored folder before returning it to service. Compare files against a trusted baseline, investigate differences and measure progress on the next scan.

![Restore inspection showing four of seven exact matches and separate missing, changed, moved and extra findings](./preview.png)

**Run locally** in a current Chromium browser. From the extracted project folder, use Python 3.10+ to serve the application.

```sh
python -m http.server 8062 --bind 127.0.0.1
```

Open [the inspection desk](http://127.0.0.1:8062/). Stop the server with Ctrl+C. No Node installation is needed for the app.

## Run a synthetic drill

- The example generates two sets of files in memory. Four of seven expected files match. The restored ledger has changed by one character without changing its length.
- Filter to Needs action. Expand the ledger to compare sizes and digests. The checklist also identifies a missing note, a moved terms file and an extra draft.
- Select **Run corrected drill**. A second synthetic scan reaches seven matches and clears all four findings. No originals are modified. Compare empty simulates complete loss.
- For an authorized trial, choose a trusted folder and save its manifest away from the backup. Open that manifest later and choose a recovered folder. Scan another copy without changing the baseline to see new, remaining and cleared issues. Export the JSON report for review.

## Design

The static page reads selected files through browser APIs. Web Crypto computes SHA-256 one file at a time. The app drops the selected top-level directory so two different restore roots can be compared. Selecting individual files gives flat names only. Keep the same selection mode for nested data.

The engine matches exact relative paths first. An absent path becomes a possible move only when a single unmatched restored file has the same size and digest and only one missing file needs that content. Ambiguous duplicates remain separate. Verified bytes count exact matches. Differences between scans are keyed by logical path. A removed extra clears a finding without increasing the verified file count. Changing the baseline clears comparison history.

## Tests and limits

Use Node 20+ and run `node --test test.cjs`. Tests exercise duplicate content, same-size edits, path validation, file limits, a full manifest comparison and rescan changes.

Use synthetic or authorized data only. The app reads up to 500 files, 16 MiB each and 128 MiB total per selection. The page has no upload endpoint and its connection policy blocks network requests from scripts. Saved manifests and reports contain paths and digests, which may be sensitive. Store them privately. The baseline must already be trustworthy. The tool cannot authenticate an altered manifest or assess malware, permissions, empty directories, database consistency or application readiness. It never writes to the selected folders.

## Local walkthrough

![Animated walkthrough of RestoreProof showing rescan results with synthetic data](./tour.gif)

[Open the second screenshot](./example.png)

### Run from a terminal

Use Git and Python 3.10 or newer. Python serves the static files on your computer. The calculations run in your browser. On Windows you can replace `python` with `py`.

```sh
git clone https://github.com/bini804/RestoreProof.git
cd RestoreProof
python -m http.server 8180 --bind 127.0.0.1
```

Visit [localhost on port 8180](http://127.0.0.1:8180/). Stop the server with Ctrl+C. With Node.js 20 or newer, run the tests from the same folder.

```sh
node --test test.cjs
```

### Architecture

```mermaid
flowchart LR
    A["Trusted manifest"] --> B["Local file comparison"]
    B --> C["Rescan results"]
```

