import JSZip from 'jszip';

export interface DashboardChartSeriesItem {
  label: string;
  value: number;
  colorHex: string;
}

export interface DashboardChartConfig {
  title: string;
  seriesName: string;
  categoriesFormula: string;
  valuesFormula: string;
  items: DashboardChartSeriesItem[];
  barDir?: 'col' | 'bar';
  fromCol: number; // 0-indexed
  fromRow: number; // 0-indexed
  toCol: number;   // 0-indexed
  toRow: number;   // 0-indexed
  currencyFormatCode: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildChartXml(cfg: DashboardChartConfig, chartIdx: number): string {
  const catAxisId = 100000 + chartIdx * 10 + 1;
  const valAxisId = 100000 + chartIdx * 10 + 2;
  const barDir = cfg.barDir || 'col';

  const strCachePts = cfg.items
    .map(
      (item, i) =>
        `<c:pt idx="${i}"><c:v>${escapeXml(item.label)}</c:v></c:pt>`
    )
    .join('');

  const numCachePts = cfg.items
    .map(
      (item, i) =>
        `<c:pt idx="${i}"><c:v>${Number.isFinite(item.value) ? item.value : 0}</c:v></c:pt>`
    )
    .join('');

  const dPtXml = cfg.items
    .map(
      (item, i) =>
        `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:spPr><a:solidFill><a:srgbClr val="${item.colorHex}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:dPt>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:date1904 val="0"/>
  <c:lang val="en-US"/>
  <c:roundedCorners val="0"/>
  <c:chart>
    <c:title>
      <c:tx>
        <c:rich>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:pPr>
              <a:defRPr sz="1150" b="1">
                <a:solidFill><a:srgbClr val="0F172A"/></a:solidFill>
                <a:latin typeface="Calibri"/>
              </a:defRPr>
            </a:pPr>
            <a:r>
              <a:rPr lang="en-US" sz="1150" b="1">
                <a:solidFill><a:srgbClr val="0F172A"/></a:solidFill>
                <a:latin typeface="Calibri"/>
              </a:rPr>
              <a:t>${escapeXml(cfg.title)}</a:t>
            </a:r>
          </a:p>
        </c:rich>
      </c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="${barDir}"/>
        <c:grouping val="clustered"/>
        <c:varyColors val="1"/>
        <c:ser>
          <c:idx val="0"/>
          <c:order val="0"/>
          <c:tx><c:v>${escapeXml(cfg.seriesName)}</c:v></c:tx>
          <c:invertIfNegative val="0"/>
          ${dPtXml}
          <c:dLbls>
            <c:showLegendKey val="0"/>
            <c:showVal val="1"/>
            <c:showCatName val="0"/>
            <c:showSerName val="0"/>
            <c:showPercent val="0"/>
            <c:showBubbleSize val="0"/>
          </c:dLbls>
          <c:cat>
            <c:strRef>
              <c:f>${escapeXml(cfg.categoriesFormula)}</c:f>
              <c:strCache>
                <c:ptCount val="${cfg.items.length}"/>
                ${strCachePts}
              </c:strCache>
            </c:strRef>
          </c:cat>
          <c:val>
            <c:numRef>
              <c:f>${escapeXml(cfg.valuesFormula)}</c:f>
              <c:numCache>
                <c:formatCode>${escapeXml(cfg.currencyFormatCode)}</c:formatCode>
                <c:ptCount val="${cfg.items.length}"/>
                ${numCachePts}
              </c:numCache>
            </c:numRef>
          </c:val>
        </c:ser>
        <c:gapWidth val="80"/>
        <c:axId val="${catAxisId}"/>
        <c:axId val="${valAxisId}"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="${catAxisId}"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="${barDir === 'bar' ? 'l' : 'b'}"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:spPr>
          <a:noFill/>
          <a:ln w="9525"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:ln>
        </c:spPr>
        <c:txPr>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:pPr>
              <a:defRPr sz="850">
                <a:solidFill><a:srgbClr val="475569"/></a:solidFill>
                <a:latin typeface="Calibri"/>
              </a:defRPr>
            </a:pPr>
            <a:endParaRPr lang="en-US"/>
          </a:p>
        </c:txPr>
        <c:crossAx val="${valAxisId}"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="${valAxisId}"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="${barDir === 'bar' ? 'b' : 'l'}"/>
        <c:majorGridlines>
          <c:spPr>
            <a:ln w="6350"><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln>
          </c:spPr>
        </c:majorGridlines>
        <c:numFmt formatCode="${escapeXml(cfg.currencyFormatCode)}" sourceLinked="0"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:spPr>
          <a:noFill/>
          <a:ln><a:noFill/></a:ln>
        </c:spPr>
        <c:txPr>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:pPr>
              <a:defRPr sz="850">
                <a:solidFill><a:srgbClr val="64748B"/></a:solidFill>
                <a:latin typeface="Calibri"/>
              </a:defRPr>
            </a:pPr>
            <a:endParaRPr lang="en-US"/>
          </a:p>
        </c:txPr>
        <c:crossAx val="${catAxisId}"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:plotVisOnly val="1"/>
    <c:dispBlanksAs val="gap"/>
  </c:chart>
  <c:spPr>
    <a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>
    <a:ln w="9525"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:ln>
  </c:spPr>
</c:chartSpace>`;
}

function buildDrawingXml(charts: DashboardChartConfig[]): string {
  const anchors = charts
    .map(
      (cfg, idx) => `
  <xdr:twoCellAnchor>
    <xdr:from>
      <xdr:col>${cfg.fromCol}</xdr:col>
      <xdr:colOff>0</xdr:colOff>
      <xdr:row>${cfg.fromRow}</xdr:row>
      <xdr:rowOff>0</xdr:rowOff>
    </xdr:from>
    <xdr:to>
      <xdr:col>${cfg.toCol}</xdr:col>
      <xdr:colOff>0</xdr:colOff>
      <xdr:row>${cfg.toRow}</xdr:row>
      <xdr:rowOff>0</xdr:rowOff>
    </xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="${idx + 2}" name="Dashboard Chart ${idx + 1}"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm>
        <a:off x="0" y="0"/>
        <a:ext cx="0" cy="0"/>
      </xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${idx + 1}"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
${anchors}
</xdr:wsDr>`;
}

function buildDrawingRelsXml(count: number): string {
  const rels = Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    return `<Relationship Id="rId${num}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${num}.xml"/>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`;
}

/**
 * Injects native, live-updating OOXML Excel charts directly into the Dashboard worksheet
 * of an ExcelJS-generated .xlsx ArrayBuffer.
 */
export async function injectDashboardChartsIntoXlsx(
  xlsxBuffer: ArrayBuffer | Uint8Array,
  charts: DashboardChartConfig[],
  dashboardSheetName = 'Dashboard'
): Promise<ArrayBuffer> {
  if (!charts.length) {
    return xlsxBuffer instanceof ArrayBuffer ? xlsxBuffer : xlsxBuffer.buffer as ArrayBuffer;
  }

  const zip = await JSZip.loadAsync(xlsxBuffer);

  // 1. Locate the exact worksheet XML path for Dashboard
  const wbXmlFile = zip.file('xl/workbook.xml');
  const wbRelsFile = zip.file('xl/_rels/workbook.xml.rels');
  if (!wbXmlFile || !wbRelsFile) {
    return xlsxBuffer instanceof ArrayBuffer ? xlsxBuffer : (xlsxBuffer.buffer as ArrayBuffer);
  }

  const wbXml = await wbXmlFile.async('string');
  const wbRelsXml = await wbRelsFile.async('string');

  const escapedName = dashboardSheetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sheetMatch = new RegExp(
    `<sheet[^>]*name="${escapedName}"[^>]*r:id="([^"]+)"`,
    'i'
  ).exec(wbXml);
  const sheetRid = sheetMatch?.[1];
  if (!sheetRid) {
    return xlsxBuffer instanceof ArrayBuffer ? xlsxBuffer : (xlsxBuffer.buffer as ArrayBuffer);
  }

  const relMatch = new RegExp(
    `<Relationship[^>]*Id="${sheetRid}"[^>]*Target="([^"]+)"`,
    'i'
  ).exec(wbRelsXml);
  const sheetTarget = relMatch?.[1]?.replace(/^\/?xl\//, '');
  if (!sheetTarget) {
    return xlsxBuffer instanceof ArrayBuffer ? xlsxBuffer : (xlsxBuffer.buffer as ArrayBuffer);
  }

  const sheetFullPath = `xl/${sheetTarget}`;
  const sheetFileName = sheetTarget.split('/').pop() || 'sheet1.xml';
  const sheetRelsPath = `xl/worksheets/_rels/${sheetFileName}.rels`;

  const sheetFile = zip.file(sheetFullPath);
  if (!sheetFile) {
    return xlsxBuffer instanceof ArrayBuffer ? xlsxBuffer : (xlsxBuffer.buffer as ArrayBuffer);
  }

  // 2. Write chart XML files and drawing files
  charts.forEach((cfg, idx) => {
    zip.file(`xl/charts/chart${idx + 1}.xml`, buildChartXml(cfg, idx + 1));
  });
  zip.file('xl/drawings/drawing1.xml', buildDrawingXml(charts));
  zip.file('xl/drawings/_rels/drawing1.xml.rels', buildDrawingRelsXml(charts.length));

  // 3. Link drawing1.xml from Dashboard worksheet rels
  const drawingRelId = 'rIdDashCharts1';
  const drawingRelTag = `<Relationship Id="${drawingRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>`;
  const existingSheetRels = zip.file(sheetRelsPath);
  if (existingSheetRels) {
    const relsStr = await existingSheetRels.async('string');
    if (!relsStr.includes('drawings/drawing1.xml')) {
      zip.file(
        sheetRelsPath,
        relsStr.replace('</Relationships>', `${drawingRelTag}</Relationships>`)
      );
    }
  } else {
    zip.file(
      sheetRelsPath,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${drawingRelTag}</Relationships>`
    );
  }

  // 4. Insert <drawing r:id="..."/> in exact OOXML schema order inside Dashboard worksheet XML
  let sheetXml = await sheetFile.async('string');
  if (!sheetXml.includes('xmlns:r=')) {
    sheetXml = sheetXml.replace(
      '<worksheet ',
      '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    );
  }
  const drawingElement = `<drawing r:id="${drawingRelId}"/>`;
  if (!sheetXml.includes(drawingElement)) {
    if (sheetXml.includes('<tableParts')) {
      sheetXml = sheetXml.replace('<tableParts', `${drawingElement}<tableParts`);
    } else if (sheetXml.includes('<extLst')) {
      sheetXml = sheetXml.replace('<extLst', `${drawingElement}<extLst`);
    } else {
      sheetXml = sheetXml.replace('</worksheet>', `${drawingElement}</worksheet>`);
    }
    zip.file(sheetFullPath, sheetXml);
  }

  // 5. Register content types in [Content_Types].xml
  const ctFile = zip.file('[Content_Types].xml');
  if (ctFile) {
    let ctXml = await ctFile.async('string');
    const overrides: string[] = [];
    if (!ctXml.includes('/xl/drawings/drawing1.xml')) {
      overrides.push(
        '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
      );
    }
    charts.forEach((_, idx) => {
      const partName = `/xl/charts/chart${idx + 1}.xml`;
      if (!ctXml.includes(partName)) {
        overrides.push(
          `<Override PartName="${partName}" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`
        );
      }
    });
    if (overrides.length > 0) {
      ctXml = ctXml.replace('</Types>', `${overrides.join('')}</Types>`);
      zip.file('[Content_Types].xml', ctXml);
    }
  }

  return await zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
