export const csvColumns = [
  'subject',
  'difficulty',
  'question',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'correct_option',
  'explanation',
  'marks',
  'negative_marks',
];
export function parseCsv(text) {
  const records = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  text = text.replace(/^\uFEFF/, '');
  function endCell() {
    row.push(cell);
    cell = '';
    closed = false;
  }
  function endRow() {
    endCell();
    records.push(row);
    row = [];
    if (records.length > 501) throw new Error('Use at most 500 question rows.');
  }
  for (let index = 0; index < text.length; index++) {
    const ch = text[index];
    if (quoted) {
      if (ch === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += ch;
      continue;
    }
    if (ch === '"') {
      if (cell || closed) throw new Error('A quote must begin an empty CSV cell.');
      quoted = true;
    } else if (ch === ',') endCell();
    else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[index + 1] === '\n') index++;
      endRow();
    } else {
      if (closed) throw new Error('Unexpected text after a closing quote.');
      cell += ch;
    }
  }
  if (quoted) throw new Error('A quoted CSV cell is not closed.');
  if (cell || row.length || closed) endRow();
  if (records.length < 2) throw new Error('Include a header and at least one question row.');
  const [headers, ...rows] = records;
  if (rows.some((value) => value.length !== headers.length))
    throw new Error('Every CSV row must have the same number of cells as the header.');
  return { headers, rows };
}
export function readFileText(file) {
  return typeof file.text === 'function'
    ? file.text()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('This file could not be read.'));
        reader.readAsText(file, 'UTF-8');
      });
}
export function canonicalCsv(parsed, mapping) {
  const required = csvColumns.slice(0, 8);
  if (required.some((key) => mapping[key] === '' || mapping[key] == null))
    throw new Error('Map every required column before previewing.');
  const selected = Object.values(mapping).filter((value) => value !== '');
  if (
    selected.some(
      (value) =>
        !Number.isInteger(Number(value)) ||
        Number(value) < 0 ||
        Number(value) >= parsed.headers.length,
    )
  )
    throw new Error('Choose a valid source column.');
  if (new Set(selected).size !== selected.length)
    throw new Error('Map each source column at most once.');
  const quote = (value) => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return (
    [
      csvColumns,
      ...parsed.rows.map((row) =>
        csvColumns.map((key) => (mapping[key] === '' ? '' : row[Number(mapping[key])])),
      ),
    ]
      .map((row) => row.map(quote).join(','))
      .join('\r\n') + '\r\n'
  );
}
