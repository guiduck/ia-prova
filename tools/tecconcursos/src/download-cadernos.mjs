#!/usr/bin/env node
import { access, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PDFParse } from "pdf-parse";

const DEFAULT_CONFIG = "config.local.json";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const selectors = {
  destinationLabel: "Pasta de destino",
  notebookNameLabel: "Nome do caderno",
  maxQuestionsLabel: "Quantidade",
  printStartLabel: "A partir da quest",
  foundQuestionsText: /([\d.]+)\s+quest\S+\s+encontrad[ao]s?/i,
  notebookTotalText: /Quest\S+\s+1\s+de\s+([\d.]+)/i,
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseCli() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      config: { type: "string", short: "c", default: DEFAULT_CONFIG },
      "only-create": { type: "boolean", default: false },
      "only-print": { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "target-path": { type: "string" },
      "min-pdf-bytes": { type: "string", default: "1024" },
      "validate-pdf-content": { type: "boolean", default: false },
    },
  });

  const command = positionals[0] ?? "download";
  if (!["plan", "download", "check"].includes(command)) {
    throw new Error(`Comando desconhecido: ${command}. Use "plan", "download" ou "check".`);
  }
  return { ...values, command };
}

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function fileSize(filePath) {
  try {
    return (await stat(filePath)).size;
  } catch {
    return 0;
  }
}

async function readJson(filePath, fallback = null) {
  if (!(await exists(filePath))) return fallback;
  const raw = await readFile(filePath, "utf8");
  const normalized = raw.replace(/^\uFEFF/, "").trim();
  if (!normalized) return fallback;
  return JSON.parse(normalized);
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  if (await exists(filePath)) {
    const current = await readFile(filePath, "utf8").catch(() => "");
    if (current.trim()) await writeFile(`${filePath}.bak`, current, "utf8").catch(() => {});
  }

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await copyFile(tmpPath, filePath);
  await rm(tmpPath, { force: true }).catch(() => {});
}

function resolveFromToolDir(toolDir, targetPath) {
  return path.resolve(toolDir, targetPath);
}

function repairMojibake(value) {
  const text = String(value ?? "").replace(/\uFFFD0tica/g, "\u00C9tica");
  if (!/[\u00C3\u00C2]/.test(text)) return text;
  try {
    return Buffer.from(text, "latin1").toString("utf8").replace(/\uFFFD0tica/g, "\u00C9tica");
  } catch {
    return text;
  }
}

function normalizeText(value) {
  return repairMojibake(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeRawText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizedTextVariants(value) {
  return Array.from(new Set([normalizeRawText(value), normalizeText(value)]));
}

function slugify(value) {
  return repairMojibake(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function subjectPathKey(subjectPath = []) {
  return JSON.stringify(subjectPath.map((part) => normalizeText(part)));
}

function sameSubjectPath(a = [], b = []) {
  return subjectPathKey(a) === subjectPathKey(b);
}

function configuredSubjectPath(value) {
  if (Array.isArray(value)) return value.map((part) => repairMojibake(part));
  if (typeof value === "string") return [repairMojibake(value)];
  return [];
}

function shouldForceSplitNotebook(config, notebook) {
  return (config.forceSplitSubjectPaths ?? []).some((subjectPath) =>
    sameSubjectPath(configuredSubjectPath(subjectPath), notebook.subjectPath ?? [notebook.name])
  );
}

function forceSampleConfig(config, notebook) {
  return (config.forceSampleSubjectPaths ?? []).find((item) =>
    sameSubjectPath(configuredSubjectPath(item?.subjectPath ?? item), notebook.subjectPath ?? [notebook.name])
  );
}

function shouldForceSampleNotebook(config, notebook) {
  return Boolean(forceSampleConfig(config, notebook));
}

function forcedSampleLimit(config, notebook) {
  const sampleConfig = forceSampleConfig(config, notebook);
  return Number(sampleConfig?.limit ?? config.maxQuestionsPerNotebook);
}

function questionCountTolerance(config) {
  return Number(config.questionCountTolerance ?? 0);
}

function questionCountDriftAbsoluteTolerance(config) {
  return Number(config.questionCountDriftAbsoluteTolerance ?? 50);
}

function questionCountDriftRelativeTolerance(config) {
  return Number(config.questionCountDriftRelativeTolerance ?? 0.02);
}

function pdfQuestionUrlMinRatio(config) {
  return Number(config.pdfQuestionUrlMinRatio ?? 1);
}

function pdfQuestionUrlMinCount(expectedQuestionCount, config) {
  const expected = Number(expectedQuestionCount);
  if (!Number.isFinite(expected) || expected <= 0) return null;
  return Math.max(1, Math.ceil(expected * pdfQuestionUrlMinRatio(config)));
}

function shouldValidateExistingPdfContent(config) {
  return config.validateExistingPdfContent !== false;
}

function shouldAllowSplitPrintRanges(config) {
  return config.allowSplitPrintRanges === true;
}

function expectedPlatformQuestionCount(notebook) {
  const expected = Number(notebook.planQuestionCount ?? notebook.questionCount);
  return Number.isFinite(expected) && expected > 0 ? expected : null;
}

function assertQuestionCountMatches(actual, expected, config, context) {
  if (expected === null || expected === undefined) return { checked: false };
  const normalizedActual = Number(actual);
  const normalizedExpected = Number(expected);
  if (!Number.isFinite(normalizedActual) || !Number.isFinite(normalizedExpected)) return { checked: false };
  const delta = normalizedActual - normalizedExpected;
  const absoluteDelta = Math.abs(delta);
  const exactTolerance = questionCountTolerance(config);
  if (absoluteDelta <= exactTolerance) {
    return { checked: true, matched: true, driftAccepted: false, actual: normalizedActual, expected: normalizedExpected, delta };
  }

  const absoluteDriftTolerance = questionCountDriftAbsoluteTolerance(config);
  const relativeDriftTolerance = questionCountDriftRelativeTolerance(config);
  const allowedDrift = Math.max(absoluteDriftTolerance, Math.ceil(normalizedExpected * relativeDriftTolerance));
  if (absoluteDelta <= allowedDrift) {
    return {
      checked: true,
      matched: false,
      driftAccepted: true,
      actual: normalizedActual,
      expected: normalizedExpected,
      delta,
      allowedDrift,
    };
  }

  throw new Error(
    `Contagem divergente em ${context}: TecConcursos retornou ${normalizedActual}, mas o plano esperava ${normalizedExpected} (delta ${delta}, tolerancia ${allowedDrift}). Rode npm run plan de novo antes do download.`
  );
}

function notebookKey(notebook) {
  return slugify(notebook.name);
}

function buildChildNotebook(parent, childTopic) {
  const child = repairMojibake(childTopic).replace(/\s+/g, " ").trim();
  return {
    name: `${repairMojibake(parent.name)} - ${child}`,
    subjectPath: [...(parent.subjectPath ?? []), child],
    removeAnuladas: parent.removeAnuladas !== false,
    autoPlanned: true,
    parentNotebook: parent.name,
  };
}

function dedupeMisnestedNotebookTargets(notebooks) {
  const targets = notebooks.map(normalizeNotebook);
  const byShorterPath = new Map();
  for (const target of targets) {
    const subjectPath = target.subjectPath ?? [target.name];
    if (subjectPath.length < 2) continue;
    byShorterPath.set(subjectPathKey(subjectPath), target);
  }

  return targets.filter((target) => {
    const subjectPath = target.subjectPath ?? [target.name];
    if (subjectPath.length < 3) return true;
    const last = subjectPath.at(-1);

    for (let index = subjectPath.length - 2; index > 0; index -= 1) {
      const candidatePath = [...subjectPath.slice(0, index), last];
      const shorter = byShorterPath.get(subjectPathKey(candidatePath));
      if (!shorter) continue;

      const targetCount = Number(target.questionCount ?? target.planQuestionCount);
      const shorterCount = Number(shorter.questionCount ?? shorter.planQuestionCount);
      const countsMatch =
        Number.isFinite(targetCount) &&
        Number.isFinite(shorterCount) &&
        Math.abs(targetCount - shorterCount) <= Math.max(1, Math.ceil(shorterCount * 0.01));
      if (countsMatch) return false;
    }

    return true;
  });
}

function expectedRanges(total, batchSize) {
  const ranges = [];
  for (let start = 1; start <= total; start += batchSize) {
    ranges.push({ start, end: Math.min(total, start + batchSize - 1) });
  }
  return ranges;
}

function rangeQuestionCount(range) {
  return range.end - range.start + 1;
}

function splitRange(range) {
  if (range.start >= range.end) return [];
  const midpoint = Math.floor((range.start + range.end) / 2);
  return [
    { start: range.start, end: midpoint },
    { start: midpoint + 1, end: range.end },
  ];
}

function mergeCoverageIntervals(intervals) {
  const sorted = intervals
    .filter((range) => Number.isFinite(range.start) && Number.isFinite(range.end) && range.start <= range.end)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range.start <= last.end + 1) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ start: range.start, end: range.end });
    }
  }
  return merged;
}

function missingRangesFromCoverage(total, coveredIntervals, batchSize) {
  const missing = [];
  const covered = mergeCoverageIntervals(coveredIntervals);
  let cursor = 1;
  for (const range of covered) {
    if (cursor < range.start) {
      missing.push(...expectedRanges(range.start - cursor, batchSize).map((item) => ({
        start: cursor + item.start - 1,
        end: cursor + item.end - 1,
      })));
    }
    cursor = Math.max(cursor, range.end + 1);
  }
  if (cursor <= total) {
    missing.push(...expectedRanges(total - cursor + 1, batchSize).map((item) => ({
      start: cursor + item.start - 1,
      end: cursor + item.end - 1,
    })));
  }
  return missing;
}

function expectedFileName(name, start, end) {
  return `${slugify(name)}_${String(start).padStart(5, "0")}-${String(end).padStart(5, "0")}.pdf`;
}

function notebookDirForEntry(outputDir, entry) {
  const pathParts = (entry.subjectPath ?? []).map((part) => slugify(part)).filter(Boolean);
  return pathParts.length > 1 ? path.join(outputDir, ...pathParts) : path.join(outputDir, slugify(entry.name));
}

function parsePtNumber(value) {
  return Number(String(value).replace(/\./g, "").replace(/[^\d]/g, ""));
}

function isSuspiciousGlobalCount(count) {
  return typeof count === "number" && count >= 1_000_000;
}

function humanVerificationError(recorded = false) {
  const error = new Error("TecConcursos pediu verificacao humana. Resolva no navegador e rode o comando de novo.");
  error.humanVerificationRecorded = recorded;
  return error;
}

function printableIncompleteError(message, metrics = {}) {
  const error = new Error(message);
  error.printableIncomplete = true;
  Object.assign(error, metrics);
  return error;
}

function isBrowserClosedError(error) {
  return /target page, context or browser has been closed|browser has been closed|page has been closed/i.test(
    error?.message ?? String(error)
  );
}

async function waitForOperator(message, timeoutMs = null) {
  const rl = readline.createInterface({ input, output });
  const controller = timeoutMs ? new AbortController() : null;
  const timer = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    await rl.question(`${message}\nPressione Enter para continuar... `, controller ? { signal: controller.signal } : undefined);
    return true;
  } catch (error) {
    if (error?.name === "AbortError") return false;
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    rl.close();
  }
}

async function waitForHumanVerification(page, forcePrompt = false) {
  const idleMs = 3 * 60 * 1000;
  let prompted = false;
  while (forcePrompt || (await isSecurityCheck(page))) {
    const continuedByOperator = await waitForOperator(
      "TecConcursos pediu verificacao humana. Resolva no navegador aberto.",
      idleMs
    );
    prompted = true;
    forcePrompt = false;
    if (!continuedByOperator) {
      console.log("\nSem Enter por 3 minutos; recarregando a pagina e tentando continuar automaticamente.");
    }
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
    await page.waitForLoadState("networkidle").catch(() => {});
    await wait(1000);
  }
  if (prompted) await wait(500);
}

async function dumpDebugState(page, outputDir, name) {
  const debugDir = path.join(outputDir, "_debug");
  await mkdir(debugDir, { recursive: true });
  const base = `${new Date().toISOString().replace(/[:.]/g, "-")}-${slugify(name)}`;
  const meta = {
    capturedAt: new Date().toISOString(),
    url: page.url(),
    title: await page.title().catch(() => null),
  };
  await page.screenshot({ path: path.join(debugDir, `${base}.png`), fullPage: true }).catch(() => {});
  await writeFile(path.join(debugDir, `${base}.meta.json`), JSON.stringify(meta, null, 2), "utf8");
  await writeFile(path.join(debugDir, `${base}.txt`), await page.locator("body").innerText().catch(() => ""), "utf8");
  const rows = await page
    .evaluate(() => {
      const normalize = (value) =>
        String(value)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom >= 0 &&
          rect.top <= window.innerHeight &&
          rect.right >= 0 &&
          rect.left <= window.innerWidth &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      };
      return Array.from(document.querySelectorAll(".jstree-anchor, a, span, button, label, div[role='button']"))
        .filter(visible)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const text = String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
          return {
            tag: el.tagName.toLowerCase(),
            className: el.className || "",
            text,
            normalized: normalize(text),
            top: Math.round(rect.top),
            left: Math.round(rect.left),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          };
        })
        .filter((row) => row.text && row.text.length <= 220)
        .sort((a, b) => a.top - b.top || a.left - b.left);
    })
    .catch(() => []);
  await writeFile(path.join(debugDir, `${base}.rows.json`), JSON.stringify(rows, null, 2), "utf8");
}

