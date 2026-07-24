import { stat, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFParse } from 'pdf-parse';

const QUESTION_URL_RE = /(?:https?:\/\/)?www\.tecconcursos\.com\.br\/questoes\/(\d+)/g;
const ANSWER_RE = /(\d+)\)\s*(Certo|Errado|[A-E])/gi;
const PAGE_MARKER_RE = /^--\s*\d+\s+of\s+\d+\s*--$/i;
const PAGE_QUESTION_NUMBER_RE = /^\d+\)$/;
const OPTION_RE = /^([a-e])\)\s*(.*)$/i;
const TRUE_FALSE_OPTIONS = new Set(['Certo', 'Errado']);
const DEFAULT_INPUTS = ['../../data/questions'];
const DEFAULT_OUTPUT = '../../data/questions-json';
const DEFAULT_IMAGE_THRESHOLD = 150;
const DEFAULT_VISUAL_SNAPSHOT_WIDTH = 900;
const DEFAULT_VISUAL_SNAPSHOT_MAX_PER_PDF = 4;
const VISUAL_REFERENCE_RE = /\b(?:figura|imagem|esquema|grafico|grafica|quadro|tabela|mapa|diagrama|arvore|abaixo|seguir|ilustrad[oa]|representad[oa])\b/i;
const VISUAL_SNAPSHOT_RE = /\b(?:tabela|quadro|coluna|relacione|associe|correlacione)\b/i;
const NUMBERED_ITEM_RE = /\(\s*\d+\s*\)/g;
const BLANK_PAIR_RE = /\(\s*\)/g;

function splitSlashFields(value) {
  return value
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseArgs(argv) {
  const args = {
    inputs: [],
    output: null,
    pretty: true,
    limit: null,
    extractImages: true,
    imageThreshold: DEFAULT_IMAGE_THRESHOLD,
    visualSnapshots: true,
    visualSnapshotWidth: DEFAULT_VISUAL_SNAPSHOT_WIDTH,
    visualSnapshotMaxPerPdf: DEFAULT_VISUAL_SNAPSHOT_MAX_PER_PDF,
    writeAssetPngs: false,
    resume: false,
    force: false,
    continueOnError: false,
    worker: false,
    retryErrors: false,
    retryPlan: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--input' || arg === '-i' || arg === '--target' || arg === '--target-path') {
      args.inputs.push(argv[++index]);
    } else if (arg === '--inputs' || arg === '--targets') {
      args.inputs.push(...argv[++index].split(',').map((value) => value.trim()).filter(Boolean));
    } else if (arg === '--output' || arg === '-o') {
      args.output = argv[++index];
    } else if (arg === '--compact') {
      args.pretty = false;
    } else if (arg === '--limit') {
      args.limit = Number(argv[++index]);
    } else if (arg === '--no-images') {
      args.extractImages = false;
    } else if (arg === '--image-threshold') {
      args.imageThreshold = Number(argv[++index]);
    } else if (arg === '--no-visual-snapshots') {
      args.visualSnapshots = false;
    } else if (arg === '--visual-snapshot-width') {
      args.visualSnapshotWidth = Number(argv[++index]);
    } else if (arg === '--visual-snapshot-max-per-pdf') {
      args.visualSnapshotMaxPerPdf = Number(argv[++index]);
    } else if (arg === '--write-asset-pngs') {
      args.writeAssetPngs = true;
    } else if (arg === '--resume') {
      args.resume = true;
    } else if (arg === '--force') {
      args.force = true;
    } else if (arg === '--continue-on-error') {
      args.continueOnError = true;
    } else if (arg === '--worker') {
      args.worker = true;
    } else if (arg === '--retry-errors') {
      args.retryErrors = true;
    } else if (arg === '--retry-plan') {
      args.retryPlan = true;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (args.inputs.length === 0) {
      args.inputs.push(arg);
    } else if (!args.output) {
      args.output = arg;
    } else {
      throw new Error(`Argumento inesperado: ${arg}`);
    }
  }

  return args;
}

function printHelp() {
  console.log(`Uso:
  npm run extract:pdf -- --input <arquivo.pdf> [--output <arquivo.json>]
  npm run extract:pdf -- --input <diretorio> --output <diretorio-json> [--limit 10]
  npm run extract:pdf -- --input <dir-a> --input <dir-b> --output <diretorio-json>
  npm run extract:questions

Exemplos:
  npm run extract:pdf -- --input ..\\..\\data\\tecconcursos\\materia\\materia_00001-00200.pdf
  npm run extract:pdf -- --input ..\\..\\data\\tecconcursos --output ..\\..\\data\\extracted
  npm run extract:pdf -- --targets ..\\..\\data\\questions,..\\..\\data\\tecconcursos --output ..\\..\\data\\questions-json

Opcoes:
  --no-images              Nao extrai imagens embutidas do PDF.
  --image-threshold <px>   Ignora imagens com largura ou altura ate esse valor. Padrao: ${DEFAULT_IMAGE_THRESHOLD}.
  --no-visual-snapshots    Nao renderiza snapshot de pagina para tabelas/quadros detectados.
  --visual-snapshot-width <px> Largura do snapshot visual. Padrao: ${DEFAULT_VISUAL_SNAPSHOT_WIDTH}.
  --visual-snapshot-max-per-pdf <n> Maximo de snapshots visuais por PDF. Padrao: ${DEFAULT_VISUAL_SNAPSHOT_MAX_PER_PDF}.
  --write-asset-pngs       Tambem grava PNGs fisicos dos assets. Por padrao grava apenas .image.json.
  --resume                 Pula JSONs ja gerados e validos.
  --force                  Reprocessa mesmo quando o JSON de saida ja existe.
  --continue-on-error      Continua nos proximos PDFs e registra erros no resumo.
  --retry-errors           Processa apenas PDFs registrados com erro/fallback no historico anterior.
  --retry-plan             Processa PDFs listados em _redownload-plan.json na pasta de saida.`);
}

function collectQuestionPages(textResult) {
  const questionPages = new Map();

  for (const page of textResult.pages ?? []) {
    let match;

    QUESTION_URL_RE.lastIndex = 0;
    while ((match = QUESTION_URL_RE.exec(page.text)) !== null) {
      questionPages.set(match[1], page.num);
    }
  }

  QUESTION_URL_RE.lastIndex = 0;
  return questionPages;
}

async function extractPdfTextAndPages(pdfPath) {
  const data = await readFile(pdfPath);
  const parser = new PDFParse({ data });

  try {
    const doc = await parser.load();
    const pages = [];
    const pageTextContents = [];

    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent({
        includeMarkedContent: false,
        disableNormalization: false,
      });

      pageTextContents.push({ pageNumber, viewport, textContent });
      page.cleanup();
    }

    const fontStyles = inferDocumentFontStyles(pageTextContents.map((entry) => entry.textContent));

    for (const entry of pageTextContents) {
      const lines = buildRichPageLines(entry.textContent, entry.viewport, entry.pageNumber, fontStyles);
      const text = lines.map((line) => line.text).join('\n');

      pages.push({
        num: entry.pageNumber,
        text,
        lines,
      });
    }

    const result = {
      pages,
      text: pages.map((page) => page.text).join('\n\n'),
    };

    return {
      text: result.text ?? '',
      questionPages: collectQuestionPages(result),
      richLines: pages.flatMap((page) => page.lines),
    };
  } finally {
    await parser.destroy();
  }
}
async function extractPdfImages(pdfPath, jsonPath, imageThreshold, writeAssetPngs) {
  const data = await readFile(pdfPath);
  const parser = new PDFParse({ data });
  const assets = [];
  const jsonDir = path.dirname(jsonPath);
  const assetDir = path.join(jsonDir, `${path.basename(jsonPath, path.extname(jsonPath))}.assets`);

  try {
    await rm(assetDir, { recursive: true, force: true });
    const result = await parser.getImage({
      imageBuffer: true,
      imageDataUrl: false,
      imageThreshold,
    });

    for (const page of result.pages) {
      for (let index = 0; index < page.images.length; index += 1) {
        const image = page.images[index];
        const imageNumber = String(index + 1).padStart(2, '0');
        const pageNumber = String(page.pageNumber).padStart(3, '0');
        const baseName = `page-${pageNumber}-image-${imageNumber}`;
        const filePath = path.join(assetDir, `${baseName}.png`);
        const dataFilePath = path.join(assetDir, `${baseName}.image.json`);
        const imageBuffer = Buffer.from(image.data);
        const sha256 = crypto.createHash('sha256').update(imageBuffer).digest('hex');
        const asset = {
          id: `p${page.pageNumber}-img${index + 1}`,
          page_number: page.pageNumber,
          name: image.name,
          width: image.width,
          height: image.height,
          kind: image.kind,
          mime_type: 'image/png',
          byte_size: imageBuffer.byteLength,
          sha256,
          data_file_path: path.relative(jsonDir, dataFilePath).replace(/\\/g, '/'),
          data_encoding: 'base64',
        };

        if (writeAssetPngs) {
          asset.file_path = path.relative(jsonDir, filePath).replace(/\\/g, '/');
          await mkdir(path.dirname(filePath), { recursive: true });
          await writeFile(filePath, imageBuffer);
        } else {
          await mkdir(path.dirname(dataFilePath), { recursive: true });
        }

        await writeJson(dataFilePath, {
          ...asset,
          data: imageBuffer.toString('base64'),
        }, true);

        assets.push(asset);
      }
    }
  } finally {
    await parser.destroy();
  }

  return assets;
}

