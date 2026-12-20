# LogStream

![LogStream running in Brave](preview.png)

## Run locally

From this directory run `python -m http.server 8000 --bind 127.0.0.1` and open [localhost](http://127.0.0.1:8000/). For hosting, publish this directory as a static site over HTTPS. No packages or build step are required.

The included generator.js is a local substitute. The competition starter was unavailable. To integrate it, adapt initialLogs() to return an array of 50,000 records and streamLogs(callback) to return a stop function and emit 25 records per second. Records have id, time, level and message fields. The demo keeps the session's logs in memory.

## How does the 60-row limit hold at different zoom levels?

`render` computes start from scrollTop / 30 with four rows of leading overscan. End cannot exceed start + 60. The viewport is capped at 1440 CSS pixels so 48 visible rows fit with overscan. The spacer reserves the full filtered height. A translated pool receives a new detached fragment through replaceChildren. Only this slice has the log-row class. Text nodes and mark elements display log content safely. `schedule` batches work into animation frames.

## How are scrolling and filtered navigation coordinated?

`goto` records the browser's actual clamped scrollTop as expected. The scroll listener treats deviations as manual movement. An upward wheel event also unpins immediately. Jump to latest restores following. `rebuild` filters first and passes those messages to a search worker. The worker returns positions within the filtered array and highlight ranges. `jumpTo` sets scrollTop to the matched filtered index times 30, subject to bottom clamping. Incoming rows pass through the same level check. Invalid patterns show an error. The sparkline counts incoming ERROR records per second.
