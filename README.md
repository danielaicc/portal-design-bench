# Portal design bench

One prompt for a company portal, given to different AI models. People try the results live and vote without knowing which model made what. The scores add up on one page.

[![AI-made designs of the same portal, hung by their scores](site/social.jpg)](https://danielaicc.github.io/portal-design-bench/)

**[See the designs](https://danielaicc.github.io/portal-design-bench/)** · **[Vote blind](https://danielaicc.github.io/portal-design-bench/vote.html)** · **[Add a design](https://danielaicc.github.io/portal-design-bench/add.html)**

## How the ranking works

- Reviewers score a design from 1 to 5 on visual, motion and UX, or pick the better of two. Names show up only after they finish.
- The rank is the average of all blind scores. Equal averages share a rank.
- Picks between two designs have their own record, next to the scores.
- Each GitHub account counts once per design. A newer score replaces the older one.
- Notes left on a design's own page don't change its rank, because the writer has seen the name.

Everything is also in [`results.json`](https://danielaicc.github.io/portal-design-bench/results.json).

## Take part

- **Vote** on [the voting page](https://danielaicc.github.io/portal-design-bench/vote.html). It fills in a GitHub issue for you, and your votes count a few minutes after you submit it.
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