async function extractPdfPageSnapshots(pdfPath, jsonPath, pageNumbers, desiredWidth, writeAssetPngs) {
  if (pageNumbers.length === 0) {
    return [];
  }

  const data = await readFile(pdfPath);
  const parser = new PDFParse({ data });
  const assets = [];
  const jsonDir = path.dirname(jsonPath);
  const assetDir = path.join(jsonDir, `${path.basename(jsonPath, path.extname(jsonPath))}.assets`);

  try {
    const result = await parser.getScreenshot({
      partial: [...new Set(pageNumbers)].sort((a, b) => a - b),
      imageBuffer: true,
      imageDataUrl: false,
      desiredWidth,
    });

    for (const page of result.pages) {
      const pageNumber = String(page.pageNumber).padStart(3, '0');
      const baseName = `page-${pageNumber}-visual-snapshot`;
      const filePath = path.join(assetDir, `${baseName}.png`);
      const dataFilePath = path.join(assetDir, `${baseName}.image.json`);
      const imageBuffer = Buffer.from(page.data);
      const sha256 = crypto.createHash('sha256').update(imageBuffer).digest('hex');
      const asset = {
        id: `p${page.pageNumber}-snapshot`,
        page_number: page.pageNumber,
        name: baseName,
        width: page.width,
        height: page.height,
        kind: 'page_snapshot',
        mime_type: 'image/png',
        byte_size: imageBuffer.byteLength,
        sha256,
        data_file_path: path.relative(jsonDir, dataFilePath).replace(/\\/g, '/'),
        data_encoding: 'base64',
      };

      if (writeAssetPngs) {
        asset.file_path = path.relative(jsonDir, filePath).replace(/\\/g, '/');
        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(filePath, imageBuffer);
      } else {
        await mkdir(path.dirname(dataFilePath), { recursive: true });
      }

      await writeJson(dataFilePath, {
        ...asset,
        data: imageBuffer.toString('base64'),
      }, true);

      assets.push(asset);
    }
  } finally {
    await parser.destroy();
  }

  return assets;
}

function normalizeText(text) {
  return text
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function median(values) {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function isBodyTextSample(text) {
  const trimmed = text.trim();

  return Boolean(trimmed)
    && !/^https?:\/\//i.test(trimmed)
    && !/^www\./i.test(trimmed)
    && !/^\d+\)$/.test(trimmed)
    && !/^[a-e]\)$/i.test(trimmed);
}

function inferDocumentFontStyles(textContents) {
  const stats = new Map();

  for (const textContent of textContents) {
    for (const item of textContent.items ?? []) {
      if (!('str' in item) || !isBodyTextSample(item.str)) {
        continue;
      }

      const fontName = item.fontName ?? '';

      if (!fontName) {
        continue;
      }

      const entry = stats.get(fontName) ?? { chars: 0, heights: [], samples: [] };
      entry.chars += item.str.trim().length;
      entry.heights.push(item.height ?? 0);
      if (entry.samples.length < 20) entry.samples.push(item.str.trim());
      stats.set(fontName, entry);
    }
  }

  const ranked = [...stats.entries()].sort((left, right) => right[1].chars - left[1].chars);
  const bodyFont = ranked[0]?.[0] ?? null;
  const bodyHeight = bodyFont ? median(stats.get(bodyFont).heights) : 0;
  const inferred = new Map();

  for (const [fontName, entry] of stats.entries()) {
    const fontHeight = median(entry.heights);
    const sameBodySize = bodyHeight > 0 && Math.abs(fontHeight - bodyHeight) <= 1.2;

    inferred.set(fontName, {
      bold: Boolean(bodyFont && fontName !== bodyFont && sameBodySize),
      italic: false,
    });
  }

  return inferred;
}

function textItemStyle(item, styles, inferredFontStyles) {
  const fontName = item.fontName ?? '';
  const fontFamily = styles?.[fontName]?.fontFamily ?? '';
  const font = `${fontName} ${fontFamily}`.toLowerCase();
  const inferred = inferredFontStyles.get(fontName);

  return {
    bold: inferred?.bold || /(?:bold|black|heavy|semibold|demi|negrito|\bbd\b)/.test(font),
    italic: inferred?.italic || /(?:italic|oblique|ital)/.test(font),
  };
}