async function clickDomText(page, targetText, { exact = false, treeClick = "toggle" } = {}) {
  const point = await page.evaluate(
    ({ target, exact, treeClick }) => {
      const normalize = (value) =>
        String(value)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();

      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom >= 0 &&
          rect.top <= window.innerHeight &&
          rect.right >= 0 &&
          rect.left <= window.innerWidth &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      };
      const normalizedTarget = normalize(target);
      const candidates = Array.from(document.querySelectorAll("span, a, button, div[role='button'], li, label, div"))
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const text = normalize(el.textContent ?? "");
          return {
            el,
            text,
            area: rect.width * rect.height,
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          };
        })
        .filter(({ el, text }) => {
          if (!visible(el)) return false;
          return exact ? text === normalizedTarget : text.includes(normalizedTarget);
        })
        .sort((a, b) => a.area - b.area);

      const source = candidates[0]?.el;
      if (!source) return false;
      source.scrollIntoView({ block: "center", inline: "nearest" });
      const rect = source.getBoundingClientRect();
      const className = String(source.className || "");
      const isTreeItem = className.includes("arvore-item") || className.includes("jstree");
      const x = isTreeItem && treeClick === "toggle" ? rect.left + Math.min(12, rect.width / 2) : rect.left + rect.width / 2;
      return { x, y: rect.top + rect.height / 2 };
    },
    { target: targetText, exact, treeClick }
  );
  if (!point) return false;
  await page.mouse.click(point.x, point.y);
  await wait(250);
  return true;
}

async function clickTreeItemText(page, targetText, { select = false } = {}) {
  const point = await page.evaluate(
    ({ target, select }) => {
      const normalize = (value) =>
        String(value)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();

      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom >= 0 &&
          rect.top <= window.innerHeight &&
          rect.right >= 0 &&
          rect.left <= window.innerWidth &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      };

      const normalizedTarget = normalize(target);
      const rows = Array.from(document.querySelectorAll(".arvore-item-icone-nome-wrap, .arvore-item-nome, .jstree-anchor"))
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const text = normalize(el.innerText || el.textContent || "");
          const className = String(el.className || "");
          return { el, rect, text, className, area: rect.width * rect.height };
        })
        .filter(({ el, rect, text, className, area }) => {
          if (!visible(el) || text !== normalizedTarget || area <= 0) return false;
          if (!className.includes("arvore-item") && !className.includes("jstree")) return false;
          if (text.includes("materia:") || text.includes("assunto:") || text.includes("opcoes:")) return false;
          return rect.left >= 250 && rect.left <= 850;
        })
        .sort((a, b) => {
          const aName = a.className.includes("arvore-item-nome") ? 0 : 1;
          const bName = b.className.includes("arvore-item-nome") ? 0 : 1;
          return aName - bName || a.rect.top - b.rect.top || a.rect.left - b.rect.left || a.area - b.area;
        });

      const source = rows[0];
      if (!source) return false;
      source.el.scrollIntoView({ block: "center", inline: "nearest" });
      const rect = source.el.getBoundingClientRect();
      return {
        x: select ? rect.left + rect.width / 2 : rect.left + Math.min(12, rect.width / 2),
        y: rect.top + rect.height / 2,
      };
    },
    { target: targetText, select }
  );

  if (!point) return false;
  await page.mouse.click(point.x, point.y);
  await wait(350);
  return true;
}

async function clickTreeChildItemText(page, parentText, targetText, { select = false } = {}) {
  const clicked = await page.evaluate(
    async ({ parent, target, select }) => {
      const normalize = (value) =>
        String(value)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();

      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom >= 0 &&
          rect.top <= window.innerHeight &&
          rect.right >= 0 &&
          rect.left <= window.innerWidth &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      };

      const rowSelector = ".arvore-item-icone-nome-wrap, .arvore-item-nome, .jstree-anchor";
      const rows = () =>
        Array.from(document.querySelectorAll(rowSelector))
          .map((el) => {
            const rect = el.getBoundingClientRect();
            const text = normalize(el.innerText || el.textContent || "");
            const className = String(el.className || "");
            return { el, rect, text, className, area: rect.width * rect.height };
          })
          .filter(({ el, rect, text, className, area }) => {
            if (!visible(el) || !text || area <= 0) return false;
            if (!className.includes("arvore-item") && !className.includes("jstree")) return false;
            if (text.includes("materia:") || text.includes("assunto:") || text.includes("opcoes:")) return false;
            return rect.left >= 250 && rect.left <= 850;
          })
          .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left || a.area - b.area);

      const findTreeScroller = () => {
        const firstRow = document.querySelector(rowSelector);
        const candidates = [];
        let current = firstRow?.parentElement;
        while (current) {
          candidates.push(current);
          current = current.parentElement;
        }
        candidates.push(...Array.from(document.querySelectorAll("div, section, ul")));
        return candidates.find((el) => {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          return (
            rect.width >= 250 &&
            rect.height >= 180 &&
            rect.left >= 250 &&
            rect.left <= 850 &&
            el.scrollHeight > el.clientHeight + 20 &&
            (style.overflowY === "auto" || style.overflowY === "scroll" || style.overflow === "auto" || style.overflow === "scroll")
          );
        });
      };

      const normalizedParent = normalize(parent);
      const normalizedTarget = normalize(target);
      const scroller = findTreeScroller();
      const maxAttempts = scroller ? 24 : 1;
      if (scroller) scroller.scrollTop = 0;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const currentRows = rows();
        const parentRow = currentRows
          .filter((row) => row.text === normalizedParent || row.text.includes(normalizedParent))
          .sort((a, b) => a.rect.left - b.rect.left || a.rect.top - b.rect.top || a.area - b.area)[0];
        const targetRow = parentRow
          ? currentRows.find(
              (row) =>
                row.text === normalizedTarget &&
                row.rect.top > parentRow.rect.top + 2 &&
                row.rect.left > parentRow.rect.left + 4 &&
                row.rect.left < parentRow.rect.left + 180
            )
          : currentRows.find((row) => row.text === normalizedTarget);

        if (targetRow) {
          targetRow.el.scrollIntoView({ block: "center", inline: "nearest" });
          const rect = targetRow.el.getBoundingClientRect();
          const x = select ? rect.left + rect.width / 2 : rect.left + Math.min(12, rect.width / 2);
          const y = rect.top + rect.height / 2;
          targetRow.el.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x, clientY: y }));
          targetRow.el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, clientX: x, clientY: y }));
          targetRow.el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: x, clientY: y }));
          targetRow.el.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y }));
          return true;
        }

        if (!scroller) break;
        const previousTop = scroller.scrollTop;
        scroller.scrollTop = previousTop + Math.max(120, scroller.clientHeight * 0.75);
        if (scroller.scrollTop === previousTop) break;
        await new Promise((resolve) => setTimeout(resolve, 120));
      }

      return false;
    },
    { parent: parentText, target: targetText, select }
  ).catch(() => false);

  if (clicked) await wait(500);
  return clicked;
}

async function searchSubjectByName(page, text) {
  if (await isSecurityCheck(page)) throw humanVerificationError(true);
  await closeSavedFiltersPanel(page);
  const searchToggle = page.getByText("Pesquisar por nome", { exact: false }).filter({ visible: true }).first();
  if (await searchToggle.count()) {
    await searchToggle.click({ timeout: 3_000 }).catch(async () => {
      await closeSavedFiltersPanel(page);
      await clickDomText(page, "Pesquisar por nome", { exact: false }).catch(() => {});
    });
    await wait(400);
  }

  const nameLabel = page.getByText("Nome:", { exact: false }).filter({ visible: true }).first();
  const inputLocator = (await nameLabel.count())
    ? nameLabel.locator("xpath=following::input[not(@type='radio') and not(@type='checkbox') and not(@type='range') and not(@type='hidden')][1]")
    : page
        .locator("input:visible:not([type='radio']):not([type='checkbox']):not([type='range']):not([type='hidden'])")
        .first();
  if (!(await inputLocator.count())) return;
  await inputLocator.fill("");
  await inputLocator.pressSequentially(repairMojibake(text), { delay: 15 });
  await inputLocator.press("Enter").catch(() => {});
  await wait(1500);
}

async function closeSavedFiltersPanel(page) {
  await page.keyboard.press("Escape").catch(() => {});
  await wait(150);

  const closed = await page.evaluate(() => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= 0 &&
        rect.top <= window.innerHeight &&
        rect.right >= 0 &&
        rect.left <= window.innerWidth &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };
    const normalize = (value) =>
      String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

    const overlay = document.querySelector(".overlay-back-menu-right");
    const body = normalize(document.body?.innerText || "");
    const hasSavedFiltersPanel = body.includes("filtros salvos") || Boolean(overlay);
    if (!hasSavedFiltersPanel) return 0;

    const closeButton = Array.from(document.querySelectorAll("a, button, span, div"))
      .filter(visible)
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          el,
          text: normalize(el.innerText || el.textContent || ""),
          className: String(el.className || "").toLowerCase(),
          top: rect.top,
          left: rect.left,
          area: rect.width * rect.height,
        };
      })
      .filter(({ text, className, top, left }) => {
        if (left < window.innerWidth * 0.72 || top > 180) return false;
        return text === "x" || text === "×" || text === "Ã—" || className.includes("close") || className.includes("fechar");
      })
      .sort((a, b) => a.area - b.area)[0]?.el;

    if (closeButton) {
      closeButton.click();
      return 1;
    }

    overlay.click();
    return 1;
  }).catch(() => 0);

  if (closed) await wait(500);
}

async function clearActiveFilters(page) {
  await closeSavedFiltersPanel(page);
  const activeFilterCount = await page.evaluate(() => {
    const text = String(document.body?.innerText || "");
    const match = text.match(/Filtros ativos:\s*(\d+)/i);
    return match ? Number(match[1]) : 0;
  }).catch(() => 0);

  if (!activeFilterCount) {
    await closeSavedFiltersPanel(page);
    return;
  }

  const clearedByHeader = await clickDomText(page, "Limpar todos", { exact: true }).catch(() => false);
  if (clearedByHeader) {
    await wait(700);
    await closeSavedFiltersPanel(page);
    return;
  }

  const removed = await page.evaluate(() => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= 0 &&
        rect.top <= window.innerHeight &&
        rect.right >= 0 &&
        rect.left <= window.innerWidth &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };

    const buttons = Array.from(document.querySelectorAll("a, button, span, div[role='button']"))
      .filter(visible)
      .filter((el) => {
        const text = String(el.innerText || el.textContent || "").trim();
        const rect = el.getBoundingClientRect();
        return (text === "×" || text === "x" || text === "X") && rect.left > window.innerWidth * 0.45;
      });

    for (const button of buttons.slice(0, 8)) button.click();
    return buttons.length;
  }).catch(() => 0);

  if (removed) await wait(700);
  await closeSavedFiltersPanel(page);
}

async function clickTreeText(page, text, { select = false } = {}) {
  if (await isSecurityCheck(page)) throw humanVerificationError(true);
  await closeSavedFiltersPanel(page);
  let clicked = await clickTreeItemText(page, text, { select });
  if (!clicked) {
    await searchSubjectByName(page, text);
    if (await isSecurityCheck(page)) throw humanVerificationError(true);
    clicked = await clickTreeItemText(page, text, { select });
  }
  if (!clicked) clicked = await clickDomText(page, text, { treeClick: select ? "label" : "toggle" });
  if (!clicked && (await isSecurityCheck(page))) throw humanVerificationError(true);
  if (!clicked) throw new Error(`Nao encontrei o item visivel da arvore: ${text}`);
}

async function selectFinalTreeText(page, text, notebook) {
  let selectedInParent = false;
  const parent = notebook.subjectPath?.at(-2);
  if (parent) {
    selectedInParent = await clickTreeChildItemText(page, parent, text, { select: true });
  }
  if (!selectedInParent) await clickTreeText(page, text, { select: true });
  await wait(700);
  if (await hasExpectedSubjectFilter(page, notebook)) return;

  await openSubjectFilterPanel(page);
  selectedInParent = false;
  if (parent) {
    selectedInParent = await clickTreeChildItemText(page, parent, text, { select: true });
  }
  if (!selectedInParent) await clickDomText(page, text, { treeClick: "label" });
  await wait(700);
  if (await hasExpectedSubjectFilter(page, notebook)) return;

  await openSubjectFilterPanel(page);
  await clickTreeText(page, text, { select: false }).catch(() => {});
  await wait(500);
  await clickTodoConteudoIfVisible(page, text);
  await wait(700);
  if (await hasExpectedSubjectFilter(page, notebook)) return;

  await openSubjectFilterPanel(page);
  await clickTreeText(page, text, { select: true });
  await wait(700);
}

async function clickTodoConteudoIfVisible(page, subjectName) {
  const point = await page.evaluate(({ targetSubject }) => {
    const normalize = (value) =>
      String(value)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= 0 &&
        rect.top <= window.innerHeight &&
        rect.right >= 0 &&
        rect.left <= window.innerWidth &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };

    const rowSelector = ".jstree-anchor, .jstree-node > a, a, span, button, label, div[role='button']";
    const candidates = Array.from(document.querySelectorAll(rowSelector))
      .map((el) => {
        const rect = el.getBoundingClientRect();
        const text = normalize(el.innerText || el.textContent || "");
        return { el, text, top: rect.top, left: rect.left, area: rect.width * rect.height };
      })
      .filter(({ el, text }) => visible(el) && text.includes("todo o conteudo") && text.includes(targetSubject))
      .sort((a, b) => a.area - b.area);

    let source = candidates[0]?.el;
    if (!source) {
      const rows = Array.from(document.querySelectorAll(rowSelector))
        .filter(visible)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const raw = String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
          return {
            el,
            text: normalize(raw),
            top: rect.top,
            left: rect.left,
            area: rect.width * rect.height,
          };
        })
        .filter(({ text, area }) => text && text.length <= 220 && area > 0)
        .sort((a, b) => a.top - b.top || a.left - b.left || a.area - b.area);

      const parent = rows
        .filter(({ text }) => text === targetSubject)
        .sort((a, b) => a.left - b.left || a.top - b.top || a.area - b.area)[0];
      const todo = parent
        ? rows.find(
            (row) =>
              row.top > parent.top + 2 &&
              row.left > parent.left + 4 &&
              row.left < parent.left + 120 &&
              row.text.includes("todo o conteudo")
          )
        : null;
      source = todo?.el;
    }
    if (!source) return false;
    source.scrollIntoView({ block: "center", inline: "nearest" });
    const rect = source.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    return { x, y: rect.top + rect.height / 2 };
  }, { targetSubject: normalizeText(subjectName) });

  if (!point) return false;
  await page.mouse.click(point.x, point.y);
  await wait(900);
  return true;
}

