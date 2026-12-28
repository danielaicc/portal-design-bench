# Portal design bench

One prompt for a company portal, given to different AI models. People try the results live and vote without knowing which model made what. The scores add up on one page.

[![AI-made designs of the same portal, hung by their scores](site/social.jpg)](https://danielaicc.github.io/portal-design-bench/)

**[See the designs](https://danielaicc.github.io/portal-design-bench/)** · **[Vote blind](https://danielaicc.github.io/portal-design-bench/vote.html)** · **[Add a design](https://danielaicc.github.io/portal-design-bench/add.html)**

## How the ranking works

- Reviewers compare up to four live designs side by side, review one at a time, or pick the better of two head-to-head, scoring each from 1 to 5 on visual, motion and UX. Names show up only after they reveal.
- The rank is the average of all blind scores. Equal averages share a rank.
- Picks between two designs have their own record, next to the scores.
- Each GitHub account counts once per design. A newer score replaces the older one.
- Notes left on a design's own page don't change its rank, because the writer has seen the name.

Everything is also in [`results.json`](https://danielaicc.github.io/portal-design-bench/results.json).

## Current blind scores (v1)

20 of 31 `v1` designs currently have blind scores from 1 reviewer (`danielaicc`). Equal averages share a rank, matching [`lib/standings.mjs`](lib/standings.mjs). The 11 newly added Gemini designs (`Gemini Neon` low/medium/high/xhigh, `Gemini Helium` low/medium/high/xhigh, and `Gemini Carbon` low/medium/high) are awaiting blind review and are queued first on [the voting page](https://danielaicc.github.io/portal-design-bench/vote.html).

### Model averages

| Model | Scored runs | Visual | Motion | UX | Average | Best run | Avg output tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Opus 5.6 | 5 | 3.40 | 3.60 | 3.80 | 3.60 | 4.00 | 75,585 |
| Astra 6.3 | 5 | 2.80 | 3.40 | 3.20 | 3.13 | 3.67 | 16,420 |
| Fable 5.2 | 5 | 2.60 | 3.00 | 2.80 | 2.80 | 3.00 | 81,014 |
| Sonnet 5.6 | 5 | 2.60 | 2.60 | 3.00 | 2.73 | 3.67 | 62,069 |
| Gemini Neon | 0 of 4 | – | – | – | – | – | 22,171 |
| Gemini Helium | 0 of 4 | – | – | – | – | – | 21,055 |
| Gemini Carbon | 0 of 3 | – | – | – | – | – | 22,038 |

### Ranked designs (20 scored)

| Rank | Model | Effort | Visual | Motion | UX | Average | Output tokens | Blind note |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 (tie) | Opus 5.6 | max | 4 | 4 | 4 | 4.00 | 249,970 | nicer feel, better data viz, text heavy, much more unique, less sloppy |
| 1 (tie) | Opus 5.6 | medium | 4 | 4 | 4 | 4.00 | 24,424 | original look and feel, has actionable items, still has slop elements |
| 3 (tie) | Astra 6.3 | xhigh | 3 | 4 | 4 | 3.67 | 20,945 | preferred candidate; good motion, best mobile layout, still some generic components |
| 3 (tie) | Opus 5.6 | xhigh | 3 | 4 | 4 | 3.67 | 53,133 | more humanistic feel/text, less sloppy than most others |
| 3 (tie) | Sonnet 5.6 | high | 3 | 4 | 4 | 3.67 | 25,024 | good motion feel, still feels sloppy/unoriginal |
| 6 (tie) | Opus 5.6 | high | 3 | 3 | 4 | 3.33 | 32,277 | more unique, some nice extra touches, still has slop |
| 6 (tie) | Sonnet 5.6 | max | 3 | 3 | 4 | 3.33 | 210,095 | nicer feel, better data viz, text heavy, sloppy components |
| 8 (tie) | Astra 6.3 | high | 2 | 4 | 3 | 3.00 | 13,289 | lacked uniqueness; decent mobile presentation |
| 8 (tie) | Astra 6.3 | light | 3 | 3 | 3 | 3.00 | 8,048 | step above mediocre; weak text and generic elements |
| 8 (tie) | Astra 6.3 | max | 3 | 3 | 3 | 3.00 | 30,473 | generic, lacking delight; mobile layout issues |
| 8 (tie) | Astra 6.3 | medium | 3 | 3 | 3 | 3.00 | 9,343 | mediocre, generic components; acceptable mobile layout |
| 8 (tie) | Fable 5.2 | low | 3 | 3 | 3 | 3.00 | 22,679 | sloppy components |
| 8 (tie) | Fable 5.2 | medium | 3 | 3 | 3 | 3.00 | 24,641 | typeset ugly, interesting |
| 8 (tie) | Opus 5.6 | low | 3 | 3 | 3 | 3.00 | 18,122 | better elements than pure slop |
| 15 (tie) | Fable 5.2 | high | 2 | 3 | 3 | 2.67 | 49,422 | bland, sloppy components |
| 15 (tie) | Fable 5.2 | max | 2 | 3 | 3 | 2.67 | 237,086 | sloppy |
| 15 (tie) | Fable 5.2 | xhigh | 3 | 3 | 2 | 2.67 | 71,244 | layout issues resizing |
| 15 (tie) | Sonnet 5.6 | xhigh | 2 | 3 | 3 | 2.67 | 45,987 | decent, but not unique, sloppy components |
| 19 | Sonnet 5.6 | medium | 3 | 2 | 2 | 2.33 | 15,838 | new colors on top of pure slop |
| 20 | Sonnet 5.6 | low | 2 | 1 | 2 | 1.67 | 13,401 | Slop |

## Take part

- **Vote** on [the voting page](https://danielaicc.github.io/portal-design-bench/vote.html). Compare up to four blind designs at once (or review one at a time / head-to-head), reveal the models when done, and send your votes through a pre-filled GitHub issue.
- **Add a design** on [this page](https://danielaicc.github.io/portal-design-bench/add.html). Any model or tool is welcome. A maintainer looks at each one before it goes up.
- **Improve the prompt** by [suggesting a change](https://github.com/danielaicc/portal-design-bench/issues/new?template=prompt.yml).

## Test a change to the prompt

A released prompt never changes, so scores always belong to one exact text. To try something different, start a new version:

```bash
npm run prompt -- new
```

Edit `prompts/v2/prompt.txt`, and list what you changed in `prompts/v2/about.json`. Then lock it:

```bash
npm run prompt -- release v2
```

Run it with the same models and settings as last time, and add what comes back:

```bash
npm run add -- portal.html --model "Opus 5.6" --effort max --tokens 24424
```

For a whole round, put the runs in a file and use `npm run add -- --list runs.json`. It holds a list like `[{ "file": "a.html", "model": "Opus 5.6", "effort": "max" }]`.

The 15 Claude designs came from one Claude Code session, and it can do the next round too. Open this folder there and ask:

> Run prompts/v2/prompt.txt once for each Claude model and effort setting that v1 has, each in its own agent that sees nothing but the prompt. Save every answer unchanged, then add them all with `npm run add -- --list`.

Commit and push, and the site rebuilds itself. Once people have scored both versions, [the prompt page](https://danielaicc.github.io/portal-design-bench/prompt.html) shows how much each model moved.

## What's where

| Folder | What it holds |
| --- | --- |
| `prompts/` | Every version of the prompt, word for word |
| `designs/` | The HTML each model made, its details and pictures |
| `reviews/` | Every score, pick and note, one file per person |
| `case-studies/` | Longer write-ups. The first covers three Claude models at five effort settings |
| `site/`, `lib/`, `scripts/` | The website and the tools. No dependencies, just Node 22 or newer |

To see the site on your own computer, run `npm run build` and open `dist/index.html`.

## For maintainers

| To do this | Do that |
| --- | --- |
| Publish a design someone sent in | Try it through the link in the automatic reply, then add the `accepted` label. After an edit, wait 10 minutes, so nothing can change between your look and the label |
| Save the pictures of those designs | Run `npm run shots` and commit. Until then, every build takes them again |
| Take down a review or a design | Add the `removed` label to its issue |
| Get an answer on an issue that stays open without one | Close it and open it again |
| Post votes for someone without GitHub | Open a review issue with the text they copied. It starts with their name |
| Look at reviews before they count | Set `reviewsNeedApproval` to `true` in `bench.config.json`, then use the `accepted` label |
| Move the project | Change `repo` in `bench.config.json`, and the links in this file and `.github/ISSUE_TEMPLATE` |

Designs are code from strangers. The site never publishes one as a page of its own. It runs them inside a locked frame that can't reach the page around it, save anything or load anything. Browsers have no complete switch for sending data, though, so don't type anything private into a design. The files in `designs/` have no such lock when you open them yourself.

## License

[MIT](LICENSE)