function sameStyle(left, right) {
  return Boolean(left)
    && Boolean(right)
    && left.bold === right.bold
    && left.italic === right.italic;
}

function appendRichSegment(line, text, style) {
  if (!text) {
    return;
  }

  const last = line.segments[line.segments.length - 1];

  if (last && sameStyle(last.style, style)) {
    last.text += text;
    return;
  }

  line.segments.push({
    text,
    style,
  });
}

function segmentToHtml(segment) {
  let html = escapeHtml(segment.text);

  if (segment.style.italic) {
    html = `<em>${html}</em>`;
  }

  if (segment.style.bold) {
    html = `<strong>${html}</strong>`;
  }

  return html;
}

function richSegmentsToHtml(segments) {
  return segments.map(segmentToHtml).join('');
}

function buildRichPageLines(textContent, viewport, pageNumber, inferredFontStyles) {
  const lines = [];
  let current = { text: '', segments: [], pageNumber };
  let lastX;
  let lastY;
  let lineHeight = 0;

  const flush = () => {
    if (current.text.trim()) {
      lines.push(current);
    }

    current = { text: '', segments: [], pageNumber };
    lineHeight = 0;
  };

  for (const item of textContent.items ?? []) {
    if (!('str' in item)) {
      continue;
    }

    const transform = item.transform ?? [];
    const [x, y] = viewport.convertToViewportPoint(transform[4] ?? 0, transform[5] ?? 0);
    const yDiff = lastY === undefined ? 0 : Math.abs(lastY - y);

    if (lastY !== undefined && yDiff > 4.6 && yDiff - 1 > lineHeight) {
      flush();
    }

    if (lastY !== undefined && yDiff < 4.6 && lastX !== undefined && Math.abs(lastX - x) > 7 && current.text) {
      appendRichSegment(current, '\t', { bold: false, italic: false });
      current.text += '\t';
    }

    const style = textItemStyle(item, textContent.styles, inferredFontStyles);
    appendRichSegment(current, item.str, style);
    current.text += item.str;
    lastX = x + (item.width ?? 0);
    lastY = y;
    lineHeight = Math.max(lineHeight, item.height ?? 0);

    if (item.hasEOL || item.str.endsWith('\n')) {
      flush();
    }
  }

  flush();
  return lines;
}

function linesToHtml(lines) {
  return lines
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');
}

function richLineText(line) {
  return typeof line === 'string' ? line : line.text;
}

function richLineHtml(line) {
  if (typeof line === 'string') {
    return escapeHtml(line.trim());
  }

  return richSegmentsToHtml(line.segments);
}

function richLinesToHtml(lines) {
  return lines
    .filter((line) => richLineText(line).trim())
    .map((line) => `<p>${richLineHtml(line)}</p>`)
    .join('');
}

function sliceRichLine(line, start) {
  if (typeof line === 'string') {
    return line.slice(start);
  }

  let remaining = start;
  const segments = [];

  for (const segment of line.segments) {
    if (remaining >= segment.text.length) {
      remaining -= segment.text.length;
      continue;
    }

    segments.push({
      text: segment.text.slice(remaining),
      style: segment.style,
    });
    remaining = 0;
  }

  return {
    ...line,
    text: line.text.slice(start),
    segments,
  };
}

function cleanRichLines(lines) {
  return lines
    .map((line) => {
      if (typeof line === 'string') {
        return line.replace(/[ \t]+/g, ' ').trim();
      }

      return {
        ...line,
        text: line.text.replace(/[ \t]+/g, ' ').trim(),
      };
    })
    .filter((line) => {
      const text = richLineText(line);
      return text && !PAGE_MARKER_RE.test(text) && !PAGE_QUESTION_NUMBER_RE.test(text);
    });
}

function cleanLines(lines) {
  return lines
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line && !PAGE_MARKER_RE.test(line) && !PAGE_QUESTION_NUMBER_RE.test(line));
}

function parseAnswerKey(text) {
  const index = text.lastIndexOf('Gabarito');
  const answerKey = new Map();
  const answerEntries = [];

  if (index < 0) {
    return { answerKey, answerEntries, bodyText: text, warnings: ['Gabarito nao encontrado no PDF.'] };
  }

  const bodyText = text.slice(0, index).trim();
  const keyText = text.slice(index);
  const warnings = [];
  let match;

  while ((match = ANSWER_RE.exec(keyText)) !== null) {
    const number = Number(match[1]);
    const answer = normalizeAnswer(match[2]);
    answerKey.set(number, answer);
    answerEntries.push({ number, answer });
  }

  if (answerKey.size === 0) {
    warnings.push('Gabarito encontrado, mas nenhuma resposta foi parseada.');
  }

  return { answerKey, answerEntries, bodyText, warnings };
}

function normalizeAnswer(answer) {
  if (!answer) return null;
  const trimmed = answer.trim();
  if (/^certo$/i.test(trimmed)) return 'Certo';
  if (/^errado$/i.test(trimmed)) return 'Errado';
  return trimmed.toUpperCase();
}

function splitQuestionBlocks(bodyText) {
  const blocks = [];
  const matches = [...bodyText.matchAll(QUESTION_URL_RE)];

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const next = matches[index + 1];
    const sourceUrl = match[0].startsWith('http') ? match[0] : `https://${match[0]}`;
    const contentStart = match.index + match[0].length;
    const contentEnd = next?.index ?? bodyText.length;
    const content = bodyText.slice(contentStart, contentEnd).trim();

    blocks.push({
      sourceQuestionId: match[1],
      sourceUrl,
      content,
    });
  }

  return blocks;
}