async function selectSubjectPath(page, config, subjectPath) {
  await page.goto(`${config.baseUrl}/questoes/filtrar`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  if (await isSecurityCheck(page)) {
    throw humanVerificationError();
  }
  await clearActiveFilters(page);

  for (const [index, part] of subjectPath.entries()) {
    if (index === subjectPath.length - 1) {
      await selectFinalTreeText(page, part, { name: part, subjectPath });
    } else {
      await clickTreeText(page, part);
      await wait(350);
    }
  }
}

async function hasSubjectFilter(page) {
  const bodyText = await page.locator("body").innerText({ timeout: 10_000 }).catch(() => "");
  for (const normalized of normalizedTextVariants(bodyText)) {
    const activeFilters = normalized.match(/filtros ativos:\s*(\d+)/);
    if (activeFilters && Number(activeFilters[1]) > 0) return true;
    if (
      normalized.includes("materia:") ||
      normalized.includes("assunto:") ||
      normalized.includes("sem classificacao:")
    ) {
      return true;
    }
  }
  return (
    /(Mat[eÃ©]ria|Matéria|Assunto|Sem Classifica[cç][aã]o):/i.test(bodyText) ||
    /Filtros ativos:\s*[1-9]/i.test(bodyText)
  );
}

async function hasExpectedSubjectFilter(page, notebook) {
  const bodyText = await page.locator("body").innerText({ timeout: 10_000 }).catch(() => "");
  if (!(await hasSubjectFilter(page))) return false;

  const last = normalizeText(notebook.subjectPath?.at(-1) ?? notebook.name);
  const root = normalizeText(notebook.subjectPath?.[0] ?? notebook.name);
  const isUnclassifiedNotebook = last === "questoes sem classificacao de assunto";
  return normalizedTextVariants(bodyText).some((normalized) => {
    const compact = normalized.replace(/:\s+/g, ":");
    if (isUnclassifiedNotebook) {
      return normalized.includes(`sem classificacao: ${root}`) || compact.includes(`sem classificacao:${root}`);
    }
    if ((notebook.subjectPath?.length ?? 0) > 1) {
      return (
        normalized.includes(`assunto: ${last}`) ||
        normalized.includes(`materia: ${last}`) ||
        compact.includes(`assunto:${last}`) ||
        compact.includes(`materia:${last}`)
      );
    }
    return (
      normalized.includes(`materia: ${root}`) ||
      normalized.includes(`assunto: ${root}`) ||
      compact.includes(`materia:${root}`) ||
      compact.includes(`assunto:${root}`) ||
      normalized.includes(root)
    );
  });
}

async function isPrintableQuestionPage(page) {
  const pageUrl = page.url();
  if (!pageUrl.includes("/questoes/cadernos/") || !pageUrl.includes("/imprimir")) return false;

  const bodyText = await page.locator("body").innerText({ timeout: 10_000 }).catch(() => "");
  const normalized = normalizeText(bodyText);
  if (!normalized.includes("tecconcursos")) return false;

  const hasQuestionUrl =
    normalized.includes("www.tecconcursos.com.br/questoes/") ||
    /tecconcursos\.com\.br\/questoes\/\d+/.test(normalized);
  const hasPrintableHeader = normalized.includes("ordenacao:") || normalized.includes("questoes para concursos");
  const hasQuestionNumber = /\b\d+\)/.test(bodyText) || /\bquestao\s+\d+/i.test(normalized);
  return hasQuestionUrl && (hasPrintableHeader || hasQuestionNumber);
}

async function isNotebookQuestionPage(page, bodyText = null) {
  const pageUrl = page.url();
  if (!pageUrl.includes("/questoes/cadernos/") || pageUrl.includes("/imprimir")) return false;
  const normalized = normalizeText(bodyText ?? (await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "")));
  return (
    normalized.includes("questao 1 de") &&
    (normalized.includes("materia:") || normalized.includes("assunto:"))
  );
}

async function isSecurityCheck(page) {
  if (await isPrintableQuestionPage(page)) return false;
  const bodyText = await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "");
  const normalized = normalizeText(bodyText);
  const pageUrl = page.url();
  const isNormalPrintablePage =
    pageUrl.includes("/imprimir") &&
    normalized.includes("tecconcursos") &&
    normalized.includes("ordenacao:") &&
    normalized.includes("www.tecconcursos.com.br/questoes/");
  const isNormalNotebookPage =
    pageUrl.includes("/questoes/cadernos/") &&
    normalized.includes("questao 1 de") &&
    (normalized.includes("materia:") || normalized.includes("assunto:"));
  if (isNormalPrintablePage || isNormalNotebookPage || (await isNotebookQuestionPage(page, bodyText))) return false;
  if (
    normalized.includes("confirm you are human") ||
    normalized.includes("security check") ||
    normalized.includes("verificacao de seguranca") ||
    normalized.includes("confirme que voce nao e um robo") ||
    normalized.includes("acesso ao site esta fora dos padroes") ||
    normalized.includes("para continuar utilizando o site clique no botao abaixo")
  ) {
    return true;
  }

  return page
    .evaluate(() => {
      const normalize = (value) =>
        String(value)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();
      const text = normalize(`${document.title ?? ""} ${document.body?.innerText ?? ""}`);
      const hasSecurityText =
        text.includes("verificacao de seguranca") ||
        text.includes("confirme que voce nao e um robo") ||
        text.includes("acesso ao site esta fora dos padroes") ||
        text.includes("para continuar utilizando o site clique no botao abaixo") ||
        text.includes("confirm you are human") ||
        text.includes("security check") ||
        text.includes("verificação de segurança") ||
        text.includes("confirme que você não é um robô") ||
        text.includes("acesso ao site está fora dos padrões") ||
        text.includes("im not a robot") ||
        text.includes("i'm not a robot");
      return hasSecurityText;
    })
    .catch(() => false);
}

async function getFoundQuestionsCount(page) {
  const text = await page.locator("body").innerText({ timeout: 10_000 });
  const match = text.match(selectors.foundQuestionsText);
  if (!match && /uma\s+quest\S+\s+encontrada/i.test(text)) return 1;
  return match ? parsePtNumber(match[1]) : null;
}

async function getSettledFoundQuestionsCount(page, timeoutMs = 15000) {
  const startedAt = Date.now();
  let lastCount = null;
  while (Date.now() - startedAt < timeoutMs) {
    const count = await getFoundQuestionsCount(page);
    lastCount = count;
    if (count !== null && !isSuspiciousGlobalCount(count)) return count;
    await wait(500);
  }
  return lastCount;
}

async function getNotebookTotal(page) {
  const text = await page.locator("body").innerText({ timeout: 10_000 });
  const match = text.match(selectors.notebookTotalText);
  return match ? parsePtNumber(match[1]) : null;
}

async function discoverVisibleChildTopics(page, parentName, knownTopLevelSubjects = []) {
  const normalizedParent = normalizeText(parentName);
  const topLevelSet = new Set(knownTopLevelSubjects.map((subject) => normalizeText(subject)));

  return page.evaluate(
    ({ normalizedParent, topLevelSubjects }) => {
      const topLevels = new Set(topLevelSubjects);
      const normalize = (value) =>
        String(value)
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();

      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom >= 0 &&
          rect.top <= window.innerHeight &&
          rect.right >= 0 &&
          rect.left <= window.innerWidth &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      };

      const rendered = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      };

      const cleanTreeText = (value) => String(value || "").replace(/\s+/g, " ").replace(/^[-–•\s]+/, "").trim();
      const validChildText = (text) => {
        const key = normalize(text);
        if (!text || text.length < 3 || text.length > 260) return false;
        if (key === normalizedParent) return false;
        if (key === "encontradas" || key.endsWith(" encontradas")) return false;
        if (key.includes("todo o conteudo")) return false;
        if (key.includes("questoes encontradas")) return false;
        if (key.includes("editar quantidades") || key.includes("calcular dificuldade")) return false;
        if (key.includes("gerar caderno") || key.includes("caderno de estudo")) return false;
        if (key.includes("pesquisar")) return false;
        if (key.startsWith("assuntos contendo") || key.startsWith("materias contendo")) return false;
        if (topLevels.has(key) && key !== normalizedParent) return false;
        return true;
      };

      const treeHeader = Array.from(document.querySelectorAll("span, div, h1, h2, h3"))
        .filter(visible)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          return { el, key: normalize(el.innerText || el.textContent || ""), rect, area: rect.width * rect.height };
        })
        .filter(({ key }) => key === "materias e assuntos")
        .sort((a, b) => a.area - b.area)[0];
      const treeBounds = treeHeader
        ? {
            left: treeHeader.rect.left - 40,
            right: treeHeader.rect.right + 120,
            top: treeHeader.rect.top - 20,
            bottom: treeHeader.rect.top + Math.max(2400, document.documentElement.clientHeight * 3),
          }
        : null;

      const visibleRows = Array.from(
        document.querySelectorAll(
          ".arvore-item-icone-nome-wrap, .arvore-item-nome, .jstree-anchor, .jstree-node > a, div[role='button']"
        )
      )
        .filter(rendered)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const raw = String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
          const text = cleanTreeText(raw);
          return {
            el,
            text,
            key: normalize(text),
            className: String(el.className || ""),
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            area: rect.width * rect.height,
          };
        })
        .filter(({ text, key, className, width, height, area }) => {
          if (!text || text.length < 3 || text.length > 260 || width <= 0 || height <= 0 || area <= 0) return false;
          if (className && !className.includes("arvore-item") && !className.includes("jstree")) return false;
          if (key.includes("filtros ativos") || key.includes("remover anuladas") || key.includes("remover desatualizadas")) {
            return false;
          }
          if (key.includes("materia:") || key.includes("assunto:") || key.includes("opcoes:")) return false;
          return true;
        })
        .filter(({ top, left }) => {
          if (!treeBounds) return true;
          return left >= treeBounds.left && left <= treeBounds.right && top >= treeBounds.top && top <= treeBounds.bottom;
        })
        .sort((a, b) => a.top - b.top || a.left - b.left || a.area - b.area);

      const visualParent = visibleRows
        .filter(({ key }) => key === normalizedParent)
        .sort((a, b) => a.left - b.left || a.top - b.top || a.area - b.area)[0];

      if (visualParent) {
        const result = [];
        const seen = new Set();
        let childLeft = null;

        for (const row of visibleRows) {
          if (row.top <= visualParent.top + 2) continue;
          if (row.left < visualParent.left - 80) continue;
          if (row.left > visualParent.left + 760) continue;
          if (!validChildText(row.text)) continue;
          if (row.left <= visualParent.left + 4) break;

          if (childLeft === null) childLeft = row.left;
          if (row.left < childLeft - 4) break;
          if (row.left > childLeft + 14) continue;
          if (seen.has(row.key)) continue;

          seen.add(row.key);
          result.push(row.text);
        }

        if (result.length > 0) return result;
        return [];
      }

      return [];

      const anchors = Array.from(document.querySelectorAll(".jstree-anchor, a, span, div[role='button']"))
        .filter(visible)
        .map((el) => ({ el, text: cleanTreeText(el.innerText || el.textContent), key: normalize(el.innerText || el.textContent) }))
        .filter(({ text }) => text && text.length <= 180);
      const parentAnchor = anchors
        .filter(({ key }) => key === normalizedParent)
        .map(({ el }) => el)
        .sort((a, b) => {
          const ar = a.getBoundingClientRect();
          const br = b.getBoundingClientRect();
          return ar.width * ar.height - br.width * br.height;
        })[0];
      const parentLi = parentAnchor?.closest("li");
      const directChildLis = parentLi ? Array.from(parentLi.querySelectorAll(":scope > ul > li")) : [];
      const structuredChildren = [];
      const structuredSeen = new Set();
      for (const li of directChildLis) {
        const label =
          li.querySelector(":scope > .jstree-anchor") ??
          li.querySelector(":scope > a") ??
          li.querySelector(":scope > span") ??
          li.querySelector(":scope > div[role='button']") ??
          li;
        const text = cleanTreeText(label.innerText || label.textContent);
        const key = normalize(text);
        if (!validChildText(text) || structuredSeen.has(key)) continue;
        structuredSeen.add(key);
        structuredChildren.push(text);
      }
      if (structuredChildren.length > 0) return structuredChildren;

      const tree = Array.from(document.querySelectorAll("div, ul, section"))
        .filter((el) => visible(el) && el.scrollHeight > el.clientHeight + 20)
        .map((el) => ({
          el,
          text: normalize(el.innerText ?? ""),
          width: el.clientWidth,
          area: el.scrollHeight * el.clientWidth,
        }))
        .filter(({ text, width }) => width >= 220 && width <= 760 && text.includes(normalizedParent))
        .sort((a, b) => b.area - a.area)[0]?.el;

      if (!tree) return [];

      const candidates = Array.from(tree.querySelectorAll("span, a, button, div, li, label"))
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const raw = String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
          const text = raw.replace(/^[-–•\s]+/, "").trim();
          return { el, rect, text, key: normalize(text), area: rect.width * rect.height };
        })
        .filter(({ el, text, key, area }) => {
          if (!visible(el) || !text || text.length < 3 || text.length > 180 || area <= 0) return false;
          return validChildText(text) || key === normalizedParent;
        })
        .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left || a.area - b.area);

      const exactParent = candidates
        .filter(({ key }) => key === normalizedParent)
        .sort((a, b) => a.area - b.area)[0];
      const fuzzyParent = candidates
        .filter(({ key }) => key !== normalizedParent && key.includes(normalizedParent))
        .sort((a, b) => a.area - b.area)[0];
      const parent = exactParent ?? fuzzyParent;
      if (!parent) return [];

      const result = [];
      const seen = new Set();
      for (const candidate of candidates) {
        if (candidate.rect.top <= parent.rect.top + 2) continue;
        if (candidate.rect.left <= parent.rect.left + 4) break;
        if (candidate.key === normalizedParent || seen.has(candidate.key)) continue;
        seen.add(candidate.key);
        result.push(candidate.text);
      }
      return result;
    },
    { normalizedParent, topLevelSubjects: Array.from(topLevelSet).filter((item) => item !== normalizedParent) }
  );
}

