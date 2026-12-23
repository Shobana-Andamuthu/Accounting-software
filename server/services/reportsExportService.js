const escapeXml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const toCsv = (headers, rows) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
  return '\uFEFF' + lines.join('\r\n');
};

/**
 * Generate a native Microsoft Excel SpreadsheetML (.xls) XML workbook
 * without external binary dependencies.
 */
const toSpreadsheetXml = (sheetTitle, headers, rows) => {
  const safeTitle = escapeXml(String(sheetTitle || 'Report').slice(0, 31).replace(/[\\/*?:\[\]]/g, '_'));
  const headerXml = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="hdr"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('');

  const rowsXml = rows
    .map((r) => {
      const cells = r
        .map((v) => {
          const isNum = typeof v === 'number' && Number.isFinite(v);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(v ?? '')}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="hdr">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1E3A8A" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${safeTitle}">
  <Table>
   <Row>${headerXml}</Row>
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;
};

const formatExportPayload = ({ title, headers, rows, format = 'csv', filenameBase = 'erp-report' }) => {
  const fmt = String(format || 'csv').toLowerCase();
  if (fmt === 'excel' || fmt === 'xls') {
    return {
      contentType: 'application/vnd.ms-excel; charset=utf-8',
      filename: `${filenameBase}.xls`,
      body: toSpreadsheetXml(title, headers, rows),
    };
  }
  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `${filenameBase}.csv`,
    body: toCsv(headers, rows),
  };
};

module.exports = {
  formatExportPayload,
  toCsv,
  toSpreadsheetXml,
};