function splitQuestionBlocksFromRichLines(richLines) {
  const blocks = [];
  let current = null;

  for (const line of richLines) {
    const text = richLineText(line);

    if (/^Gabarito\b/i.test(text.trim())) {
      break;
    }

    const matches = [...text.matchAll(QUESTION_URL_RE)];
    QUESTION_URL_RE.lastIndex = 0;

    if (matches.length > 0) {
      if (current) {
        current.content = current.richLines.map((richLine) => richLineText(richLine)).join('\n').trim();
        blocks.push(current);
      }

      const match = matches[0];
      const sourceUrl = match[0].startsWith('http') ? match[0] : `https://${match[0]}`;
      current = {
        sourceQuestionId: match[1],
        sourceUrl,
        pageNumber: line.pageNumber ?? null,
        richLines: [],
        content: '',
      };

      const contentStart = match.index + match[0].length;
      const rest = sliceRichLine(line, contentStart);

      if (richLineText(rest).trim()) {
        current.richLines.push(rest);
      }

      continue;
    }

    if (current) {
      current.richLines.push(line);
    }
  }

  if (current) {
    current.content = current.richLines.map((richLine) => richLineText(richLine)).join('\n').trim();
    blocks.push(current);
  }

  return blocks;
}
function parseHeader(lines) {
  let headerEndIndex = 0;

  for (let index = 0; index < Math.min(lines.length, 5); index += 1) {
    const candidate = lines.slice(0, index + 1).join(' ');

    if (/\/\d{4}\s*$/.test(candidate)) {
      headerEndIndex = index;
      break;
    }
  }

  const header = lines.slice(0, headerEndIndex + 1).join(' ');
  const subject = lines[headerEndIndex + 1] ?? '';
  const yearMatch = header.match(/\/(\d{4})(?:\s*)$/);
  const year = yearMatch ? Number(yearMatch[1]) : null;
  const headerWithoutYear = yearMatch ? header.slice(0, yearMatch.index).trim() : header;
  const separatorIndex = headerWithoutYear.indexOf(' - ');
  const banca = separatorIndex >= 0 ? headerWithoutYear.slice(0, separatorIndex).trim() : null;
  const organizationRole = separatorIndex >= 0
    ? headerWithoutYear.slice(separatorIndex + 3).replace(/\/$/, '').trim()
    : headerWithoutYear.replace(/\/$/, '').trim();
  const organizationRoleParts = splitSlashFields(organizationRole);
  const cargo = organizationRoleParts[0] ?? null;
  const orgao = organizationRoleParts[1] ?? null;
  const areaEspecialidade = organizationRoleParts.slice(2).join('/') || null;
  const concurso = organizationRoleParts.slice(1).join('/') || orgao || null;

  return {
    banca,
    organizationRole: organizationRole || null,
    cargo,
    orgao,
    concurso,
    areaEspecialidade,
    year,
    subject: subject || null,
    bodyStartIndex: headerEndIndex + 2,
  };
}

function parseOptionsAndPrompt(bodyLines, richBodyLines = null) {
  const firstOptionIndex = bodyLines.findIndex((line) => OPTION_RE.test(line));

  if (firstOptionIndex >= 0) {
    const promptLines = bodyLines.slice(0, firstOptionIndex);
    const richPromptLines = richBodyLines?.slice(0, firstOptionIndex) ?? null;
    const prompt = promptLines.join(' ').trim();
    const options = [];
    let current = null;

    for (const [offset, line] of bodyLines.slice(firstOptionIndex).entries()) {
      const optionMatch = line.match(OPTION_RE);
      const richLine = richBodyLines?.[firstOptionIndex + offset] ?? null;

      if (optionMatch) {
        const markerLength = optionMatch[0].length - optionMatch[2].length;
        const richOptionLine = richLine ? sliceRichLine(richLine, markerLength) : null;

        current = {
          label: optionMatch[1].toLowerCase(),
          text: optionMatch[2].trim(),
          html: richOptionLine
            ? richLinesToHtml([richOptionLine])
            : `<p>${escapeHtml(optionMatch[2].trim())}</p>`,
        };
        options.push(current);
      } else if (current) {
        current.text = `${current.text} ${line}`.trim();
        current.html = richLine
          ? `${current.html}${richLinesToHtml([richLine])}`
          : `${current.html}<p>${escapeHtml(line)}</p>`;
      }
    }

    return {
      questionType: 'multiple_choice',
      prompt,
      promptHtml: richPromptLines ? richLinesToHtml(richPromptLines) : linesToHtml(promptLines),
      options,
    };
  }

  const trueFalseStart = bodyLines.findIndex((line, index) => {
    return TRUE_FALSE_OPTIONS.has(line) && TRUE_FALSE_OPTIONS.has(bodyLines[index + 1]);
  });

  if (trueFalseStart >= 0) {
    return {
      questionType: 'true_false',
      prompt: bodyLines.slice(0, trueFalseStart).join(' ').trim(),
      promptHtml: richBodyLines
        ? richLinesToHtml(richBodyLines.slice(0, trueFalseStart))
        : linesToHtml(bodyLines.slice(0, trueFalseStart)),
      options: bodyLines.slice(trueFalseStart, trueFalseStart + 2).map((line) => ({
        label: line,
        text: line,
        html: `<p>${escapeHtml(line)}</p>`,
      })),
    };
  }

  return {
    questionType: 'unknown',
    prompt: bodyLines.join(' ').trim(),
    promptHtml: richBodyLines ? richLinesToHtml(richBodyLines) : linesToHtml(bodyLines),
    options: [],
  };
}

function parseQuestionBlock(block, localNumber, sourceNumber, answerKey) {
  const warnings = [];
  const richLines = block.richLines ? cleanRichLines(block.richLines) : null;
  const lines = richLines ? richLines.map((line) => richLineText(line)) : cleanLines(block.content.split('\n'));
  const header = parseHeader(lines);
  const bodyLines = lines.slice(header.bodyStartIndex);
  const richBodyLines = richLines?.slice(header.bodyStartIndex) ?? null;
  const parsedBody = parseOptionsAndPrompt(bodyLines, richBodyLines);
  const answer = answerKey.get(localNumber) ?? answerKey.get(sourceNumber) ?? null;
  const pageNumber = block.pageNumber ?? null;

  if (!header.banca) warnings.push('Banca nao identificada no cabecalho.');
  if (!header.subject) warnings.push('Materia/assunto nao identificado.');
  if (!header.year) warnings.push('Ano nao identificado.');
  if (!parsedBody.prompt) warnings.push('Pergunta/enunciado vazio.');
  if (parsedBody.options.length === 0) warnings.push('Alternativas nao identificadas.');
  if (!answer) warnings.push('Gabarito nao encontrado para esta questao.');

  return {
    local_number: localNumber,
    source_question_id: block.sourceQuestionId,
    source_url: block.sourceUrl,
    page_number: pageNumber,
    banca: header.banca,
    orgao_cargo: header.organizationRole,
    orgao: header.orgao,
    cargo: header.cargo,
    concurso: header.concurso,
    area_especialidade: header.areaEspecialidade,
    ano: header.year,
    materia_assunto: header.subject,
    pergunta: parsedBody.prompt,
    pergunta_html: parsedBody.promptHtml || null,
    tipo: parsedBody.questionType,
    opcoes: parsedBody.options,
    imagens: [],
    gabarito: answer,
    parse_warnings: warnings,
    source_number: sourceNumber,
  };
}

function parseRangeFromFileName(pdfPath) {
  const base = path.basename(pdfPath, path.extname(pdfPath));
  const match = base.match(/_(\d+)-(\d+)$/);

  if (!match) {
    return { start: null, end: null };
  }

  return {
    start: Number(match[1]),
    end: Number(match[2]),
  };
}