async function removeAnuladas(page) {
  await clickDomText(page, "Opcoes").catch(() => {});
  await clickDomText(page, "Opções").catch(() => {});
  await wait(300);
  await clickDomText(page, "Remover anuladas").catch(() => {});
  await wait(500);
}

async function openSubjectFilterPanel(page) {
  await closeSavedFiltersPanel(page);
  await clickDomText(page, "MatÃ©ria e assunto", { exact: true }).catch(() => {});
  await clickDomText(page, "Matéria e assunto", { exact: true }).catch(() => {});
  await clickDomText(page, "Materia e assunto", { exact: true }).catch(() => {});
  await clickDomText(page, "MatÃ©ria e assunto", { exact: false }).catch(() => {});
  await clickDomText(page, "Matéria e assunto", { exact: false }).catch(() => {});
  await clickDomText(page, "Materia e assunto", { exact: false }).catch(() => {});
  await wait(300);
}

async function applyNotebookFilter(page, config, notebook) {
  await closeSavedFiltersPanel(page);
  await selectSubjectPath(page, config, notebook.subjectPath);
  if (notebook.removeAnuladas !== false) await removeAnuladas(page);

  let count = await getSettledFoundQuestionsCount(page);
  let filterApplied = await hasExpectedSubjectFilter(page, notebook);
  let suspiciousGlobalCount = isSuspiciousGlobalCount(count);
  if ((!filterApplied || suspiciousGlobalCount) && notebook.subjectPath.length > 0) {
    await openSubjectFilterPanel(page);
    await clickTreeText(page, notebook.subjectPath.at(-1), { select: false }).catch(() => {});
    await wait(500);
    await clickTodoConteudoIfVisible(page, notebook.subjectPath.at(-1));
    if (notebook.removeAnuladas !== false) await removeAnuladas(page);
    count = await getSettledFoundQuestionsCount(page);
    filterApplied = await hasExpectedSubjectFilter(page, notebook);
    suspiciousGlobalCount = isSuspiciousGlobalCount(count);
  }

  return { count, filterApplied, suspiciousGlobalCount };
}

async function inspectSubject(page, config, notebook, rootNames) {
  const { count, filterApplied, suspiciousGlobalCount } = await applyNotebookFilter(page, config, notebook);
  const forceSample = shouldForceSampleNotebook(config, notebook);
  const usableForcedSample = forceSample && !suspiciousGlobalCount && Number.isFinite(Number(count)) && Number(count) > 0;
  const effectiveFilterApplied = filterApplied || usableForcedSample;
  const status = !effectiveFilterApplied || suspiciousGlobalCount ? "filter_not_applied" : count === 0 ? "no_questions" : "ok";
  const forceSplit = shouldForceSplitNotebook(config, notebook);
  const shouldDiscoverChildren = effectiveFilterApplied && !suspiciousGlobalCount && ((count ?? 0) > config.maxQuestionsPerNotebook || forceSplit) && !forceSample;
  let children = [];
  if (shouldDiscoverChildren) {
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
    await openSubjectFilterPanel(page);
    await wait(250);
    children = await discoverVisibleChildTopics(page, notebook.subjectPath.at(-1), rootNames);
  }

  return {
    ...notebook,
    count,
    filterApplied: effectiveFilterApplied && !suspiciousGlobalCount,
    filterAppliedByForcedSample: !filterApplied && usableForcedSample,
    children,
    status,
    suspiciousGlobalCount,
    forceSplit,
    forceSample,
    inspectedAt: new Date().toISOString(),
  };
}

function rootNotebooksFromConfig(config) {
  const existingRoots = (config.rootNotebooks ?? []).filter((notebook) => (notebook.subjectPath ?? []).length > 0);
  if (existingRoots.length > 0) return existingRoots.map(normalizeNotebook);

  const roots = (config.notebooks ?? []).filter((notebook) => (notebook.subjectPath ?? []).length === 1);
  if (roots.length > 0) return roots.map(normalizeNotebook);

  return (config.notebooks ?? []).map(normalizeNotebook);
}

function normalizeNotebook(notebook) {
  return {
    ...notebook,
    name: repairMojibake(notebook.name),
    subjectPath: (notebook.subjectPath ?? [notebook.name]).map((part) => repairMojibake(part)),
    removeAnuladas: notebook.removeAnuladas !== false,
  };
}

function addUniqueNotebook(list, notebook) {
  const normalized = normalizeNotebook(notebook);
  const existingIndex = list.findIndex((item) => sameSubjectPath(item.subjectPath, normalized.subjectPath));
  if (existingIndex >= 0) {
    list[existingIndex] = { ...list[existingIndex], ...normalized };
    return false;
  }
  list.push(normalized);
  return true;
}

function resultKey(result) {
  return subjectPathKey(result.subjectPath ?? []);
}

async function loadPlanReportCounts(reportPath) {
  const report = await readJson(reportPath, null);
  const counts = new Map();
  for (const result of report?.results ?? []) {
    if (result?.action !== "download") continue;
    if (result?.suspiciousGlobalCount || isSuspiciousGlobalCount(result?.count)) continue;
    if (!Number.isFinite(Number(result?.count)) || Number(result.count) <= 0) continue;
    counts.set(subjectPathKey(result.subjectPath ?? []), {
      count: Number(result.count),
      inspectedAt: result.inspectedAt ?? null,
      reportPath,
    });
  }
  return counts;
}

async function hydrateNotebookCountsFromPlanReports(config, reportDirs) {
  const reportCounts = new Map();
  for (const reportDir of reportDirs) {
    if (!reportDir) continue;
    const counts = await loadPlanReportCounts(path.join(reportDir, "plan-report.json"));
    for (const [key, value] of counts) reportCounts.set(key, value);
  }

  let hydrated = 0;
  config.notebooks = (config.notebooks ?? []).map((notebook) => {
    const normalized = normalizeNotebook(notebook);
    const plan = reportCounts.get(subjectPathKey(normalized.subjectPath));
    if (!plan) return normalized;

    const currentQuestionCount = Number(normalized.questionCount ?? normalized.count ?? normalized.total);
    const next = {
      ...normalized,
      planQuestionCount: plan.count,
      planInspectedAt: plan.inspectedAt,
      planReportPath: plan.reportPath,
    };
    if (!Number.isFinite(currentQuestionCount) || currentQuestionCount <= 0) {
      next.questionCount = plan.count;
      next.questionCountSource = "plan-report";
      hydrated += 1;
    }
    return next;
  });

  if (hydrated > 0) {
    console.log(`[download] ${hydrated} cadernos receberam questionCount a partir do plan-report.json.`);
  }
}

async function loadPlanProgress(progressPath) {
  const progress = (await readJson(progressPath, null)) ?? {
    source: "tecconcursos",
    mode: "plan",
    startedAt: new Date().toISOString(),
    results: [],
    planned: [],
  };
  progress.results ??= [];
  progress.planned ??= [];
  progress.planned = progress.planned.map(normalizeNotebook);
  return progress;
}

async function savePlanProgress(progressPath, progress) {
  progress.updatedAt = new Date().toISOString();
  await writeJson(progressPath, progress);

  const retryItems = (progress.results ?? [])
    .filter((item) => item?.action === "manual_review" || item?.status === "error" || item?.retryNextRun)
    .map((item) => ({
      name: item.name,
      subjectPath: item.subjectPath,
      status: item.status,
      action: item.action,
      count: item.count ?? null,
      suspiciousGlobalCount: item.suspiciousGlobalCount === true,
      retryNextRun: item.retryNextRun === true,
      retryReason: item.retryReason ?? item.error ?? item.status ?? null,
      inspectedAt: item.inspectedAt ?? null,
    }));

  await writeJson(path.join(path.dirname(progressPath), "plan-retry.json"), {
    source: "tecconcursos",
    mode: "plan-retry",
    updatedAt: progress.updatedAt,
    count: retryItems.length,
    items: retryItems,
  });
}

function manifestRepairNotebooks(config, manifest) {
  const configByPath = new Map((config.notebooks ?? []).map((notebook) => [subjectPathKey(notebook.subjectPath), normalizeNotebook(notebook)]));
  const manifestPaths = new Set((manifest?.notebooks ?? []).map((entry) => subjectPathKey(entry.subjectPath ?? [entry.name])));
  const repairs = [];
  const seen = new Set();

  for (const [key, configured] of configByPath) {
    if (manifestPaths.has(key)) continue;
    repairs.push({ ...configured, repairReason: "missing_manifest_entry" });
    seen.add(key);
  }

  for (const entry of manifest?.notebooks ?? []) {
    const subjectPath = entry.subjectPath ?? [entry.name];
    const key = subjectPathKey(subjectPath);
    if (seen.has(key)) continue;
    const configured = configByPath.get(key);
    if (!configured) continue;

    const hasInvalidNotebookUrl = entry.url && !isNotebookUrl(entry.url);
    const hasDownloadError = Boolean(entry.lastError);
    const isIncomplete =
      entry.completed !== true &&
      (hasDownloadError ||
        hasInvalidNotebookUrl ||
        Number(entry.remainingQuestionCount ?? 0) > 0 ||
        entry.downloadStatus === "pending" ||
        entry.downloadStatus === "partial");

    if (!isIncomplete) continue;
    repairs.push({
      ...configured,
      repairReason: hasInvalidNotebookUrl ? "invalid_manifest_url" : hasDownloadError ? "download_error" : "incomplete_manifest",
    });
    seen.add(key);
  }

  return repairs;
}

