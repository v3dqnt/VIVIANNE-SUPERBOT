# src/ui/viewer

Files shown inside the app (`src/app/file.tsx` picks one of these by what the file is).

- `Slides.tsx`: slides as they are laid out, with their notes; `Chart.tsx` draws the charts in them. `Sheets.tsx`: a table of cells, a tab for each sheet.
- `Pdf.tsx`: pages, drawn by `modules/pdf-pages` as they come into view.
- `Media.tsx`: sound and video. `Picture.tsx`: a picture that is on this phone.
- `Zoom.tsx`: two fingers or two taps bring something closer; `Closer` shows one page over everything else.

Words (documents, books, code) are drawn by `ui/Markdown.tsx`, like a reply.