function groupImagesByPage(images) {
  const imagesByPage = new Map();

  for (const image of images) {
    if (!imagesByPage.has(image.page_number)) {
      imagesByPage.set(image.page_number, []);
    }

    imagesByPage.get(image.page_number).push({
      id: image.id,
      file_path: image.file_path,
      data_file_path: image.data_file_path,
      data_encoding: image.data_encoding,
      mime_type: image.mime_type,
      byte_size: image.byte_size,
      sha256: image.sha256,
      width: image.width,
      height: image.height,
      page_number: image.page_number,
    });
  }

  return imagesByPage;
}

function attachImagesToQuestions(questions, imagesByPage) {
  const sortedQuestions = [...questions]
    .filter((question) => question.page_number)
    .sort((left, right) => {
      if (left.page_number !== right.page_number) return left.page_number - right.page_number;
      return left.local_number - right.local_number;
    });
  const startsByPage = new Map();

  for (const question of sortedQuestions) {
    startsByPage.set(question.page_number, (startsByPage.get(question.page_number) ?? 0) + 1);
  }

  for (const [pageNumber, images] of imagesByPage.entries()) {
    const scopedQuestion = findQuestionScopeForPage(sortedQuestions, pageNumber);

    if (!scopedQuestion) {
      continue;
    }

    const samePageQuestionStarts = startsByPage.get(pageNumber) ?? 0;
    const associationStatus = samePageQuestionStarts > 1 ? 'candidate' : 'confirmed';

    scopedQuestion.imagens = [
      ...scopedQuestion.imagens,
      ...images.map((image) => ({
        ...image,
        association_status: associationStatus,
      })),
    ];

    if (associationStatus === 'candidate') {
      scopedQuestion.parse_warnings.push('Imagem embutida associada em pagina com multiplas questoes; revisar escopo visual.');
    }
  }

  return questions;
}

function findQuestionScopeForPage(sortedQuestions, pageNumber) {
  let scopedQuestion = null;

  for (let index = 0; index < sortedQuestions.length; index += 1) {
    const question = sortedQuestions[index];
    const nextQuestion = sortedQuestions[index + 1];

    if (question.page_number > pageNumber) {
      break;
    }

    if (nextQuestion?.page_number && pageNumber >= nextQuestion.page_number) {
      continue;
    }

    scopedQuestion = question;
  }

  return scopedQuestion;
}

function questionNeedsVisualSnapshot(question, tablePages) {
  const text = [
    question.pergunta,
    ...(question.opcoes ?? []).map((option) => typeof option === 'string' ? option : option.text),
  ].filter(Boolean).join(' ');
  const numberedItemCount = [...text.matchAll(NUMBERED_ITEM_RE)].length;
  const blankPairCount = [...text.matchAll(BLANK_PAIR_RE)].length;

  return Boolean(
    question.page_number
    && (
      tablePages.has(question.page_number)
      || VISUAL_SNAPSHOT_RE.test(text)
      || (numberedItemCount >= 3 && blankPairCount >= 2)
    )
  );
}

function attachPageSnapshotsToQuestions(questions, snapshotAssets, tablePages) {
  const snapshotsByPage = groupImagesByPage(snapshotAssets);

  for (const question of questions) {
    if (!questionNeedsVisualSnapshot(question, tablePages)) {
      continue;
    }

    const snapshots = snapshotsByPage.get(question.page_number) ?? [];

    if (snapshots.length === 0) {
      continue;
    }

    question.parse_warnings.push('Possivel tabela/quadro visual; snapshot da pagina gerado como evidencia interna, sem associacao automatica a questao.');
  }

  return questions;
}

async function detectTablePages(pdfPath, pageNumbers) {
  if (pageNumbers.length === 0) {
    return new Set();
  }

  const data = await readFile(pdfPath);
  const parser = new PDFParse({ data });

  try {
    const result = await parser.getTable({
      partial: [...new Set(pageNumbers)].sort((a, b) => a - b),
    });

    return new Set(
      result.pages
        .filter((page) => page.tables.some((table) => table.length >= 2 && table.some((row) => row.length >= 2)))
        .map((page) => page.num)
    );
  } catch {
    return new Set();
  } finally {
    await parser.destroy();
  }
}

async function parsePdfFile(pdfPath, jsonPath, options) {
  const { text: rawText, questionPages, richLines } = await extractPdfTextAndPages(pdfPath);
  const text = normalizeText(rawText);
  const images = options.extractImages
    ? await extractPdfImages(pdfPath, jsonPath, options.imageThreshold, options.writeAssetPngs)
    : [];
  const imagesByPage = groupImagesByPage(images);
  const { answerKey, answerEntries, bodyText, warnings } = parseAnswerKey(text);
  const blocks = richLines?.length ? splitQuestionBlocksFromRichLines(richLines) : splitQuestionBlocks(bodyText);
  const range = parseRangeFromFileName(pdfPath);
  const questions = attachImagesToQuestions(blocks.map((block, index) => {
    const localNumber = index + 1;
    const answerEntry = answerEntries[index];
    const sourceNumber = answerEntry?.number ?? (range.start ? range.start + index : localNumber);
    return parseQuestionBlock({
      ...block,
      pageNumber: questionPages.get(block.sourceQuestionId) ?? null,
    }, localNumber, sourceNumber, answerKey);
  }), imagesByPage);
  const candidateSnapshotPages = options.visualSnapshots
    ? [...new Set(questions.filter((question) => questionNeedsVisualSnapshot(question, new Set())).map((question) => question.page_number).filter(Boolean))]
    : [];
  const tablePages = options.visualSnapshots ? await detectTablePages(pdfPath, candidateSnapshotPages) : new Set();
  const uncappedVisualSnapshotPages = options.visualSnapshots
    ? [...new Set(questions.filter((question) => questionNeedsVisualSnapshot(question, tablePages)).map((question) => question.page_number).filter(Boolean))]
    : [];
  const visualSnapshotPages = uncappedVisualSnapshotPages.slice(0, options.visualSnapshotMaxPerPdf);
  const snapshotAssets = options.visualSnapshots
    ? await extractPdfPageSnapshots(
      pdfPath,
      jsonPath,
      visualSnapshotPages,
      options.visualSnapshotWidth,
      options.writeAssetPngs
    )
    : [];
  const questionsWithSnapshots = attachPageSnapshotsToQuestions(questions, snapshotAssets, tablePages);
  const allImages = [...images, ...snapshotAssets];

  return {
    source: {
      name: 'TecConcursos',
      type: 'user_export',
      file_path: path.resolve(pdfPath),
      file_name: path.basename(pdfPath),
      question_range: range,
    },
    extracted_at: new Date().toISOString(),
    stats: {
      question_count: questions.length,
      answer_key_count: answerKey.size,
      image_count: allImages.length,
      visual_snapshot_count: snapshotAssets.length,
      visual_snapshot_candidate_count: uncappedVisualSnapshotPages.length,
      visual_snapshot_skipped_count: Math.max(uncappedVisualSnapshotPages.length - visualSnapshotPages.length, 0),
      warning_count: warnings.length + questionsWithSnapshots.reduce((total, question) => total + question.parse_warnings.length, 0),
    },
    assets: {
      images: allImages,
    },
    parse_warnings: [
      ...warnings,
      ...(blocks.length === 0 ? ['Nenhuma questao identificada por URL do TecConcursos.'] : []),
    ],
    questions: questionsWithSnapshots,
  };
}