async function planDownloadTargets(page, config, configPath) {
  const roots = rootNotebooksFromConfig(config);
  const rootNames = roots.map((root) => root.subjectPath[0] ?? root.name);
  const progressPath = path.join(config.outputDir, "plan-progress.json");
  const manifestPath = path.join(config.outputDir, "manifest.json");
  const progress = await loadPlanProgress(progressPath);
  const manifest = await readJson(manifestPath, { source: "tecconcursos", notebooks: [] });
  const planned = [...progress.planned];
  const reportByKey = new Map(progress.results.map((item) => [resultKey(item), item]));
  const visited = new Set();

  async function visit(notebook, depth = 0, { forceRetry = false } = {}) {
    const key = subjectPathKey(notebook.subjectPath);
    if (visited.has(key)) return;
    visited.add(key);

    const previous = reportByKey.get(key);
    if (!forceRetry && (previous?.action === "manual_review" || previous?.status === "error")) {
      return;
    }
    const forceSplitForNotebook = shouldForceSplitNotebook(config, notebook);
    const previousIsUsable =
      !forceRetry &&
      previous &&
      !previous.suspiciousGlobalCount &&
      !isSuspiciousGlobalCount(previous.count) &&
      previous.status !== "human_verification_required" &&
      previous.status !== "error" &&
      previous.action !== "manual_review" &&
      !(forceSplitForNotebook && previous.action === "download") &&
      !(previous.action === "split" && (previous.children ?? []).length === 0);
    if (previousIsUsable) {
      if (previous.action === "download" && previous.count !== 0) {
        const previousShouldBeSample =
          previous.limitedRandomSample === true ||
          (previous.splitWarning === "no_children" && Number(previous.count) > config.maxQuestionsPerNotebook);
        const previousQuestionCount =
          previousShouldBeSample
            ? Number(previous.limitToQuestionCount ?? Math.min(Number(previous.count), config.maxQuestionsPerNotebook))
            : previous.count;
        addUniqueNotebook(planned, {
          ...normalizeNotebook(notebook),
          questionCount: previousQuestionCount,
          planQuestionCount: previous.count,
          allowOversized: previous.allowOversized === true || previousShouldBeSample,
          limitToQuestionCount: previousShouldBeSample ? previousQuestionCount : previous.limitToQuestionCount ?? null,
          limitedRandomSample: previousShouldBeSample,
          plannedAt: previous.inspectedAt ?? new Date().toISOString(),
        });
      }
      if (previous.action === "split") {
        for (const child of previous.children ?? []) {
          await visit(buildChildNotebook(notebook, child), depth + 1);
        }
      }
      return;
    }

    console.log(`\n[plan] ${"  ".repeat(depth)}${notebook.name}`);
    try {
      const info = await inspectSubject(page, config, notebook, rootNames);
      const splitByQuestionLimit = info.filterApplied && (info.count ?? 0) > config.maxQuestionsPerNotebook;
      const forcedSplit = info.forceSplit === true && info.filterApplied && info.count !== 0;
      const forcedSample = info.forceSample === true && info.filterApplied && info.count !== 0;
      const mustSplit = (splitByQuestionLimit || forcedSplit) && !forcedSample;
      const action = !info.filterApplied ? "manual_review" : mustSplit ? "split" : info.count === 0 ? "no_questions" : "download";
      const resultAction = mustSplit ? "split" : action;

      const result = {
        name: notebook.name,
        subjectPath: notebook.subjectPath,
        count: info.suspiciousGlobalCount ? null : info.count,
        status: info.status,
        children: info.children,
        suspiciousGlobalCount: info.suspiciousGlobalCount,
        action: resultAction,
        retryNextRun: resultAction === "manual_review" || (resultAction === "split" && info.children.length === 0),
        retryReason: resultAction === "manual_review" ? info.status : resultAction === "split" && info.children.length === 0 ? "no_children" : null,
        inspectedAt: info.inspectedAt,
      };
      reportByKey.set(key, result);
      progress.results = Array.from(reportByKey.values());
      progress.planned = planned;
      await savePlanProgress(progressPath, progress);

      if (mustSplit) {
        if (info.children.length === 0) {
          await dumpDebugState(page, config.outputDir, `plan-no-children-${notebook.name}`).catch(() => {});
          if (forcedSplit && !splitByQuestionLimit) {
            console.warn(`Divisao forcada sem filhos visiveis: ${notebook.name}`);
            result.action = "manual_review";
            result.retryNextRun = true;
            result.retryReason = "forced_split_no_children";
            reportByKey.set(key, result);
            progress.results = Array.from(reportByKey.values());
            progress.planned = planned;
            await savePlanProgress(progressPath, progress);
            return;
          }
          if (info.filterApplied && !info.suspiciousGlobalCount && (info.count ?? 0) > 0) {
            const sampleLimit = Math.min(Number(info.count), config.maxQuestionsPerNotebook);
            const target = {
              ...normalizeNotebook(notebook),
              questionCount: sampleLimit,
              planQuestionCount: info.count,
              plannedAt: new Date().toISOString(),
              allowOversized: true,
              limitToQuestionCount: sampleLimit,
              limitedRandomSample: true,
              splitWarning: "no_children",
            };
            if (addUniqueNotebook(planned, target)) {
              console.warn(
                `Sem filhos visiveis para dividir: ${notebook.name}. Planejado como amostra aleatoria de ${sampleLimit}/${info.count} questoes.`
              );
            }
            result.action = "download";
            result.retryNextRun = false;
            result.retryReason = null;
            result.splitWarning = "no_children";
            result.allowOversized = true;
            result.limitToQuestionCount = sampleLimit;
            result.limitedRandomSample = true;
            reportByKey.set(key, result);
            progress.results = Array.from(reportByKey.values());
            progress.planned = planned;
            await savePlanProgress(progressPath, progress);
            return;
          }
          console.warn(`Sem filhos visiveis para dividir: ${notebook.name}`);
          progress.planned = planned;
          await savePlanProgress(progressPath, progress);
          return;
        }
        const countLabel = info.filterApplied && !info.suspiciousGlobalCount ? `${info.count ?? "?"} questoes` : "filtro nao confiavel";
        console.log(`Dividindo ${notebook.name}: ${countLabel}, ${info.children.length} filhos.`);
        for (const child of info.children) {
          await visit(buildChildNotebook(notebook, child), depth + 1);
        }
        return;
      }

      if (forcedSample) {
        const sampleLimit = Math.min(Number(info.count), forcedSampleLimit(config, notebook));
        const target = {
          ...normalizeNotebook(notebook),
          questionCount: sampleLimit,
          planQuestionCount: info.count,
          plannedAt: new Date().toISOString(),
          allowOversized: true,
          limitToQuestionCount: sampleLimit,
          limitedRandomSample: true,
          sampleReason: "forceSampleSubjectPaths",
        };
        if (addUniqueNotebook(planned, target)) {
          console.warn(`Planejado como amostra aleatoria: ${notebook.name} (${sampleLimit}/${info.count} questoes).`);
        }
        result.action = "download";
        result.retryNextRun = false;
        result.retryReason = null;
        result.allowOversized = true;
        result.limitToQuestionCount = sampleLimit;
        result.limitedRandomSample = true;
        result.sampleReason = "forceSampleSubjectPaths";
        reportByKey.set(key, result);
        progress.results = Array.from(reportByKey.values());
        progress.planned = planned;
        await savePlanProgress(progressPath, progress);
        return;
      }

      if (info.filterApplied && info.count === 0) {
        console.log(`Sem questoes para baixar: ${notebook.name}.`);
      } else if (info.filterApplied && (info.count ?? 0) <= config.maxQuestionsPerNotebook) {
        const target = { ...normalizeNotebook(notebook), questionCount: info.count, plannedAt: new Date().toISOString() };
        if (addUniqueNotebook(planned, target)) {
          console.log(`Planejado para baixar: ${target.name} (${info.count ?? 0} questoes).`);
        }
        progress.planned = planned;
        await savePlanProgress(progressPath, progress);
      } else {
        await dumpDebugState(page, config.outputDir, `plan-manual-review-${notebook.name}`).catch(() => {});
        console.warn(`Filtro nao confiavel e sem filhos para dividir: ${notebook.name}`);
      }
    } catch (error) {
      if (isBrowserClosedError(error)) throw error;
      if (error?.humanVerificationRecorded || (await isSecurityCheck(page))) {
        const result = {
          name: notebook.name,
          subjectPath: notebook.subjectPath,
          status: "human_verification_required",
          action: "pause_and_resume",
          error: "TecConcursos pediu verificacao humana.",
          inspectedAt: new Date().toISOString(),
        };
        reportByKey.set(key, result);
        progress.results = Array.from(reportByKey.values());
        progress.planned = planned;
        progress.pausedAt = new Date().toISOString();
        progress.pausedOn = result;
        await savePlanProgress(progressPath, progress);
        await waitForHumanVerification(page, true);
        delete progress.pausedAt;
        delete progress.pausedOn;
        await savePlanProgress(progressPath, progress);
        reportByKey.delete(key);
        visited.delete(key);
        return visit(notebook, depth);
      }
      const result = {
        name: notebook.name,
        subjectPath: notebook.subjectPath,
        status: "error",
        error: error?.message ?? String(error),
        action: "manual_review",
        retryNextRun: true,
        retryReason: "error",
        inspectedAt: new Date().toISOString(),
      };
      reportByKey.set(key, result);
      progress.results = Array.from(reportByKey.values());
      progress.planned = planned;
      await savePlanProgress(progressPath, progress);
      await dumpDebugState(page, config.outputDir, `plan-failure-${notebook.name}`).catch(() => {});
      console.warn(`Falha ao planejar "${notebook.name}": ${error?.message ?? error}`);
      if (config.continueOnNotebookError === false) throw error;
    }
  }

  const retryNotebooks = progress.results
    .filter((item) => item?.action === "manual_review" || item?.status === "error" || item?.retryNextRun)
    .filter((item) => (item.subjectPath ?? []).length > 0)
    .map((item) => normalizeNotebook({ name: item.name ?? item.subjectPath.at(-1), subjectPath: item.subjectPath, removeAnuladas: item.removeAnuladas !== false }));
  const repairNotebooks = manifestRepairNotebooks(config, manifest);
  const retryByPath = new Map();
  for (const retry of [...retryNotebooks, ...repairNotebooks]) retryByPath.set(subjectPathKey(retry.subjectPath), retry);
  const pendingRetryNotebooks = Array.from(retryByPath.values());

  const collectMissingSplitChildren = () => {
    const currentResultByKey = new Map(progress.results.map((item) => [resultKey(item), item]));
    const missing = [];
    for (const result of progress.results) {
      if (result?.action !== "split" || !Array.isArray(result.children) || result.children.length === 0) continue;
      const parentPath = result.subjectPath ?? [];
      for (const child of result.children) {
        const childPath = [...parentPath, child];
        if (!currentResultByKey.has(subjectPathKey(childPath))) missing.push(childPath);
      }
    }
    return missing;
  };

  if (pendingRetryNotebooks.length > 0) {
    const manifestRepairCount = repairNotebooks.length;
    const suffix = manifestRepairCount > 0 ? ` (${manifestRepairCount} vindos do manifesto de download)` : "";
    console.log(`\n[plan] Retentando ${pendingRetryNotebooks.length} cadernos pendentes antes de revisar as raizes ja planejadas${suffix}.`);
  }
  for (const retry of pendingRetryNotebooks) await visit(retry, Math.max(0, (retry.subjectPath?.length ?? 1) - 1), { forceRetry: true });
  for (const root of roots) await visit(root);

  const missingBeforeReconcile = collectMissingSplitChildren();
  if (missingBeforeReconcile.length > 0) {
    console.log(`\n[plan] Inspecionando ${missingBeforeReconcile.length} filhos detectados em splits que ainda nao tinham resultado.`);
    for (const childPath of missingBeforeReconcile) {
      await visit(normalizeNotebook({ name: childPath.at(-1), subjectPath: childPath }), Math.max(0, childPath.length - 1));
    }
  }

  const missingSplitChildren = collectMissingSplitChildren();
  if (missingSplitChildren.length > 0) {
    console.warn(`\n[plan] Atenção: ${missingSplitChildren.length} filhos de splits ainda nao foram inspecionados:`);
    for (const childPath of missingSplitChildren) console.warn(`[plan]   - ${childPath.join(" > ")}`);
  }

  config.rootNotebooks = roots;
  const dedupedPlanned = dedupeMisnestedNotebookTargets(planned);
  const removedMisnestedTargets = planned.length - dedupedPlanned.length;
  if (removedMisnestedTargets > 0) {
    console.warn(`[plan] Removidos ${removedMisnestedTargets} cadernos duplicados com caminho intermediario incorreto.`);
  }
  config.notebooks = dedupedPlanned;
  config.lastPlan = {
    plannedAt: new Date().toISOString(),
    rootCount: roots.length,
    downloadTargetCount: dedupedPlanned.length,
    maxQuestionsPerNotebook: config.maxQuestionsPerNotebook,
  };
  await writeJson(configPath, config);
  progress.finishedAt = config.lastPlan.plannedAt;
  progress.planned = dedupedPlanned;
  progress.results = Array.from(reportByKey.values());
  delete progress.pausedAt;
  delete progress.pausedOn;
  await savePlanProgress(progressPath, progress);
  await writeJson(path.join(config.outputDir, "plan-report.json"), {
    source: "tecconcursos",
    ...config.lastPlan,
    results: progress.results,
  });

  console.log(`\nPlano finalizado. Raizes: ${roots.length}. Cadernos para baixar: ${dedupedPlanned.length}.`);
}

async function fillNearestTextInput(page, label, value) {
  const labelText = page.getByText(label, { exact: false }).filter({ visible: true }).first();
  await labelText.waitFor({ state: "visible", timeout: 10_000 });
  const input = labelText.locator("xpath=following::input[not(@type='radio') and not(@type='checkbox') and not(@type='range') and not(@type='hidden')][1]");
  await input.fill(String(value));
}

async function fillByLabel(page, label, value) {
  const direct = page.getByLabel(label, { exact: false });
  if (await direct.count()) {
    await direct.first().fill(String(value));
    return;
  }
  await fillNearestTextInput(page, label, value);
}

async function selectOptionByText(page, label, optionText) {
  const byLabel = page.getByLabel(label, { exact: false });
  if (await byLabel.count()) {
    await byLabel.first().selectOption({ label: optionText });
    return;
  }

  const nearLabel = page.getByText(label, { exact: false }).filter({ visible: true }).first();
  await nearLabel.waitFor({ state: "visible", timeout: 10_000 });
  const select = nearLabel.locator("xpath=following::select[1]");
  await select.selectOption({ label: optionText });
}

async function setNotebookQuestionLimit(page, limit) {
  const editClicked = await clickDomText(page, "Editar quantidades", { exact: false });
  if (!editClicked) {
    throw new Error(`Nao encontrei "Editar quantidades" para limitar o caderno a ${limit} questoes.`);
  }
  await wait(700);

  const filled = await page.evaluate((value) => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= 0 &&
        rect.top <= window.innerHeight &&
        rect.right >= 0 &&
        rect.left <= window.innerWidth &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };

    const inputs = Array.from(document.querySelectorAll("input"))
      .filter((input) => visible(input))
      .filter((input) => !["radio", "checkbox", "range", "hidden"].includes(String(input.type || "").toLowerCase()))
      .filter((input) => {
        const rect = input.getBoundingClientRect();
        return rect.left > window.innerWidth * 0.55 && rect.top > window.innerHeight * 0.25;
      });

    if (inputs.length === 0) return 0;
    for (const input of inputs.slice(-3)) {
      input.focus();
      input.value = String(value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.blur();
    }
    return inputs.length;
  }, String(limit));

  if (!filled) {
    throw new Error(`Nao encontrei inputs de quantidade para limitar o caderno a ${limit} questoes.`);
  }
  await wait(700);

  const confirmed = await page.evaluate((value) => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= 0 &&
        rect.top <= window.innerHeight &&
        rect.right >= 0 &&
        rect.left <= window.innerWidth &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };

    return Array.from(document.querySelectorAll("input"))
      .filter((input) => visible(input))
      .some((input) => String(input.value).replace(/[^\d]/g, "") === String(value));
  }, String(limit));

  if (!confirmed) {
    throw new Error(`Nao consegui confirmar o limite de ${limit} questoes apos editar quantidades.`);
  }
}

