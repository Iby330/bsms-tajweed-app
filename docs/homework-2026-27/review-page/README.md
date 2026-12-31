# Homework review page
Builds one HTML file: the app's own homework form and stylesheet, with the mark scheme under each question. Publish it as an artifact for teachers.
1. Get the rows: add `--rows /tmp/rows.json` to the `execution/homework_sql.ts` command that makes the migration.
2. Edit `paper.json`: number, titles, banner, and `notes` (question position to a line for teachers). `backdrop_class` is the class photo, or null.
3. `node docs/homework-2026-27/review-page/build.mjs --rows /tmp/rows.json --out /tmp/review/index.html`
Needs `web/node_modules` and a production build in `web/.next`: styles and fonts come from it, so rebuild after a style change.
`stubs/` replaces the server actions, storage and Next.js links; `entry.tsx` repeats the student page's header, so keep the two in step.
The build stops if `homework-form.tsx` changes where the mark scheme is inserted: fix the anchors in `build.mjs`.
Only `rubric` mark schemes are shown; keys for multiple choice or tap questions are not. Clips and images in `media` are not embedded.
