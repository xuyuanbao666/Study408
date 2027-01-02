<h1 align="center">Study408</h1>

<p align="center">A Chinese postgraduate exam study room with interactive labs, practice questions and offline review.</p>

<p align="center">
  <a href="https://xuyuanbao666.github.io/Study408/">Study online</a> &nbsp;·&nbsp; <a href="https://xuyuanbao666.github.io/Study408/#/labs">60 labs</a> &nbsp;·&nbsp; <a href="https://xuyuanbao666.github.io/Study408/Study408.html">Offline HTML</a> &nbsp;·&nbsp; <a href="https://github.com/xuyuanbao666/Study408/actions/workflows/pages.yml">Builds</a> &nbsp;·&nbsp; <a href="README.md">简体中文</a>
</p>

<p align="center">
  <a href="https://xuyuanbao666.github.io/Study408/#/courses"><img src="docs/readme/course-map.svg" width="100%" alt="The collection has 808 mathematics, 606 English, 510 politics and 827 computer science questions. Lab quizzes are separate."></a>
</p>

## Try a short session

The site and its exercises are in Chinese. It covers the CS 408 exam, mathematics, English and politics. No account is required.

1. Pick an exam track in preferences, then open the [course list](https://xuyuanbao666.github.io/Study408/#/courses).
2. Try [binary tree traversal](https://xuyuanbao666.github.io/Study408/#/lab/l03), [page replacement](https://xuyuanbao666.github.io/Study408/#/lab/l12) or [sliding windows](https://xuyuanbao666.github.io/Study408/#/lab/l16). Compare two sets of parameters before taking the short quiz.
3. Practice in the [question center](https://xuyuanbao666.github.io/Study408/#/quiz) and return to the [review book](https://xuyuanbao666.github.io/Study408/#/review) for mistakes and uncertain answers.

| Subject | Units | Exercises | Review cards |
| --- | ---: | ---: | ---: |
| Mathematics | 72 | 808 | 420 |
| English | 56 | 606 | 314 |
| Politics | 48 | 510 | 283 |
| Computer science | 72 | 827 | 423 |
| **Total** | **248** | **2,751** | **1,440** |

There are 3,000 vocabulary cards and another 180 quiz items across 60 interactive labs. Counts cover the whole collection. The selected track filters what you see. Questions are original study material and may contain errors. Some content was drafted or reviewed with generative tools. Check the official syllabus for your exam year.

## Offline study and backups

The [video room](https://xuyuanbao666.github.io/Study408/#/videos) reads local media and subtitles. Save timestamped notes, set an A–B loop or use the [focus timer](https://xuyuanbao666.github.io/Study408/#/focus). You will need to select the original files again after a reload.

Export a JSON backup before changing devices or clearing browser data. Import replaces the destination records. The hosted site and the [single-file edition](https://xuyuanbao666.github.io/Study408/Study408.html) store separate progress. Backups do not include the original media files.

## Local development

Use Node.js 24 and npm. Run `npm ci` and `npm run dev` to work locally. To build and check the output, use the following commands after installing dependencies.

```sh
npm run check
npm run build
npm test
npm run test:portable
```

The browser tests require Playwright and a supported browser. Use `BROWSER_PATH` to point to Chrome or Edge when needed. The build produces `dist/` and `dist/Study408.html`.

[Course material](content/) · [Lab source](src/labs/) · [Checks](scripts/) · [Third-party notices](public/notices.txt)

## License

Study408’s original application source, interactive lab implementations and build scripts are licensed under the [MIT License](LICENSE).

Lesson content, question banks, explanations, vocabulary lists and teaching materials are outside this software grant. See the [third-party notices](public/notices.txt). Users retain their rights in imported materials and study records.

KaTeX font files have their own [copyright, reserved names and SIL OFL 1.1 terms](scripts/katex-font-notices.txt). The build includes them in the [hosted notices](https://xuyuanbao666.github.io/Study408/notices.txt) and in the offline HTML. Check the embedded font records again when updating KaTeX.
