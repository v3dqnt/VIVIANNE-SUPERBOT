# src/logic/documents

What is inside a file, read on the phone itself: no file is sent anywhere to be shown.

- `open.ts`: picks the reader by what a file is, and gives its content as text for a model.
- `word.ts` (docx), `sheets.ts` (xlsx, csv), `slides.ts` (pptx, with the numbers of its charts), `page.ts` (HTML, chapters of a book).
  LibreOffice's files, epub, RTF, notebooks and archives are in `open.ts`.
- `drawing.ts`: whether an SVG keeps to itself. One that reaches for something outside is not drawn.
- `archive.ts`: unpacks, with a limit, and finds the pictures inside. `xml.ts`: a small reader of XML and HTML.

Old Office files (`.doc`, `.xls`, `.ppt`) and files with a password are not read. They open in another app.
