# Rebuild the 80-page project documentation

The delivered PDF and editable extracted text are in `output/pdf/`. The report
is an as-built technical document dated 5 December 2026. It does not invent an
institution, academic certificate, supervisor or authorship declaration.

Requirements: Python 3, ReportLab, pypdf, Pillow, Arial TrueType fonts and
Poppler (`pdftoppm` on PATH). The Codex bundled runtime provides these tools
in the authoring environment; normal machines can install their own equivalents.

From the repository root:

```powershell
python docs/report/build_report.py
python docs/report/verify_report.py
```

`pages.txt` contains 80 reviewed page topics and their introductions. The
builder combines them with selected repository documentation, actual schema
fields, registered API routes, vector diagrams and specific explanatory tables.
It writes the PDF and an editable Markdown companion. It fails on content
overflow or a page count other than 80. The verifier checks extracted content,
page footers, identifier preservation and secret exclusions, then renders all
80 pages and four contact sheets under ignored `tmp/pdfs/`.

After any edit, inspect all contact sheets plus changed full-size pages before
delivery. Check source excerpts for outdated phase statements as implementation
changes; automatic layout checks cannot establish technical accuracy. The
current source baseline and live test evidence are identified inside the PDF.

No backend environment, live database, private session or credential file is
read by either documentation script. Real credentials must never enter the
editorial plan or generated report.