async function createNotebook(page, config, notebook, dryRun = false) {
  const { count, filterApplied, suspiciousGlobalCount } = await applyNotebookFilter(page, config, notebook);
  const forcedSample = shouldForceSampleNotebook(config, notebook);
  const usableForcedSample = forcedSample && !suspiciousGlobalCount && Number.isFinite(Number(count)) && Number(count) > 0;
  if (!filterApplied && !usableForcedSample) {
    throw new Error(`Filtro nao aplicado para ${notebook.name}.`);
  }
  if (suspiciousGlobalCount) {
    throw new Error(`Filtro retornou contagem global suspeita (${count}) para ${notebook.name}. Rode npm run plan para revisar.`);
  }
  if (count === null) {
    throw new Error(`Nao consegui ler a contagem de questoes para ${notebook.name}.`);
  }
  const filterCountCheck = assertQuestionCountMatches(count, expectedPlatformQuestionCount(notebook), config, `filtro de ${notebook.name}`);
  if (filterCountCheck.driftAccepted) {
    console.warn(
      `[download] Contagem atualizada para ${notebook.name}: plano ${filterCountCheck.expected}, TecConcursos ${filterCountCheck.actual} (delta ${filterCountCheck.delta}).`
    );
  }
  if (count > config.maxQuestionsPerNotebook && notebook.allowOversized !== true) {
    throw new Error(`Caderno acima do limite (${count}): rode npm run plan antes de baixar.`);
  }
  if (count === 0) return { created: false, count: 0, total: 0, completed: true, noQuestions: true };

  await fillByLabel(page, selectors.notebookNameLabel, notebook.name);
  await selectOptionByText(page, selectors.destinationLabel, config.folderName);
  const sampleLimit = Number(notebook.limitToQuestionCount ?? (forcedSample ? forcedSampleLimit(config, notebook) : notebook.allowOversized ? config.maxQuestionsPerNotebook : null));
  const shouldLimit = (count > config.maxQuestionsPerNotebook && notebook.allowOversized === true) || forcedSample;
  if (shouldLimit) {
    await setNotebookQuestionLimit(page, sampleLimit);
  }

  if (dryRun) {
    return {
      created: false,
      count,
      total: shouldLimit ? sampleLimit : count,
      url: page.url(),
      limitedRandomSample: shouldLimit,
      limitToQuestionCount: shouldLimit ? sampleLimit : null,
      questionCount: shouldLimit ? sampleLimit : count,
      planQuestionCount: count,
      questionCountDrift: filterCountCheck.driftAccepted ? filterCountCheck : null,
    };
  }

  const navigation = page.waitForURL(/\/questoes\/cadernos\/\d+/, { timeout: 45_000 }).catch(() => null);
  await page.getByText("GERAR CADERNO", { exact: false }).filter({ visible: true }).last().click();
  await navigation;
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle").catch(() => {});
  if (!isNotebookUrl(page.url())) {
    throw new Error(`Caderno nao foi gerado para ${notebook.name}; a pagina atual ainda e ${page.url()}.`);
  }

  const total = (await getNotebookTotal(page)) ?? (shouldLimit ? sampleLimit : count);
  assertQuestionCountMatches(total, shouldLimit ? sampleLimit : count, config, `caderno gerado de ${notebook.name}`);
  return {
    created: true,
    count,
    total,
    questionCount: shouldLimit ? sampleLimit : count,
    url: page.url(),
    cadernoId: page.url().match(/\/cadernos\/(\d+)/)?.[1] ?? null,
    limitedRandomSample: shouldLimit,
    limitToQuestionCount: shouldLimit ? sampleLimit : null,
    planQuestionCount: count,
    questionCountDrift: filterCountCheck.driftAccepted ? filterCountCheck : null,
  };
}

async function reconcileNotebookFiles(entry, config, outputDir) {
  const total = entry.total ?? entry.count ?? entry.questionCount;
  if (!total) return { complete: false, missing: [], existing: entry.files ?? [] };

  const notebookDir = notebookDirForEntry(outputDir, entry);
  const candidateByRange = new Map();
  for (const file of entry.files ?? []) {
    if (Number.isFinite(file.start) && Number.isFinite(file.end)) {
      const isCanonicalRange = expectedRanges(total, config.batchSize)
        .some((range) => range.start === file.start && range.end === file.end);
      if (!isCanonicalRange && !shouldAllowSplitPrintRanges(config)) continue;
      candidateByRange.set(`${file.start}-${file.end}`, file);
    }
  }
  for (const range of expectedRanges(total, config.batchSize)) {
    const fileName = expectedFileName(entry.name, range.start, range.end);
    const filePath = path.join(notebookDir, fileName);
    if (await exists(filePath)) {
      candidateByRange.set(`${range.start}-${range.end}`, {
        ...range,
        questionCount: rangeQuestionCount(range),
        fileName,
        filePath,
      });
    }
  }
  const existing = [];

  for (const candidate of candidateByRange.values()) {
    const range = { start: candidate.start, end: candidate.end };
    const fileName = candidate.fileName ?? expectedFileName(entry.name, range.start, range.end);
    const filePath = candidate.filePath ?? path.join(notebookDir, fileName);
    const previous = candidate;
    const previousExists = previous?.filePath ? await exists(previous.filePath) : false;
    const expectedExists = await exists(filePath);
    const previousSize = previousExists ? await fileSize(previous.filePath) : 0;
    const expectedSize = expectedExists ? await fileSize(filePath) : 0;
    const candidatePath = previousSize > 0 ? previous.filePath : expectedSize > 0 ? filePath : null;
    const candidateSize = previousSize > 0 ? previousSize : expectedSize;
    const expectedQuestionCount = rangeQuestionCount(range);
    let candidateIsValid = Boolean(candidatePath);

    if (candidatePath && shouldValidateExistingPdfContent(config)) {
      try {
        await validateSavedPdfQuestionCount(
          candidatePath,
          expectedQuestionCount,
          config,
          `${entry.name} questoes ${range.start}-${range.end} existente`
        );
      } catch (error) {
        candidateIsValid = false;
        console.warn(`[download] PDF existente invalido; sera rebaixado: ${candidatePath} (${error?.message ?? String(error)})`);
        await rm(candidatePath, { force: true }).catch(() => {});
      }
    }

    if (candidateIsValid) {
      existing.push({
        ...range,
        questionCount: expectedQuestionCount,
        fileName,
        filePath: candidatePath,
        fileSize: candidateSize,
        downloadedAt: previous?.downloadedAt ?? null,
      });
    }
  }

  const coveredIntervals = existing.map((file) => ({ start: file.start, end: file.end }));
  const missing = missingRangesFromCoverage(total, coveredIntervals, config.batchSize).map((range) => {
    const fileName = expectedFileName(entry.name, range.start, range.end);
    return { ...range, fileName, filePath: path.join(notebookDir, fileName) };
  });

  entry.files = existing.sort((a, b) => a.start - b.start);
  entry.expectedQuestionCount = total;
  entry.downloadedQuestionCount = mergeCoverageIntervals(coveredIntervals)
    .reduce((sum, file) => sum + rangeQuestionCount(file), 0);
  entry.remainingQuestionCount = missing.reduce((sum, file) => sum + rangeQuestionCount(file), 0);
  entry.remainingRangeCount = missing.length;
  entry.nextMissingRange = missing[0]
    ? {
        start: missing[0].start,
        end: missing[0].end,
        questionCount: missing[0].end - missing[0].start + 1,
        fileName: missing[0].fileName,
        filePath: missing[0].filePath,
      }
    : null;
  const lastDownloadedRange = entry.files.at(-1);
  entry.lastDownloadedRange = lastDownloadedRange
    ? {
        start: lastDownloadedRange.start,
        end: lastDownloadedRange.end,
        questionCount: lastDownloadedRange.questionCount,
        fileName: lastDownloadedRange.fileName,
        filePath: lastDownloadedRange.filePath,
      }
    : null;
  entry.completed = missing.length === 0;
  entry.downloadStatus = entry.completed ? "completed" : entry.files.length > 0 ? "partial" : "pending";
  entry.completedAt = entry.completed ? entry.completedAt ?? new Date().toISOString() : null;
  entry.updatedAt = new Date().toISOString();
  return { complete: entry.completed, existing, missing };
}

async function openNotebook(page, entry) {
  if (!entry.url) throw new Error(`Caderno sem URL: ${entry.name}`);
  await page.goto(entry.url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
}

function isNotebookUrl(url) {
  return /\/questoes\/cadernos\/\d+/.test(String(url ?? ""));
}

async function preparePrintForm(page, questionAmount, start) {
  if (await isSecurityCheck(page)) throw humanVerificationError(true);
  const printTab = page.locator(".aba-navegacao").filter({ hasText: "Imprimir" }).first();
  try {
    await printTab.click({ timeout: 10_000 });
  } catch {
    const clicked = await clickDomText(page, "Imprimir", { exact: true });
    if (await isSecurityCheck(page)) throw humanVerificationError(true);
    if (!clicked) throw new Error("Nao encontrei a aba Imprimir no caderno.");
  }
  if (await isSecurityCheck(page)) throw humanVerificationError(true);
  await page.waitForLoadState("networkidle").catch(() => {});
  await fillNearestTextInput(page, selectors.maxQuestionsLabel, questionAmount);
  await fillNearestTextInput(page, selectors.printStartLabel, start);

  const noScratch = page.getByText("Espaco para rascunho", { exact: false });
  if (await noScratch.count()) {
    const none = page.getByLabel("Nao", { exact: true }).last();
    if (await none.count()) await none.check().catch(() => {});
  }
}

async function savePdf(page, filePath) {
  try {
    await page.pdf({
      path: filePath,
      format: "A4",
      printBackground: true,
      margin: { top: "10mm", right: "10mm", bottom: "10mm", left: "10mm" },
    });
    return;
  } catch (error) {
    const cdp = await page.context().newCDPSession(page);
    try {
      const result = await cdp.send("Page.printToPDF", {
        printBackground: true,
        paperWidth: 8.27,
        paperHeight: 11.69,
        marginTop: 0.39,
        marginRight: 0.39,
        marginBottom: 0.39,
        marginLeft: 0.39,
      });
      if (!result?.data) throw error;
      await writeFile(filePath, Buffer.from(result.data, "base64"));
    } finally {
      await cdp.detach().catch(() => {});
    }
  }
}

async function printableQuestionMetrics(page) {
  return page.evaluate(() => {
    const text = document.body?.innerText ?? "";
    const hrefs = Array.from(document.querySelectorAll("a[href*='/questoes/']"))
      .map((anchor) => anchor.href)
      .filter(Boolean);
    const textUrls = text.match(/(?:https?:\/\/)?(?:www\.)?tecconcursos\.com\.br\/questoes\/\d+/g) ?? [];
    const questionIds = new Set([...hrefs, ...textUrls].map((value) => {
      const match = String(value).match(/\/questoes\/(\d+)/);
      return match?.[1] ?? value;
    }));
    return {
      questionUrlCount: questionIds.size,
      textLength: text.length,
      firstText: text.replace(/\s+/g, " ").trim().slice(0, 300),
    };
  });
}

async function waitForPrintableQuestionCount(page, expectedQuestionCount, config, context) {
  const minimum = pdfQuestionUrlMinCount(expectedQuestionCount, config);
  if (minimum === null) return null;

  const timeoutMs = Number(config.printQuestionLoadTimeoutMs ?? 30_000);
  const deadline = Date.now() + timeoutMs;
  let lastMetrics = null;

  while (Date.now() <= deadline) {
    lastMetrics = await printableQuestionMetrics(page).catch(() => null);
    if (lastMetrics?.questionUrlCount >= minimum) return lastMetrics;

    await page.evaluate(() => window.scrollTo(0, document.body?.scrollHeight ?? 0)).catch(() => {});
    await wait(750);
    await page.waitForLoadState("networkidle", { timeout: 3_000 }).catch(() => {});
  }

  throw printableIncompleteError(
    `Pagina imprimivel incompleta em ${context}: ${lastMetrics?.questionUrlCount ?? 0}/${expectedQuestionCount} links de questao carregados (minimo ${minimum}).`,
    {
      questionUrlCount: lastMetrics?.questionUrlCount ?? 0,
      expectedQuestionCount,
      minimumQuestionUrlCount: minimum,
      firstText: lastMetrics?.firstText ?? "",
    }
  );
}

async function validateSavedPdfQuestionCount(filePath, expectedQuestionCount, config, context) {
  const minimum = pdfQuestionUrlMinCount(expectedQuestionCount, config);
  if (minimum === null) return null;

  const data = await readFile(filePath);
  const parser = new PDFParse({ data });
  let text = "";
  let pageCount = null;
  try {
    const result = await parser.getText();
    text = result.text ?? "";
    pageCount = result.total ?? result.pages?.length ?? null;
  } finally {
    await parser.destroy();
  }

  const questionIds = new Set(
    [...text.matchAll(/(?:https?:\/\/)?(?:www\.)?tecconcursos\.com\.br\/questoes\/(\d+)/g)]
      .map((match) => match[1])
  );
  if (questionIds.size >= minimum) {
    return { questionUrlCount: questionIds.size, pageCount, textLength: text.length };
  }

  throw new Error(
    `PDF salvo incompleto em ${context}: ${questionIds.size}/${expectedQuestionCount} links de questao no PDF (minimo ${minimum}).`
  );
}

async function installPrintDialogSuppressor(context) {
  await context.addInitScript(() => {
    Object.defineProperty(window, "print", {
      configurable: true,
      writable: true,
      value: () => {},
    });
  });
}

async function printRangePdf(page, config, entry, outputDir, range, dryRun = false) {
  if (dryRun) return;

  let printPage = null;
  await openNotebook(page, entry);
  await preparePrintForm(page, range.end - range.start + 1, range.start);
  printPage = await openPrintablePage(page, config);
  try {
    const expectedQuestionCount = range.end - range.start + 1;
    await waitForPrintableQuestionCount(
      printPage,
      expectedQuestionCount,
      config,
      `${entry.name} questoes ${range.start}-${range.end}`
    );
    await savePdf(printPage, range.filePath);
    await validateSavedPdfQuestionCount(
      range.filePath,
      expectedQuestionCount,
      config,
      `${entry.name} questoes ${range.start}-${range.end}`
    );
  } catch (error) {
    if (printPage) {
      await dumpDebugState(
        printPage,
        outputDir,
        `print-page-failure-${entry.name}-${range.start}-${range.end}`
      ).catch(() => {});
    }
    throw error;
  } finally {
    if (printPage && printPage !== page) await printPage.close().catch(() => {});
  }
}

async function printRangePdfWithRetry(page, config, entry, outputDir, range, dryRun = false) {
  const attempts = Math.max(1, Number(config.downloadRetryAttempts ?? 3));
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await printRangePdf(page, config, entry, outputDir, range, dryRun);
      return;
    } catch (error) {
      if (error?.humanVerificationRecorded) throw error;
      if (isBrowserClosedError(error)) throw error;
      await dumpDebugState(
        page,
        outputDir,
        `print-range-failure-${entry.name}-${range.start}-${range.end}-attempt-${attempt}`
      ).catch(() => {});
      await rm(range.filePath, { force: true }).catch(() => {});
      if (attempt >= attempts) throw error;
      console.warn(
        `Tentando novamente ${entry.name} questoes ${range.start}-${range.end} (${attempt + 1}/${attempts}) apos: ${
          error?.message ?? String(error)
        }`
      );
      await wait(Math.max(config.delayMs, 3000));
    }
  }
}