async function listPdfFiles(inputPath) {
  const info = await stat(inputPath);

  if (info.isFile()) {
    if (path.extname(inputPath).toLowerCase() !== '.pdf') {
      throw new Error(`Arquivo de entrada nao e PDF: ${inputPath}`);
    }

    return [inputPath];
  }

  if (!info.isDirectory()) {
    throw new Error(`Entrada nao e arquivo nem diretorio: ${inputPath}`);
  }

  const results = [];
  const entries = await readdir(inputPath, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = path.join(inputPath, entry.name);

    if (entry.isDirectory()) {
      results.push(...await listPdfFiles(entryPath));
    } else if (entry.isFile() && path.extname(entry.name).toLowerCase() === '.pdf') {
      results.push(entryPath);
    }
  }

  return results.sort((a, b) => a.localeCompare(b));
}

function outputPathFor(inputRoot, outputArg, pdfPath, isBatch, multiInput) {
  if (!isBatch && !multiInput) {
    return outputArg
      ? path.resolve(outputArg)
      : path.resolve(path.dirname(pdfPath), `${path.basename(pdfPath, path.extname(pdfPath))}.questions.json`);
  }

  const outputRoot = outputArg ? path.resolve(outputArg) : path.resolve(inputRoot);
  const relative = multiInput
    ? path.join(path.basename(path.resolve(inputRoot)), path.relative(path.resolve(inputRoot), path.resolve(pdfPath)))
    : path.relative(path.resolve(inputRoot), path.resolve(pdfPath));
  return path.join(outputRoot, `${relative.slice(0, -path.extname(relative).length)}.questions.json`);
}

function subjectLabelFor(inputRoot, pdfPath) {
  const relative = path.relative(path.resolve(inputRoot), path.resolve(pdfPath));
  const parts = relative.split(path.sep).filter(Boolean);

  if (parts.length <= 1) {
    return path.basename(path.dirname(pdfPath));
  }

  return parts[0];
}

async function writeJson(filePath, data, pretty) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const json = JSON.stringify(data, null, pretty ? 2 : 0);
  await writeFile(filePath, `${json}\n`, 'utf8');
}

async function existingJsonLooksComplete(filePath) {
  try {
    const content = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(content);
    return Boolean(
      parsed?.source?.file_name
      && parsed?.stats
      && Number.isInteger(parsed.stats.question_count)
      && Array.isArray(parsed.questions)
      && parsed.questions.length === parsed.stats.question_count
      && parsed.assets
      && Array.isArray(parsed.assets.images),
    );
  } catch {
    return false;
  }
}

async function readExistingJsonResult(inputRoot, pdfPath, jsonPath) {
  const content = await readFile(jsonPath, 'utf8');
  const parsed = JSON.parse(content);

  return {
    inputRoot,
    pdfPath: path.resolve(pdfPath),
    jsonPath,
    questions: parsed.stats?.question_count ?? parsed.questions?.length ?? 0,
    images: parsed.stats?.image_count ?? parsed.assets?.images?.length ?? 0,
    warnings: parsed.stats?.warning_count ?? 0,
    skipped: true,
  };
}

async function readJsonIfExists(filePath, fallback) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function newRunId() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function statusKeyFor(pdfPath) {
  return path.resolve(pdfPath);
}

async function loadHistory(historyPath) {
  const history = await readJsonIfExists(historyPath, null);

  if (history?.schema_version === 1 && history.files && history.runs) {
    return history;
  }

  return {
    schema_version: 1,
    updated_at: null,
    runs: [],
    files: {},
  };
}

async function saveHistory(historyPath, history, pretty) {
  history.updated_at = new Date().toISOString();
  await writeJson(historyPath, history, pretty);
}

function upsertHistoryFile(history, entry) {
  history.files[statusKeyFor(entry.pdfPath)] = {
    ...(history.files[statusKeyFor(entry.pdfPath)] ?? {}),
    ...entry,
    updated_at: new Date().toISOString(),
  };
}

function historyRetrySet(history) {
  return new Set(Object.entries(history.files)
    .filter(([, entry]) => entry.status === 'error' || entry.status === 'image_fallback')
    .map(([pdfPath]) => path.resolve(pdfPath)));
}

async function planRetrySet(planPath, inputRoots) {
  const plan = await readJsonIfExists(planPath, null);
  const files = Array.isArray(plan?.redownload_files) ? plan.redownload_files : [];
  const roots = inputRoots.map((inputRoot) => path.resolve(inputRoot));
  const retrySet = new Set();

  for (const file of files) {
    if (file?.pdf) {
      retrySet.add(path.resolve(file.pdf));
      continue;
    }

    if (!file?.rel) continue;
    for (const inputRoot of roots) {
      retrySet.add(path.resolve(inputRoot, file.rel));
    }
  }

  return retrySet;
}

function runWorker(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (error) => {
      resolve({ code: 1, stdout, stderr: `${stderr}\n${error.stack ?? error.message}`.trim() });
    });

    child.on('close', (code, signal) => {
      resolve({ code: code ?? 1, signal, stdout, stderr });
    });
  });
}

async function runParsePdfWorker(pdfPath, jsonPath, args, extractImages) {
  const scriptPath = fileURLToPath(import.meta.url);
  const workerArgs = [
    scriptPath,
    '--worker',
    '--input',
    path.resolve(pdfPath),
    '--output',
    path.resolve(jsonPath),
    '--image-threshold',
    String(args.imageThreshold),
  ];

  if (!extractImages) workerArgs.push('--no-images');
  if (!args.visualSnapshots) workerArgs.push('--no-visual-snapshots');
  workerArgs.push('--visual-snapshot-width', String(args.visualSnapshotWidth));
  workerArgs.push('--visual-snapshot-max-per-pdf', String(args.visualSnapshotMaxPerPdf));
  if (args.writeAssetPngs) workerArgs.push('--write-asset-pngs');
  if (!args.pretty) workerArgs.push('--compact');

  return runWorker(workerArgs);
}

