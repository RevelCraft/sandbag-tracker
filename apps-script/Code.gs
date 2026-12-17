/**
 * Sandbag Tracker: Google Sheets backup.
 * Paste this whole file into Extensions > Apps Script of your Google Sheet,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * One row per exercise set. Re-sending a workout replaces its rows (matched on Workout ID).
 */
const SHEET_NAME = 'Workouts';
const HEADERS = ['Workout ID', 'Date', 'Phase', 'Session', 'Status', 'Deload', 'Manual', 'Exercise', 'Side', 'Set',
  'Weight (lb)', 'Target', 'Reps', 'Time', 'Overtime', 'Total Workout Length', 'Notes'];
const TEXT_FROM_COL = 12; // Target..Notes stay plain text, so "5:16" is not turned into a clock time

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sh;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Test connection
function doGet() {
  const sh = getSheet_();
  return reply_({ ok: true, sheet: SpreadsheetApp.getActiveSpreadsheet().getName(), rows: Math.max(0, sh.getLastRow() - 1) });
}

// { action: 'upsert', id, rows: [[...], ...] }  or  { action: 'delete', id }
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    const sh = getSheet_();
    removeRows_(sh, body.id);
    if (body.action === 'upsert' && body.rows && body.rows.length) {
      const start = sh.getLastRow() + 1, n = body.rows.length;
      sh.getRange(start, TEXT_FROM_COL, n, HEADERS.length - TEXT_FROM_COL + 1).setNumberFormat('@');
      sh.getRange(start, 1, n, HEADERS.length).setValues(body.rows.map(r => HEADERS.map((_, i) => r[i] === undefined ? '' : r[i])));
    }
    return reply_({ ok: true });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function removeRows_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2 || !id) return;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === String(id)) sh.deleteRow(i + 2);
}