function shouldSplitPrintableFailure(error, range, config) {
  const minRangeSize = Math.max(1, Number(config.minSplitPrintRangeSize ?? 25));
  return error?.printableIncomplete === true && rangeQuestionCount(range) > minRangeSize;
}

async function printRangePdfWithSplitFallback(page, config, entry, outputDir, range, dryRun = false) {
  try {
    await printRangePdfWithRetry(page, config, entry, outputDir, range, dryRun);
    return {
      files: [{
        start: range.start,
        end: range.end,
        questionCount: rangeQuestionCount(range),
        fileName: range.fileName,
        filePath: range.filePath,
        downloadedAt: new Date().toISOString(),
      }],
      issues: [],
    };
  } catch (error) {
    if (!shouldSplitPrintableFailure(error, range, config)) throw error;
    console.warn(
      `Range ${entry.name} questoes ${range.start}-${range.end} veio parcial/vazio; dividindo para isolar trechos problematicos.`
    );
  }

  const pending = splitRange(range).map((item) => {
    const fileName = expectedFileName(entry.name, item.start, item.end);
    return { ...item, fileName, filePath: path.join(notebookDirForEntry(outputDir, entry), fileName) };
  });
  const files = [];
  const issues = [];

  while (pending.length > 0) {
    const current = pending.shift();
    try {
      const result = await printRangePdfWithSplitFallback(page, config, entry, outputDir, current, dryRun);
      files.push(...result.files);
      issues.push(...result.issues);
    } catch (error) {
      if (shouldSplitPrintableFailure(error, current, config)) {
        pending.unshift(...splitRange(current).map((item) => {
          const fileName = expectedFileName(entry.name, item.start, item.end);
          return { ...item, fileName, filePath: path.join(notebookDirForEntry(outputDir, entry), fileName) };
        }));
        continue;
      }
      await rm(current.filePath, { force: true }).catch(() => {});
      issues.push({
        start: current.start,
        end: current.end,
        questionCount: rangeQuestionCount(current),
        error: error?.message ?? String(error),
        questionUrlCount: error?.questionUrlCount ?? null,
        expectedQuestionCount: error?.expectedQuestionCount ?? rangeQuestionCount(current),
        minimumQuestionUrlCount: error?.minimumQuestionUrlCount ?? null,
        firstText: error?.firstText ?? "",
        recordedAt: new Date().toISOString(),
      });
    }
  }

  return { files, issues };
}

async function waitForPrintablePageReady(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    await page.waitForLoadState("domcontentloaded", { timeout: 2_000 }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 2_000 }).catch(() => {});
    if (await isPrintableQuestionPage(page)) return true;
    if (await isSecurityCheck(page)) throw humanVerificationError(true);
    await wait(500);
  }
  return false;
}

async function openPrintablePage(page, config) {
  const popupPromise = page.waitForEvent("popup", { timeout: 8_000 }).catch(() => null);
  const urlPromise = page.waitForURL(/\/imprimir/, { timeout: 8_000 }).catch(() => null);
  if (await isSecurityCheck(page)) throw humanVerificationError(true);
  await page.evaluate(() => {
    window.print = () => {};
  }).catch(() => {});
  const clicked = await clickDomText(page, "IMPRIMIR CADERNO", { exact: false });
  if (!clicked) {
    await page.getByText("IMPRIMIR CADERNO", { exact: false }).filter({ visible: true }).click({ timeout: 10_000 });
  }
  const popup = await popupPromise;
  if (popup) {
    const popupTimeoutMs = Number(config.printPopupLoadTimeoutMs ?? 15_000);
    if (await waitForPrintablePageReady(popup, popupTimeoutMs)) return popup;
    const popupUrl = popup.url();
    await popup.close().catch(() => {});
    await urlPromise;
    if (await waitForPrintablePageReady(page, 5_000)) return page;
    throw new Error(`Popup de impressao nao carregou pagina imprimivel: url atual ${popupUrl || "desconhecida"}.`);
  }
  await urlPromise;
  if (await waitForPrintablePageReady(page, Number(config.printPopupLoadTimeoutMs ?? 15_000))) return page;
  throw new Error(`Pagina de impressao nao carregou pagina imprimivel: url atual ${page.url() || "desconhecida"}.`);
}

async function printNotebook(page, config, entry, outputDir, dryRun = false) {
  const total = entry.total ?? entry.count ?? entry.questionCount;
  if (!total) throw new Error(`Sem total de questoes para ${entry.name}`);

  const notebookDir = notebookDirForEntry(outputDir, entry);
  await mkdir(notebookDir, { recursive: true });

  const status = await reconcileNotebookFiles(entry, config, outputDir);
  if (status.complete) {
    console.log(`Caderno ja baixado: ${entry.name} (${status.existing.length} PDFs). Pulando.`);
    return;
  }
  if (entry.nextMissingRange) {
    const rangeCount = status.existing.length + status.missing.length;
    console.log(
      `Retomando ${entry.name}: ${entry.downloadedQuestionCount}/${total} questoes baixadas, ` +
        `${status.existing.length}/${rangeCount} PDFs prontos; proximo range ${entry.nextMissingRange.start}-${entry.nextMissingRange.end}.`
    );
  }

  for (const range of status.missing) {
    console.log(`PDF ${entry.name}: questoes ${range.start}-${range.end}`);
    const result = shouldAllowSplitPrintRanges(config)
      ? await printRangePdfWithSplitFallback(page, config, entry, outputDir, range, dryRun)
      : {
          files: [{
            start: range.start,
            end: range.end,
            questionCount: rangeQuestionCount(range),
            fileName: range.fileName,
            filePath: range.filePath,
            downloadedAt: new Date().toISOString(),
          }],
          issues: [],
        };

    if (!shouldAllowSplitPrintRanges(config)) {
      await printRangePdfWithRetry(page, config, entry, outputDir, range, dryRun);
    }

    entry.files = [...(entry.files ?? []), ...result.files];
    if (result.issues.length > 0) {
      entry.printIssues = [
        ...(entry.printIssues ?? []).filter(
          (issue) => issue.end < range.start || issue.start > range.end
        ),
        ...result.issues.map((issue) => ({
          ...issue,
          sourceRange: `${range.start}-${range.end}`,
          type: "print_range_unavailable",
        })),
      ].sort((a, b) => a.start - b.start);
      entry.lastError = `${result.issues.length} subranges nao puderam ser impressos em ${entry.name} ${range.start}-${range.end}`;
      entry.lastErrorAt = new Date().toISOString();
    }
    await reconcileNotebookFiles(entry, config, outputDir);
    await writeJson(path.join(outputDir, "manifest.json"), globalThis.__manifest);
    await wait(config.delayMs);
  }
}

async function withPrintPage(visibleContext, config, callback) {
  const storageStatePath = path.join(config.outputDir, "_storage-state.json");
  await visibleContext.storageState({ path: storageStatePath });
  await installPrintDialogSuppressor(visibleContext);
  for (const stalePage of visibleContext.pages()) {
    if (stalePage.url().includes("/questoes/cadernos/") && stalePage.url().includes("/imprimir")) {
      await stalePage.close().catch(() => {});
    }
  }
  const printPage = await visibleContext.newPage();
  try {
    return await callback(printPage);
  } finally {
    await printPage.close().catch(() => {});
  }
}

async function runDownload(page, context, config, manifestPath, dryRun = false, onlyCreate = false, onlyPrint = false) {
  const manifest = (await readJson(manifestPath, { source: "tecconcursos", notebooks: [] })) ?? { source: "tecconcursos", notebooks: [] };
  globalThis.__manifest = manifest;

  for (const notebook of (config.notebooks ?? []).map(normalizeNotebook)) {
    const key = notebookKey(notebook);
    let entry = manifest.notebooks.find((item) => item.key === key || sameSubjectPath(item.subjectPath, notebook.subjectPath));
    if (!entry) {
      entry = {
        key,
        name: notebook.name,
        subjectPath: notebook.subjectPath,
        removeAnuladas: notebook.removeAnuladas !== false,
        folderName: config.folderName,
        questionCount: notebook.questionCount,
        planQuestionCount: notebook.planQuestionCount ?? notebook.questionCount ?? null,
        limitToQuestionCount: notebook.limitToQuestionCount ?? null,
        limitedRandomSample: notebook.limitedRandomSample === true,
        planInspectedAt: notebook.planInspectedAt ?? null,
        planReportPath: notebook.planReportPath ?? null,
        files: [],
        createdAt: new Date().toISOString(),
      };
      manifest.notebooks.push(entry);
    }
    entry.planQuestionCount = entry.planQuestionCount ?? notebook.planQuestionCount ?? notebook.questionCount ?? null;
    entry.limitToQuestionCount = entry.limitToQuestionCount ?? notebook.limitToQuestionCount ?? null;
    entry.limitedRandomSample = entry.limitedRandomSample === true || notebook.limitedRandomSample === true;
    entry.planInspectedAt = entry.planInspectedAt ?? notebook.planInspectedAt ?? null;
    entry.planReportPath = entry.planReportPath ?? notebook.planReportPath ?? null;
    entry.questionCount = entry.questionCount ?? notebook.questionCount ?? notebook.planQuestionCount ?? null;
    if (entry.url && !isNotebookUrl(entry.url)) {
      entry.lastError = `URL invalida de caderno descartada: ${entry.url}`;
      entry.url = null;
      entry.cadernoId = null;
      entry.updatedAt = new Date().toISOString();
      await writeJson(manifestPath, manifest);
    }

    while (true) {
      try {
        if (!onlyPrint && !entry.url && entry.completed !== true) {
          console.log(`\nCriando caderno: ${entry.name}`);
          Object.assign(entry, await createNotebook(page, config, notebook, dryRun), { updatedAt: new Date().toISOString() });
          entry.lastError = null;
          entry.lastErrorAt = null;
          await writeJson(manifestPath, manifest);
        }

        if (!onlyCreate && entry.url) {
          await reconcileNotebookFiles(entry, config, config.outputDir);
          await writeJson(manifestPath, manifest);
          if (entry.completed) {
            console.log(`Caderno ja baixado: ${entry.name} (${entry.files?.length ?? 0} PDFs). Pulando.`);
            break;
          }
          await withPrintPage(context, config, async (printPage) => {
            await printNotebook(printPage, config, entry, config.outputDir, dryRun);
          });
          await reconcileNotebookFiles(entry, config, config.outputDir);
          entry.lastError = null;
          entry.lastErrorAt = null;
          await writeJson(manifestPath, manifest);
        }
        break;
      } catch (error) {
        if (isBrowserClosedError(error)) {
          entry.lastError = `Pagina de impressao fechada durante o download: ${error?.message ?? String(error)}`;
          entry.lastErrorAt = new Date().toISOString();
          await writeJson(manifestPath, manifest);
          console.warn(`Falha no caderno "${entry.name}": ${entry.lastError}`);
          if (config.continueOnNotebookError === false) throw error;
          try {
            const probePage = await context.newPage();
            await probePage.close().catch(() => {});
          } catch {
            throw error;
          }
          break;
        }
        if (error?.humanVerificationRecorded || (await isSecurityCheck(page))) {
          entry.lastError = "TecConcursos pediu verificacao humana.";
          entry.lastErrorAt = new Date().toISOString();
          entry.pausedForHumanVerification = true;
          await writeJson(manifestPath, manifest);
          await waitForHumanVerification(page, error?.humanVerificationRecorded === true);
          entry.pausedForHumanVerification = false;
          await writeJson(manifestPath, manifest);
          continue;
        }

        entry.lastError = error?.message ?? String(error);
        entry.lastErrorAt = new Date().toISOString();
        await writeJson(manifestPath, manifest);
        await dumpDebugState(page, config.outputDir, `download-failure-${entry.name}`).catch(() => {});
        console.warn(`Falha no caderno "${entry.name}": ${entry.lastError}`);
        if (config.continueOnNotebookError === false) throw error;
        break;
      }
    }
  }

  console.log("\nDownload finalizado.");
}