async function addFallbackWarningToJson(jsonPath, warning, pretty, details = null) {
  const content = await readFile(jsonPath, 'utf8');
  const parsed = JSON.parse(content);
  parsed.parse_warnings = Array.isArray(parsed.parse_warnings) ? parsed.parse_warnings : [];
  parsed.parse_warnings.push(warning);
  parsed.stats = parsed.stats ?? {};
  parsed.stats.warning_count = (parsed.stats.warning_count ?? 0) + 1;
  parsed.stats.image_fallback = true;
  if (details) {
    parsed.stats.image_fallback_error = {
      exit_code: details.code ?? null,
      signal: details.signal ?? null,
      stderr_excerpt: details.stderr?.trim()?.slice(0, 1000) || null,
      stdout_excerpt: details.stdout?.trim()?.slice(0, 1000) || null,
    };
  }
  await writeJson(jsonPath, parsed, pretty);
}

async function parsePdfFileInWorker(pdfPath, jsonPath, args) {
  let result = await runParsePdfWorker(pdfPath, jsonPath, args, args.extractImages);
  let usedImageFallback = false;
  let imageFailureResult = null;

  if (args.extractImages && !await existingJsonLooksComplete(jsonPath)) {
    usedImageFallback = true;
    imageFailureResult = result;
    result = await runParsePdfWorker(pdfPath, jsonPath, args, false);
  }

  const jsonComplete = await existingJsonLooksComplete(jsonPath);

  if (!jsonComplete) {
    const details = [
      `worker finalizou sem gerar JSON valido`,
      `exitCode=${result.code}`,
      result.signal ? `signal=${result.signal}` : null,
      result.stderr?.trim() ? `stderr=${result.stderr.trim()}` : null,
      result.stdout?.trim() ? `stdout=${result.stdout.trim()}` : null,
    ].filter(Boolean).join('; ');
    throw new Error(details);
  }

  if (usedImageFallback) {
    await addFallbackWarningToJson(
      jsonPath,
      'Extracao de imagens falhou neste PDF; questoes foram extraidas sem imagens por fallback automatico.',
      args.pretty,
      imageFailureResult,
    );
  }

  const parsedResult = await readExistingJsonResult(path.dirname(pdfPath), pdfPath, jsonPath);
  return {
    ...parsedResult,
    skipped: false,
    imageFallback: usedImageFallback,
  };
}

function groupJobsBySubject(jobs) {
  const groups = [];
  const groupByKey = new Map();

  for (const job of jobs) {
    const subject = subjectLabelFor(job.inputRoot, job.pdfPath);
    const key = `${job.inputRoot}::${subject}`;

    if (!groupByKey.has(key)) {
      const group = {
        inputRoot: job.inputRoot,
        subject,
        jobs: [],
      };
      groupByKey.set(key, group);
      groups.push(group);
    }

    groupByKey.get(key).jobs.push(job);
  }

  return groups;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (args.worker) {
    if (args.inputs.length !== 1 || !args.output) {
      throw new Error('--worker exige exatamente um --input PDF e um --output JSON.');
    }

    const pdfPath = path.resolve(args.inputs[0]);
    const jsonPath = path.resolve(args.output);
    const parsed = await parsePdfFile(pdfPath, jsonPath, {
      extractImages: args.extractImages,
      imageThreshold: args.imageThreshold,
      visualSnapshots: args.visualSnapshots,
      visualSnapshotWidth: args.visualSnapshotWidth,
      visualSnapshotMaxPerPdf: args.visualSnapshotMaxPerPdf,
    });
    await writeJson(jsonPath, parsed, args.pretty);
    return;
  }

  const usingDefaultInputs = args.inputs.length === 0;

  if (usingDefaultInputs) {
    args.inputs.push(...DEFAULT_INPUTS);
  }

  if (!args.output && (usingDefaultInputs || args.inputs.length > 1)) {
    args.output = DEFAULT_OUTPUT;
  }

  if (args.imageThreshold !== null && (!Number.isInteger(args.imageThreshold) || args.imageThreshold < 0)) {
    throw new Error('--image-threshold deve ser um inteiro positivo ou zero.');
  }

  if (!Number.isInteger(args.visualSnapshotWidth) || args.visualSnapshotWidth < 320) {
    throw new Error('--visual-snapshot-width deve ser um inteiro de pelo menos 320.');
  }

  if (!Number.isInteger(args.visualSnapshotMaxPerPdf) || args.visualSnapshotMaxPerPdf < 0) {
    throw new Error('--visual-snapshot-max-per-pdf deve ser um inteiro maior ou igual a zero.');
  }

  const jobs = [];
  const multiInput = args.inputs.length > 1;

  for (const input of args.inputs) {
    const inputRoot = path.resolve(input);
    const inputInfo = await stat(inputRoot);
    const isBatch = inputInfo.isDirectory();
    const pdfFiles = await listPdfFiles(inputRoot);
    console.log(`Entrada: ${inputRoot} (${pdfFiles.length} PDFs)`);

    for (const pdfPath of pdfFiles) {
      jobs.push({
        inputRoot,
        isBatch,
        pdfPath,
      });
    }
  }

  const outputRoot = (!multiInput && jobs.length === 1 && !jobs[0].isBatch && args.output)
    ? path.dirname(path.resolve(args.output))
    : path.resolve(args.output ?? jobs[0]?.inputRoot ?? DEFAULT_OUTPUT);
  const progressPath = path.join(outputRoot, '_progress.json');
  const historyPath = path.join(outputRoot, '_history.json');
  const history = await loadHistory(historyPath);
  const runId = newRunId();
  const retrySet = new Set();

  if (args.retryErrors) {
    for (const pdfPath of historyRetrySet(history)) retrySet.add(pdfPath);
  }

  if (args.retryPlan) {
    for (const pdfPath of await planRetrySet(path.join(outputRoot, '_redownload-plan.json'), args.inputs)) {
      retrySet.add(pdfPath);
    }
  }

  if (args.retryErrors || args.retryPlan) {
    const beforeCount = jobs.length;
    jobs.splice(0, jobs.length, ...jobs.filter((job) => retrySet.has(path.resolve(job.pdfPath))));
    const sources = [
      args.retryErrors ? 'historico' : null,
      args.retryPlan ? '_redownload-plan.json' : null,
    ].filter(Boolean).join(' + ');
    console.log(`Retry: ${jobs.length} PDFs selecionados a partir de ${sources} (${beforeCount} candidatos).`);
  }

  if (args.limit !== null) {
    if (!Number.isInteger(args.limit) || args.limit < 1) {
      throw new Error('--limit deve ser um inteiro positivo.');
    }

    jobs.splice(args.limit);
  }

  const results = [];
  const errors = [];
  const subjectGroups = groupJobsBySubject(jobs);
  let processedPdfCount = 0;
  const run = {
    id: runId,
    started_at: new Date().toISOString(),
    finished_at: null,
    inputs: args.inputs.map((input) => path.resolve(input)),
    output: outputRoot,
    total_file_count: jobs.length,
    processed_count: 0,
    skipped_count: 0,
    ok_count: 0,
    image_fallback_count: 0,
    error_count: 0,
    last_pdf: null,
    status: 'running',
  };
  history.runs.push(run);
  await saveHistory(historyPath, history, args.pretty);
  console.log(`Processando ${jobs.length} PDFs em ${subjectGroups.length} materias.`);

  for (let groupIndex = 0; groupIndex < subjectGroups.length; groupIndex += 1) {
    const group = subjectGroups[groupIndex];
    const subjectStartResultCount = results.length;
    console.log(`\nMateria [${groupIndex + 1}/${subjectGroups.length}]: ${group.subject} (${group.jobs.length} PDFs)`);

    for (let subjectJobIndex = 0; subjectJobIndex < group.jobs.length; subjectJobIndex += 1) {
      const job = group.jobs[subjectJobIndex];
      const jsonPath = outputPathFor(job.inputRoot, args.output, job.pdfPath, job.isBatch, multiInput);
      processedPdfCount += 1;

      try {
        if (args.resume && !args.force && await existingJsonLooksComplete(jsonPath)) {
          const skippedResult = await readExistingJsonResult(job.inputRoot, job.pdfPath, jsonPath);
          results.push(skippedResult);
          run.skipped_count += 1;
          upsertHistoryFile(history, {
            run_id: runId,
            status: 'skipped',
            inputRoot: job.inputRoot,
            pdfPath: path.resolve(job.pdfPath),
            jsonPath,
            subject: group.subject,
            questions: skippedResult.questions,
            images: skippedResult.images,
            warnings: skippedResult.warnings,
            message: 'JSON completo ja existia; pulado por --resume.',
          });
          console.log(`SKIP [${processedPdfCount}/${jobs.length}] [${subjectJobIndex + 1}/${group.jobs.length} na materia] ${path.relative(process.cwd(), jsonPath)} ja existe (${skippedResult.questions} questoes, ${skippedResult.images} imagens, ${skippedResult.warnings} avisos)`);
        } else {
          const parsedResult = await parsePdfFileInWorker(job.pdfPath, jsonPath, args);
          results.push({
            ...parsedResult,
            inputRoot: job.inputRoot,
          });
          if (parsedResult.imageFallback) {
            run.image_fallback_count += 1;
          } else {
            run.ok_count += 1;
          }
          upsertHistoryFile(history, {
            run_id: runId,
            status: parsedResult.imageFallback ? 'image_fallback' : 'ok',
            inputRoot: job.inputRoot,
            pdfPath: path.resolve(job.pdfPath),
            jsonPath,
            subject: group.subject,
            questions: parsedResult.questions,
            images: parsedResult.images,
            warnings: parsedResult.warnings,
            message: parsedResult.imageFallback
              ? 'Extracao de imagens falhou; questoes salvas sem imagens por fallback automatico.'
              : null,
          });
          console.log(`OK [${processedPdfCount}/${jobs.length}] [${subjectJobIndex + 1}/${group.jobs.length} na materia] ${path.relative(process.cwd(), job.pdfPath)} -> ${path.relative(process.cwd(), jsonPath)} (${parsedResult.questions} questoes, ${parsedResult.images} imagens, ${parsedResult.warnings} avisos)`);
        }
      } catch (error) {
        const errorEntry = {
          inputRoot: job.inputRoot,
          pdfPath: path.resolve(job.pdfPath),
          jsonPath,
          subject: group.subject,
          message: error.message,
          stack: error.stack,
        };
        errors.push(errorEntry);
        run.error_count += 1;
        upsertHistoryFile(history, {
          run_id: runId,
          status: 'error',
          inputRoot: job.inputRoot,
          pdfPath: path.resolve(job.pdfPath),
          jsonPath,
          subject: group.subject,
          questions: 0,
          images: 0,
          warnings: 0,
          message: error.message,
          stack: error.stack,
        });
        console.log(`ERRO [${processedPdfCount}/${jobs.length}] ${path.relative(process.cwd(), job.pdfPath)}: ${error.message}`);

        await writeJson(progressPath, {
          inputs: args.inputs.map((input) => path.resolve(input)),
          output: outputRoot,
          updated_at: new Date().toISOString(),
          total_file_count: jobs.length,
          processed_or_skipped_count: results.length,
          error_count: errors.length,
          last_error: errorEntry,
          errors,
        }, args.pretty);

        if (!args.continueOnError) {
          run.processed_count = results.length + errors.length;
          run.last_pdf = path.resolve(job.pdfPath);
          run.status = 'failed';
          run.finished_at = new Date().toISOString();
          await saveHistory(historyPath, history, args.pretty);
          throw error;
        }
      }

      run.processed_count = results.length + errors.length;
      run.last_pdf = path.resolve(job.pdfPath);
      await writeJson(progressPath, {
        run_id: runId,
        inputs: args.inputs.map((input) => path.resolve(input)),
        output: outputRoot,
        updated_at: new Date().toISOString(),
        total_file_count: jobs.length,
        processed_or_skipped_count: results.length,
        error_count: errors.length,
        current_subject: group.subject,
        current_pdf_index: processedPdfCount,
        remaining_count: jobs.length - processedPdfCount,
        ok_count: run.ok_count,
        image_fallback_count: run.image_fallback_count,
        skipped_count: run.skipped_count,
        errors,
      }, args.pretty);
      await saveHistory(historyPath, history, args.pretty);
    }

    const subjectResults = results.slice(subjectStartResultCount);
    console.log(`Fim da materia ${group.subject}: ${subjectResults.length} PDFs, ${subjectResults.reduce((total, result) => total + result.questions, 0)} questoes, ${subjectResults.reduce((total, result) => total + result.images, 0)} imagens, ${subjectResults.reduce((total, result) => total + result.warnings, 0)} avisos, ${subjectResults.filter((result) => result.skipped).length} pulados por resume.`);
  }

  if (jobs.some((job) => job.isBatch) || multiInput) {
    const summaryPath = path.join(outputRoot, '_summary.json');
    await writeJson(summaryPath, {
      inputs: args.inputs.map((input) => path.resolve(input)),
      output: outputRoot,
      extracted_at: new Date().toISOString(),
      file_count: results.length,
      question_count: results.reduce((total, result) => total + result.questions, 0),
      image_count: results.reduce((total, result) => total + result.images, 0),
      warning_count: results.reduce((total, result) => total + result.warnings, 0),
      skipped_count: results.filter((result) => result.skipped).length,
      error_count: errors.length,
      errors,
      files: results,
    }, args.pretty);
    console.log(`Resumo: ${summaryPath}`);
  }

  run.processed_count = results.length + errors.length;
  run.finished_at = new Date().toISOString();
  run.status = errors.length > 0 ? 'completed_with_errors' : 'completed';
  await saveHistory(historyPath, history, args.pretty);

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack ?? error.message);
    process.exit(1);
  });
}