async function walkFiles(rootDir) {
  if (!(await exists(rootDir))) return [];
  const entries = await readdir(rootDir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(fullPath)));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

async function checkDownloads(config, manifestPath, minPdfBytes = 1024, configArg = "config.local.json") {
  const manifest = (await readJson(manifestPath, { source: "tecconcursos", notebooks: [] })) ?? { source: "tecconcursos", notebooks: [] };
  const notebooks = (config.notebooks ?? []).map(normalizeNotebook);
  const expectedPdfPaths = new Set();
  const report = {
    checkedAt: new Date().toISOString(),
    outputDir: config.outputDir,
    manifestPath,
    batchSize: config.batchSize,
    minPdfBytes,
    validatePdfContent: shouldValidateExistingPdfContent(config),
    configNotebookCount: notebooks.length,
    manifestNotebookCount: manifest.notebooks?.length ?? 0,
    completedNotebookCount: 0,
    incompleteNotebookCount: 0,
    missingNotebookCount: 0,
    missingRangeCount: 0,
    missingQuestionCount: 0,
    smallPdfCount: 0,
    partialPdfCount: 0,
    unknownTotalCount: 0,
    orphanPdfCount: 0,
    issues: [],
  };

  for (const notebook of notebooks) {
    const key = notebookKey(notebook);
    const entry = manifest.notebooks?.find((item) => item.key === key || sameSubjectPath(item.subjectPath, notebook.subjectPath));
    if (!entry) {
      const total = notebook.questionCount ?? notebook.planQuestionCount ?? null;
      const ranges = total ? expectedRanges(total, config.batchSize) : [];
      report.missingNotebookCount += 1;
      report.incompleteNotebookCount += 1;
      report.missingRangeCount += ranges.length;
      report.missingQuestionCount += total ?? 0;
      report.issues.push({
        type: "missing_manifest_entry",
        notebook: notebook.name,
        subjectPath: notebook.subjectPath ?? [],
        expectedQuestionCount: total,
        expectedRangeCount: ranges.length,
      });
      continue;
    }

    const total = entry.total ?? entry.count ?? entry.questionCount ?? notebook.questionCount ?? notebook.planQuestionCount;
    if (!total) {
      report.unknownTotalCount += 1;
      report.incompleteNotebookCount += 1;
      report.issues.push({
        type: "unknown_total",
        notebook: entry.name,
        url: entry.url ?? null,
      });
      continue;
    }

    let notebookMissingRanges = 0;
    let notebookSmallPdfs = 0;
    let notebookPartialPdfs = 0;
    let notebookDownloadedQuestions = 0;
    const validCoverage = [];
    const candidateByRange = new Map();
    const canonicalRanges = expectedRanges(total, config.batchSize);

    for (const file of entry.files ?? []) {
      if (Number.isFinite(file.start) && Number.isFinite(file.end)) {
        const isCanonicalRange = canonicalRanges
          .some((range) => range.start === file.start && range.end === file.end);
        if (!isCanonicalRange && !shouldAllowSplitPrintRanges(config)) continue;
        candidateByRange.set(`${file.start}-${file.end}`, file);
      }
    }
    for (const range of canonicalRanges) {
      const fileName = expectedFileName(entry.name, range.start, range.end);
      const expectedPath = path.join(notebookDirForEntry(config.outputDir, entry), fileName);
      if (await exists(expectedPath)) {
        candidateByRange.set(`${range.start}-${range.end}`, {
          ...range,
          questionCount: rangeQuestionCount(range),
          fileName,
          filePath: expectedPath,
        });
      }
    }

    for (const candidateFile of candidateByRange.values()) {
      const range = { start: candidateFile.start, end: candidateFile.end };
      const expectedPath = candidateFile.filePath ?? path.join(
        notebookDirForEntry(config.outputDir, entry),
        candidateFile.fileName ?? expectedFileName(entry.name, range.start, range.end)
      );
      const candidates = [...new Set([candidateFile.filePath, expectedPath].filter(Boolean))];
      candidates.forEach((candidate) => expectedPdfPaths.add(path.resolve(candidate)));

      let foundPath = null;
      let foundSize = 0;
      for (const candidate of candidates) {
        const size = await fileSize(candidate);
        if (size > foundSize) {
          foundPath = candidate;
          foundSize = size;
        }
      }

      const questionCount = rangeQuestionCount(range);
      if (!foundPath || foundSize <= 0) {
        continue;
      } else if (foundSize < minPdfBytes) {
        notebookSmallPdfs += 1;
        report.smallPdfCount += 1;
        report.issues.push({
          type: "small_pdf",
          notebook: entry.name,
          range: `${range.start}-${range.end}`,
          filePath: foundPath,
          fileSize: foundSize,
          minPdfBytes,
          url: entry.url ?? null,
        });
      } else {
        if (shouldValidateExistingPdfContent(config)) {
          try {
            await validateSavedPdfQuestionCount(
              foundPath,
              questionCount,
              config,
              `${entry.name} questoes ${range.start}-${range.end} existente`
            );
          } catch (error) {
            notebookPartialPdfs += 1;
            report.partialPdfCount = (report.partialPdfCount ?? 0) + 1;
            report.issues.push({
              type: "partial_pdf",
              notebook: entry.name,
              range: `${range.start}-${range.end}`,
              filePath: foundPath,
              fileSize: foundSize,
              expectedQuestionCount: questionCount,
              error: error?.message ?? String(error),
              url: entry.url ?? null,
            });
            continue;
          }
        }
        validCoverage.push({ start: range.start, end: range.end });
      }
    }

    const missingCoverage = missingRangesFromCoverage(total, validCoverage, config.batchSize);
    for (const range of missingCoverage) {
      const questionCount = rangeQuestionCount(range);
      notebookMissingRanges += 1;
      report.missingRangeCount += 1;
      report.missingQuestionCount += questionCount;
      report.issues.push({
        type: "missing_pdf",
        notebook: entry.name,
        range: `${range.start}-${range.end}`,
        expectedPath: path.join(
          notebookDirForEntry(config.outputDir, entry),
          expectedFileName(entry.name, range.start, range.end)
        ),
        url: entry.url ?? null,
      });
    }
    notebookDownloadedQuestions = mergeCoverageIntervals(validCoverage)
      .reduce((sum, range) => sum + rangeQuestionCount(range), 0);

    if (notebookMissingRanges === 0 && notebookSmallPdfs === 0 && notebookPartialPdfs === 0) {
      report.completedNotebookCount += 1;
    } else {
      report.incompleteNotebookCount += 1;
    }

    entry.audit = {
      expectedQuestionCount: total,
      downloadedQuestionCount: notebookDownloadedQuestions,
      expectedRangeCount: canonicalRanges.length,
      missingRangeCount: notebookMissingRanges,
      smallPdfCount: notebookSmallPdfs,
      partialPdfCount: notebookPartialPdfs,
    };
  }

  const pdfFiles = (await walkFiles(config.outputDir)).filter((filePath) => filePath.toLowerCase().endsWith(".pdf"));
  const orphanPdfs = pdfFiles.filter((filePath) => !expectedPdfPaths.has(path.resolve(filePath)));
  report.orphanPdfCount = orphanPdfs.length;
  for (const filePath of orphanPdfs.slice(0, 100)) {
    report.issues.push({ type: "orphan_pdf", filePath, fileSize: await fileSize(filePath) });
  }

  const reportPath = path.join(config.outputDir, "download-check-report.json");
  let writtenReportPath = reportPath;
  let reportWritten = false;
  let reportWriteError = null;
  try {
    await writeJson(reportPath, report);
    reportWritten = true;
  } catch (error) {
    reportWriteError = error?.message ?? String(error);
    writtenReportPath = path.join(process.cwd(), "download-check-report.json");
    try {
      await writeJson(writtenReportPath, report);
      reportWritten = true;
    } catch (fallbackError) {
      reportWriteError = `${reportWriteError}; fallback ${writtenReportPath}: ${fallbackError?.message ?? String(fallbackError)}`;
    }
  }

  console.log(`\nChecagem concluida: ${report.completedNotebookCount}/${report.configNotebookCount} cadernos completos.`);
  console.log(`Manifesto: ${report.manifestNotebookCount}/${report.configNotebookCount} cadernos registrados.`);
  console.log(`PDFs faltando: ${report.missingRangeCount} ranges (${report.missingQuestionCount} questoes estimadas).`);
  const partialPdfSummary = report.validatePdfContent ? String(report.partialPdfCount) : "nao verificado";
  console.log(`PDFs pequenos/suspeitos: ${report.smallPdfCount}. PDFs parciais: ${partialPdfSummary}. PDFs fora do manifesto esperado: ${report.orphanPdfCount}.`);
  if (report.missingNotebookCount > 0) {
    console.log(
      `Cadernos sem entrada no manifesto: ${report.missingNotebookCount}. Rode o comando de download para criar/baixar esses cadernos; check:downloads nao abre navegador.`
    );
  }
  if (reportWritten) {
    console.log(`Relatorio: ${writtenReportPath}`);
  } else {
    console.warn(`Nao consegui gravar o relatorio em ${reportPath}: ${reportWriteError}`);
  }

  const blockingIssues = report.issues.filter((issue) => issue.type !== "orphan_pdf");
  if (blockingIssues.length) {
    const issuePriority = { missing_manifest_entry: 0, unknown_total: 1, missing_pdf: 2, small_pdf: 3 };
    const sortedBlockingIssues = [...blockingIssues].sort((a, b) => {
      const priority = (issuePriority[a.type] ?? 99) - (issuePriority[b.type] ?? 99);
      if (priority !== 0) return priority;
      return String(a.notebook ?? a.filePath ?? "").localeCompare(String(b.notebook ?? b.filePath ?? ""));
    });
    console.log("\nPrimeiras pendencias:");
    for (const issue of sortedBlockingIssues.slice(0, 25)) {
      if (issue.type === "missing_pdf") {
        console.log(`- Faltando ${issue.notebook} questoes ${issue.range}`);
      } else if (issue.type === "small_pdf") {
        console.log(`- PDF suspeito ${issue.notebook} questoes ${issue.range}: ${issue.fileSize} bytes`);
      } else if (issue.type === "missing_manifest_entry") {
        console.log(
          `- Caderno ainda nao registrado no manifesto: ${issue.notebook} (${issue.expectedRangeCount ?? "?"} ranges, ${issue.expectedQuestionCount ?? "?"} questoes)`
        );
      } else {
        console.log(`- ${issue.type}: ${issue.notebook ?? issue.filePath ?? ""}`);
      }
    }
    console.log("\nACAO NECESSARIA:");
    console.log("Este comando foi apenas uma checagem e nao abre navegador.");
    console.log("Para corrigir as pendencias, rode o download/resume:");
    console.log(`npm.cmd run download -- --config ${configArg} --target-path "${config.outputDir}"`);
    process.exitCode = 1;
  }
}

async function loadConfig(args) {
  const toolDir = path.resolve(__dirname, "..");
  const configPath = path.resolve(toolDir, args.config);
  const config = await readJson(configPath);
  if (!config) throw new Error(`Config nao encontrado: ${configPath}.`);

  const configuredOutputDir = resolveFromToolDir(toolDir, config.outputDir ?? "../../data/tecconcursos");
  config.baseUrl = config.baseUrl?.replace(/\/$/, "") ?? "https://www.tecconcursos.com.br";
  config.folderName = config.folderName ?? "todos-download";
  config.batchSize = Number(config.batchSize ?? 200);
  config.maxQuestionsPerNotebook = Number(config.maxQuestionsPerNotebook ?? 30000);
  config.delayMs = Number(config.delayMs ?? 1500);
  config.outputDir = args["target-path"]
    ? path.resolve(args["target-path"])
    : resolveFromToolDir(toolDir, config.outputDir ?? "../../data/tecconcursos");
  config.profileDir = resolveFromToolDir(toolDir, config.profileDir ?? "../../.playwright/tecconcursos-profile");
  config.notebooks = (config.notebooks ?? []).map(normalizeNotebook);
  if (config.rootNotebooks) config.rootNotebooks = config.rootNotebooks.map(normalizeNotebook);
  await hydrateNotebookCountsFromPlanReports(config, [configuredOutputDir, config.outputDir]);

  await mkdir(config.outputDir, { recursive: true });
  await mkdir(config.profileDir, { recursive: true });
  return { config, configPath };
}

async function main() {
  const args = parseCli();
  const { config, configPath } = await loadConfig(args);
  const manifestPath = path.join(config.outputDir, "manifest.json");

  if (args.command === "check") {
    const checkConfig = { ...config, validateExistingPdfContent: args["validate-pdf-content"] === true };
    await checkDownloads(checkConfig, manifestPath, Number(args["min-pdf-bytes"] ?? 1024), args.config);
    return;
  }

  const context = await chromium.launchPersistentContext(config.profileDir, {
    headless: false,
    acceptDownloads: true,
    viewport: { width: 1440, height: 1000 },
  });
  const page = context.pages()[0] ?? (await context.newPage());

  try {
    await page.goto(`${config.baseUrl}/questoes/pastas`, { waitUntil: "domcontentloaded" });
    await waitForOperator("Confirme que voce esta logado no TecConcursos.");

    if (args.command === "plan") {
      await planDownloadTargets(page, config, configPath);
      return;
    }

    await runDownload(page, context, config, manifestPath, args["dry-run"], args["only-create"], args["only-print"]);
  } finally {
    await context.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
