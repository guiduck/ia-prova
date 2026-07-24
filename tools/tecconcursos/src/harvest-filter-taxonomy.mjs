#!/usr/bin/env node
import { access, appendFile, copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import process from "node:process";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const DEFAULT_CONFIG = "filter-harvest.example.json";
const DEFAULT_FAMILIES = ["Orgao e cargo", "Banca"];
const DEFAULT_SEARCH_TERMS = ["petrobras", "bacen", "banco", "pref boa", "analista", "sistemas operacionais", "cesgranrio", "cespe"];
const DEFAULT_BOUNDS = { maxTerms: 8, maxNodesPerFamilyTerm: 25, maxDepth: 3, totalNodeLimit: 200, maxScrollRounds: 20 };
const toolDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseCli() {
  return parseArgs({
    options: {
      config: { type: "string", short: "c", default: DEFAULT_CONFIG },
      output: { type: "string", short: "o" },
      resume: { type: "boolean", default: true },
      "no-resume": { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "list-config": { type: "boolean", default: false },
      families: { type: "string" },
      family: { type: "string" },
      "max-terms": { type: "string" },
      "max-nodes": { type: "string" },
      "max-depth": { type: "string" },
      "total-node-limit": { type: "string" },
      "max-scroll-rounds": { type: "string" },
      "use-search": { type: "boolean", default: false },
      headless: { type: "boolean" }
    }
  }).values;
}

async function main() {
  const cli = parseCli();
  const config = await loadConfig(cli.config);
  const effective = buildEffectiveConfig(config, cli);
  if (cli["list-config"]) return console.log(JSON.stringify(effective, null, 2));

  const snapshot = cli["dry-run"] ? buildDryRunSnapshot(effective) : await runBrowserHarvest(effective);
  await writeRunArtifacts(effective, snapshot);
  console.log(`${cli["dry-run"] ? "Synthetic dry-run (mock, no TecConcursos capture)" : "TecConcursos browser harvest"} snapshot written for run ${snapshot.runId}: ${snapshot.nodes.length} node(s).`);
}

async function loadConfig(configPath) {
  const resolved = resolveFromToolDir(configPath);
  if (!(await exists(resolved))) throw new Error(`Config file not found: ${resolved}`);
  return JSON.parse(await readFile(resolved, "utf8"));
}

function buildEffectiveConfig(config, cli) {
  const bounds = { ...DEFAULT_BOUNDS, ...(config.bounds ?? {}) };
  applyNumericOverride(bounds, "maxTerms", cli["max-terms"]);
  applyNumericOverride(bounds, "maxNodesPerFamilyTerm", cli["max-nodes"]);
  applyNumericOverride(bounds, "maxDepth", cli["max-depth"]);
  applyNumericOverride(bounds, "totalNodeLimit", cli["total-node-limit"]);
  applyNumericOverride(bounds, "maxScrollRounds", cli["max-scroll-rounds"]);
  return {
    runId: `${cli["dry-run"] ? "filter-harvest-dry-run-mock" : "filter-harvest"}-${new Date().toISOString().replace(/[:.]/g, "-")}`,
    baseUrl: config.baseUrl ?? "https://www.tecconcursos.com.br",
    filterPath: config.filterPath ?? "/questoes/filtrar",
    profileDir: resolveFromToolDir(config.profileDir ?? "../../.playwright/tecconcursos-profile"),
    outputDir: resolveFromToolDir(cli.output ?? config.outputDir ?? "D:/ia-prova-data/tecconcursos/filter-harvest"),
    logDir: resolveFromToolDir(config.logDir ?? "D:/ia-prova-logs/tecconcursos-filter-harvest"),
    headless: cli.headless ?? config.headless ?? false,
    resume: cli["no-resume"] ? false : (cli.resume ?? config.resume ?? true),
    delayMs: Number(config.delayMs ?? 300),
    families: parseFamilyOverride(cli.families ?? cli.family) ?? (config.families?.length ? config.families : DEFAULT_FAMILIES).slice(),
    secondaryFamilies: config.secondaryFamilies ?? [],
    searchTerms: cli["use-search"] ? (config.searchTerms?.length ? config.searchTerms : DEFAULT_SEARCH_TERMS).slice(0, bounds.maxTerms) : [null],
    useSearch: Boolean(cli["use-search"]),
    bounds
  };
}

async function runBrowserHarvest(config) {
  const progress = await loadProgress(config);
  const harvestState = config.resume ? await loadHarvestState(config) : createEmptyHarvestState();
  if (harvestState.resumed) await saveHarvestState(config, harvestState);
  const browserContext = await chromium.launchPersistentContext(config.profileDir, {
    headless: config.headless,
    viewport: { width: 1440, height: 1000 }
  });
  try {
    const page = browserContext.pages()[0] ?? await browserContext.newPage();
    const url = new URL(config.filterPath, config.baseUrl).toString();
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await logEvent(config, "page_opened", { url: page.url(), title: await page.title().catch(() => "") });
    await writeDebugArtifacts(page, config, "initial-page", "before-confirm");
    await confirmOperatorReady(page.url());
    await logEvent(config, "operator_confirmed", { url: page.url(), title: await page.title().catch(() => "") });
    const capturedAt = new Date().toISOString();
    const nodes = [];
    const warnings = [];
    const seen = new Set(progress?.seenNodeKeys ?? []);
    let duplicates = 0;
    const extractionSummaries = [];

    for (const family of config.families) {
      for (const searchTerm of config.searchTerms) {
        if (nodes.length >= config.bounds.totalNodeLimit) {
          warnings.push("total_node_limit_reached");
          break;
        }
        await pauseIfHumanVerification(page, config);
        const familyState = getFamilyHarvestState(harvestState, family);
        await logEvent(config, "family_search_started", { family, searchTerm, url: page.url(), capturedSoFar: nodes.length, resumedNodes: familyState.nodes.length });
        const visibleNodes = await captureVisibleNodes(page, { family, searchTerm, config, capturedAt, resumeKeys: familyState.pathKeys });
        await logEvent(config, "family_search_completed", { family, searchTerm, visibleNodes: visibleNodes.length, capturedSoFar: nodes.length, url: page.url() });
        extractionSummaries.push(buildExtractionSummary({ family, searchTerm, nodes: visibleNodes }));
        const bounded = takeRepresentativeNodes(visibleNodes, config.bounds.maxNodesPerFamilyTerm);
        if (visibleNodes.length > bounded.length || visibleNodes.length >= config.bounds.maxNodesPerFamilyTerm) warnings.push(`node_limit_reached:${family}:${searchTerm}`);
        if (bounded.length === 0) warnings.push(`empty_search_results:${family}:${searchTerm}`);
        for (const node of bounded) {
          const key = nodeIdentity(node);
          if (seen.has(key)) {
            duplicates += 1;
            continue;
          }
          seen.add(key);
          nodes.push(node);
          addNodeToHarvestState(familyState, node);
          if (nodes.length >= config.bounds.totalNodeLimit) break;
        }
        await saveHarvestState(config, harvestState);
        await saveProgress(config, { family, searchTerm, capturedCount: nodes.length, resumedCount: familyState.nodes.length - nodes.length, cumulativeCount: familyState.nodes.length, duplicateCount: duplicates, lastUrl: page.url(), warnings, seenNodeKeys: [...seen] });
        await wait(config.delayMs);
      }
    }

    const snapshotNodes = config.resume ? mergeSnapshotNodesForFamilies(harvestState, config.families, nodes) : nodes;
    return makeSnapshot(config, { capturedAt, sourceUrl: url, nodes: snapshotNodes, warnings, diagnostics: { mode: "browser", resumed: Boolean(progress) || harvestState.resumed, newNodes: nodes.length, duplicates, extractionSummaries } });
  } finally {
    await browserContext.close();
  }
}


function takeRepresentativeNodes(nodes, limit) {
  if (!Number.isFinite(limit) || limit <= 0 || nodes.length <= limit) return nodes;
  if (limit === 1) return [nodes[0]];
  const selected = [];
  const seenIndexes = new Set();
  for (let position = 0; position < limit; position += 1) {
    const index = Math.round((position * (nodes.length - 1)) / (limit - 1));
    if (seenIndexes.has(index)) continue;
    seenIndexes.add(index);
    selected.push(nodes[index]);
  }
  return selected.filter(Boolean);
}

function buildExtractionSummary({ family, searchTerm, nodes }) {
  const labels = nodes.map((node) => node.rawLabel);
  return {
    family,
    searchTerm,
    extractedCount: nodes.length,
    firstLabels: labels.slice(0, 5),
    middleLabels: labels.length ? labels.slice(Math.max(0, Math.floor(labels.length / 2) - 2), Math.floor(labels.length / 2) + 3) : [],
    lastLabels: labels.slice(-5)
  };
}
async function captureVisibleNodes(page, { family, searchTerm, config, capturedAt, resumeKeys = [] }) {
  await writeDebugArtifacts(page, config, `${family}-${searchTerm ?? "tree"}`, "before-section-read");
  const sectionAliases = sectionAliasesForFamily(family);
  const menuAliases = menuAliasesForFamily(family);
  const hierarchical = shouldHarvestHierarchy(family);
  const activation = await activateFilterFamily(page, menuAliases, config);
  await wait(config.delayMs);
  const selectorSummary = await collectPageDiagnostics(page, searchTerm ?? "tree-read");
  const harvestedNodes = await page.evaluate(async ({
    family,
    sectionAliases,
    searchTerm,
    sourceUrl,
    capturedAt,
    useSearch,
    maxScrollRounds,
    maxDepth,
    maxNodesPerFamilyTerm,
    hierarchical,
    resumeKeys
  }) => {
    const normalize = (value) => String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    const exactTitles = sectionAliases.map(normalize);
    const isVisible = (element) => {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    };
    const roots = [...document.querySelectorAll(".gerador-buscador")];
    const matchingRoots = roots.filter((candidate) => {
      const haystack = normalize(candidate.getAttribute("titulo") || candidate.textContent || "");
      return exactTitles.some((title) => haystack.includes(title));
    });
    const root = matchingRoots.find(isVisible) || matchingRoots[0];
    if (!root) return [];

    const search = normalize(searchTerm || "");
    const searchLink = [...root.querySelectorAll("a, button, span")].find((element) => normalize(element.textContent || "") === "pesquisar por nome");
    if (useSearch && searchLink) searchLink.click();
    await new Promise((resolve) => setTimeout(resolve, 250));

    const input = root.querySelector("input");
    if (useSearch && input && searchTerm) {
      input.value = searchTerm;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    const scroller = [...root.querySelectorAll(".arvore-wrapper-canvas, .arvore-wrapper, .arvore")].find(isVisible) || root;
    const seen = new Set(resumeKeys ?? []);
    const collected = [];
    const maxCollected = Math.max(1, Number(maxNodesPerFamilyTerm) || Number.MAX_SAFE_INTEGER);

    const nameForItem = (item) => {
      const direct = item.querySelector(":scope > .arvore-item-conteudo .arvore-item-nome")
        || item.querySelector(":scope > .arvore-item-icone-nome-wrap .arvore-item-nome")
        || item.querySelector(":scope > .arvore-item-nome")
        || item.querySelector(".arvore-item-nome");
      return (direct?.textContent || "").replace(/\s+/g, " ").trim();
    };
    const pathForItem = (item, rawLabel) => {
      const parentLabels = [];
      let parent = item.parentElement?.closest(".arvore-item");
      while (parent && root.contains(parent)) {
        const parentName = nameForItem(parent);
        if (parentName) parentLabels.unshift(parentName);
        parent = parent.parentElement?.closest(".arvore-item");
      }
      return {
        path: [family, ...parentLabels, rawLabel],
        parentPath: [family, ...parentLabels],
        depth: parentLabels.length + 1
      };
    };
    const itemKey = (path) => path.map(normalize).join(" > ");
    const collect = (limit = maxCollected) => {
      for (const element of root.querySelectorAll(".arvore-item-nome")) {
        if (collected.length >= limit) break;
        const item = element.closest(".arvore-item") || element.closest("li") || element;
        const rawLabel = nameForItem(item) || (element.textContent || "").replace(/\s+/g, " ").trim();
        if (!rawLabel) continue;
        const normalizedLabel = normalize(rawLabel);
        if (normalizedLabel.startsWith("todo o conteudo de")) continue;
        if (search && useSearch && !normalizedLabel.includes(search)) continue;
        const { path, parentPath, depth } = pathForItem(item, rawLabel);
        if (hierarchical && depth > maxDepth) continue;
        const key = itemKey(path);
        if (seen.has(key)) continue;
        seen.add(key);
        collected.push({
          filterKind: family,
          rawLabel,
          normalizedLabel,
          path,
          parentPath,
          searchTerm: useSearch ? searchTerm : undefined,
          sourceUrl,
          uiKey: item.getAttribute("id") || item.getAttribute("data-id") || item.getAttribute("data-value") || undefined,
          capturedAt,
          diagnostics: {
            selector: ".gerador-buscador .arvore-item-nome",
            sectionAliases,
            useSearch,
            hierarchical,
            depth,
            className: typeof item.className === "string" ? item.className : undefined
          }
        });
      }
    };
    const itemsByCollectedPath = () => {
      const map = new Map();
      for (const item of root.querySelectorAll(".arvore-item")) {
        const rawLabel = nameForItem(item);
        if (!rawLabel) continue;
        const { path } = pathForItem(item, rawLabel);
        map.set(itemKey(path), item);
      }
      return map;
    };
    const clickToggle = async (item) => {
      item.scrollIntoView({ block: "center", inline: "nearest" });
      await new Promise((resolve) => setTimeout(resolve, 80));
      const toggle = item.querySelector(":scope > .arvore-item-conteudo .arvore-item-icone")
        || item.querySelector(":scope > .arvore-item-icone-nome-wrap .arvore-item-icone")
        || item.querySelector(":scope .arvore-item-icone");
      if (!toggle || !String(item.className || "").includes("arvore-item-pasta")) return false;
      const target = toggle;
      const rect = target.getBoundingClientRect();
      const eventInit = {
        bubbles: true,
        clientX: rect.left + Math.min(12, Math.max(4, rect.width / 2)),
        clientY: rect.top + rect.height / 2
      };
      target.dispatchEvent(new MouseEvent("mousedown", eventInit));
      target.dispatchEvent(new MouseEvent("mouseup", eventInit));
      target.dispatchEvent(new MouseEvent("click", eventInit));
      await new Promise((resolve) => setTimeout(resolve, 250));
      return true;
    };

    if (!hierarchical) {
      collect(maxCollected);
      for (let round = 0; round < maxScrollRounds && collected.length < maxCollected; round += 1) {
        const before = collected.length;
        scroller.scrollTop = scroller.scrollHeight;
        scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 250));
        collect(maxCollected);
        if (collected.length === before) break;
      }
    }

    if (hierarchical) {
      const expanded = new Set();
      let idleRounds = 0;
      let previousScrollTop = -1;

      for (let round = 0; round < maxScrollRounds && collected.length < maxCollected; round += 1) {
        const before = collected.length;
        collect(maxCollected);

        const visibleItems = [...root.querySelectorAll(".arvore-item")]
          .filter(isVisible)
          .map((item) => {
            const rawLabel = nameForItem(item);
            if (!rawLabel) return null;
            const { path, depth } = pathForItem(item, rawLabel);
            const className = String(item.className || "");
            const expandable = className.includes("arvore-item-pasta") && !className.includes("arvore-pasta-expandida");
            return { item, key: itemKey(path), depth, expandable };
          })
          .filter(Boolean)
          .filter(({ key, depth, expandable }) => expandable && depth < maxDepth && !expanded.has(key))
          .slice(0, 25);

        for (const visibleItem of visibleItems) {
          if (collected.length >= maxCollected) break;
          expanded.add(visibleItem.key);
          const clicked = await clickToggle(visibleItem.item);
          if (clicked) collect(maxCollected);
        }

        const currentScrollTop = scroller.scrollTop;
        const step = Math.max(120, Math.floor((scroller.clientHeight || 400) * 0.75));
        scroller.scrollTop = currentScrollTop + step;
        scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 300));

        const moved = scroller.scrollTop !== currentScrollTop && scroller.scrollTop !== previousScrollTop;
        const changed = collected.length > before;
        previousScrollTop = scroller.scrollTop;
        idleRounds = moved || changed ? 0 : idleRounds + 1;
        if (idleRounds >= 3) break;
      }
    }    return collected;
  }, {
    family,
    sectionAliases,
    searchTerm,
    sourceUrl: page.url(),
    capturedAt,
    useSearch: config.useSearch,
    maxScrollRounds: config.bounds.maxScrollRounds ?? 20,
    maxDepth: config.bounds.maxDepth ?? 3,
    maxNodesPerFamilyTerm: config.bounds.maxNodesPerFamilyTerm ?? 25,
    hierarchical,
    resumeKeys
  });

  await logEvent(config, "section_tree_extracted", {
    family,
    sectionAliases,
    searchTerm,
    useSearch: config.useSearch,
    hierarchical,
    activation,
    count: harvestedNodes.length,
    sampleLabels: harvestedNodes.slice(0, 20).map((node) => node.rawLabel),
    samplePaths: harvestedNodes.slice(0, 20).map((node) => node.path),
    selectorSummary: {
      counts: selectorSummary.counts,
      bodyTextStart: selectorSummary.bodyTextStart?.slice(0, 300)
    }
  });
  await writeDebugArtifacts(page, config, `${family}-${searchTerm ?? "tree"}`, "after-section-read");
  return harvestedNodes;
}

function shouldHarvestHierarchy(family) {
  const normalized = normalizeText(family);
  return normalized.includes("orgao") || normalized.includes("cargo");
}
async function activateFilterFamily(page, menuAliases, config) {
  const result = await page.evaluate(async (menuAliases) => {
    const normalize = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
    const targets = menuAliases.map(normalize);
    const candidates = [...document.querySelectorAll("a, button, li, span, div")]
      .filter((element) => targets.includes(normalize(element.textContent || "")))
      .filter((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
      })
      .sort((a, b) => {
        const aRect = a.getBoundingClientRect();
        const bRect = b.getBoundingClientRect();
        return aRect.left - bRect.left || aRect.top - bRect.top;
      });
    const element = candidates[0];
    if (!element) return { clicked: false, menuAliases, candidates: 0 };
    const rect = element.getBoundingClientRect();
    const eventInit = { bubbles: true, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
    element.dispatchEvent(new MouseEvent("mousedown", eventInit));
    element.dispatchEvent(new MouseEvent("mouseup", eventInit));
    element.dispatchEvent(new MouseEvent("click", eventInit));
    await new Promise((resolve) => setTimeout(resolve, 500));
    return { clicked: true, menuAliases, candidates: candidates.length, clickedText: (element.textContent || "").replace(/\s+/g, " ").trim() };
  }, menuAliases).catch((error) => ({ clicked: false, menuAliases, error: error instanceof Error ? error.message : String(error) }));
  await logEvent(config, "family_activated", result);
  return result;
}

function menuAliasesForFamily(family) {
  const normalized = normalizeText(family);
  if (normalized.includes("materia")) return ["materia e assunto", "materias e assuntos"];
  if (normalized.includes("banca")) return ["banca", "bancas"];
  if (normalized.includes("orgao") || normalized.includes("cargo")) return ["orgao e cargo", "orgaos e cargos"];
  if (normalized.includes("ano")) return ["ano", "anos"];
  if (normalized.includes("area")) return ["area carreira", "areas"];
  return [family];
}

function sectionAliasesForFamily(family) {
  const normalized = normalizeText(family);
  if (normalized.includes("materia")) return ["materias e assuntos", "materia e assunto"];
  if (normalized.includes("banca")) return ["bancas", "banca"];
  if (normalized.includes("orgao") || normalized.includes("cargo")) return ["orgaos e cargos", "orgao e cargo"];
  if (normalized.includes("ano")) return ["anos", "ano"];
  if (normalized.includes("area")) return ["areas", "area carreira"];
  return [family];
}

async function collectPageDiagnostics(page, searchTerm) {
  return page.evaluate((searchTerm) => {
    const textOf = (element) => (element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 220);
    const visible = (element) => {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };
    const selectors = ["input", "label", "button", "a", "[role=treeitem]", "[role=option]", "li", ".jstree-node", ".arvore-item", "[class*=arvore]", "[class*=filtro]"];
    return {
      title: document.title,
      location: window.location.href,
      bodyTextStart: textOf(document.body).slice(0, 1000),
      searchTerm,
      counts: Object.fromEntries(selectors.map((selector) => [selector, document.querySelectorAll(selector).length])),
      visibleSamples: selectors.map((selector) => ({
        selector,
        samples: [...document.querySelectorAll(selector)].filter(visible).slice(0, 12).map((element) => ({
          tag: element.tagName.toLowerCase(),
          id: element.id || undefined,
          className: typeof element.className === "string" ? element.className.slice(0, 120) : undefined,
          placeholder: element.getAttribute("placeholder") || undefined,
          role: element.getAttribute("role") || undefined,
          text: textOf(element)
        }))
      }))
    };
  }, searchTerm).catch((error) => ({ error: error instanceof Error ? error.message : String(error) }));
}

async function writeDebugArtifacts(page, config, label, stage) {
  const safeLabel = slugify(`${label}-${stage}`) || "debug";
  const debugDir = path.join(config.outputDir, "runs", config.runId, "debug");
  await mkdir(debugDir, { recursive: true });
  const basePath = path.join(debugDir, safeLabel);
  await page.screenshot({ path: `${basePath}.png`, fullPage: true }).catch(() => undefined);
  const html = await page.content().catch(() => "");
  if (html) await writeFile(`${basePath}.html`, html, "utf8");
}

async function logEvent(config, event, data = {}) {
  await mkdir(config.logDir, { recursive: true });
  const record = { timestamp: new Date().toISOString(), runId: config.runId, event, ...data };
  await appendFile(path.join(config.logDir, `${config.runId}-events.jsonl`), `${JSON.stringify(record)}\n`, "utf8");
  console.log(`[harvest:${event}] ${JSON.stringify(data)}`);
}
function buildDryRunSnapshot(config) {
  const capturedAt = new Date().toISOString();
  const sourceUrl = `dry-run://mocked-tecconcursos-filter-harvest${config.filterPath}`;
  const nodes = config.families.flatMap((family) => config.searchTerms.map((searchTerm) => ({
    filterKind: family,
    rawLabel: `[DRY RUN MOCK] ${family}: ${searchTerm}`,
    normalizedLabel: normalizeText(`[DRY RUN MOCK] ${family}: ${searchTerm}`),
    path: ["DRY RUN MOCK - not captured from TecConcursos", family, searchTerm],
    parentPath: ["DRY RUN MOCK - not captured from TecConcursos", family],
    searchTerm,
    sourceUrl,
    uiKey: `dry-run-mock:${slugify(family)}:${slugify(searchTerm)}`,
    capturedAt,
    diagnostics: { mode: "dry-run-mock", mockData: true }
  }))).slice(0, config.bounds.totalNodeLimit);
  return makeSnapshot(config, { capturedAt, sourceUrl, nodes, warnings: ["dry_run_mock_data_no_browser_no_tecconcursos_capture"], diagnostics: { mode: "dry-run-mock", mockData: true, profileDir: config.profileDir, outputDir: config.outputDir, logDir: config.logDir } });
}

function makeSnapshot(config, input) {
  return {
    schemaVersion: 1,
    runId: config.runId,
    capturedAt: input.capturedAt,
    sourceUrl: input.sourceUrl,
    baseUrl: config.baseUrl,
    effectiveBounds: { ...config.bounds, delayMs: config.delayMs },
    filterFamilies: config.families,
    searchTerms: config.searchTerms,
    nodes: input.nodes,
    warnings: input.warnings,
    diagnostics: input.diagnostics
  };
}

async function writeRunArtifacts(config, snapshot) {
  const runDir = path.join(config.outputDir, "runs", snapshot.runId);
  await mkdir(runDir, { recursive: true });
  await writeJsonAtomic(path.join(runDir, "snapshot.json"), snapshot);
  await writeJsonAtomic(path.join(runDir, "nodes.json"), snapshot.nodes);
  await writeFile(path.join(runDir, "summary.md"), renderSummary(snapshot), "utf8");
  await writeJsonAtomic(path.join(config.outputDir, "latest.json"), { runId: snapshot.runId, snapshotPath: path.join(runDir, "snapshot.json"), capturedAt: snapshot.capturedAt, nodeCount: snapshot.nodes.length, warnings: snapshot.warnings });
  await saveProgress(config, { capturedCount: snapshot.nodes.length, warnings: snapshot.warnings, lastUrl: snapshot.sourceUrl });
}

function renderSummary(snapshot) {
  return [`# TecConcursos Filter Harvest ${snapshot.runId}`, "", `- Captured at: ${snapshot.capturedAt}`, `- Source URL: ${snapshot.sourceUrl}`, `- Nodes: ${snapshot.nodes.length}`, `- Families: ${snapshot.filterFamilies.join(", ")}`, `- Search terms: ${snapshot.searchTerms.join(", ")}`, `- Warnings: ${snapshot.warnings.length ? snapshot.warnings.join(", ") : "none"}`, ""].join("\n");
}

async function confirmOperatorReady(currentUrl) {
  const rl = readline.createInterface({ input, output });
  try { await rl.question(`TecConcursos opened at ${currentUrl}. Confirm login/session is ready, then press Enter to harvest.`); } finally { rl.close(); }
}

async function pauseIfHumanVerification(page, config) {
  const text = await page.locator("body").innerText({ timeout: 2000 }).catch(() => "");
  if (!/verifica|captcha|robot|humano/i.test(text)) return;
  await saveProgress(config, { lastUrl: page.url(), warnings: ["human_verification_pause"] });
  const rl = readline.createInterface({ input, output });
  try { await rl.question("Human verification detected. Resolve it in the browser, then press Enter to continue."); } finally { rl.close(); }
}


function createEmptyHarvestState() {
  return { resumed: false, families: {} };
}

async function loadHarvestState(config) {
  const state = createEmptyHarvestState();
  for (const family of config.families) {
    const loaded = await loadFamilyHarvestState(config, family);
    state.families[family] = loaded;
    if (loaded.nodes.length > 0) state.resumed = true;
  }
  return state;
}

async function loadFamilyHarvestState(config, family) {
  const statePath = familyStatePath(config, family);
  const state = await readJsonIfExists(statePath);
  if (state?.schemaVersion === 1 && Array.isArray(state.nodes)) {
    return makeFamilyHarvestState(state.nodes);
  }

  const latest = await readJsonIfExists(path.join(config.outputDir, "latest.json"));
  if (latest?.snapshotPath) {
    const snapshot = await readJsonIfExists(latest.snapshotPath);
    const nodes = Array.isArray(snapshot?.nodes)
      ? snapshot.nodes.filter((node) => node.filterKind === family)
      : [];
    if (nodes.length > 0) return makeFamilyHarvestState(nodes);
  }

  return makeFamilyHarvestState([]);
}

function makeFamilyHarvestState(nodes) {
  const result = { nodes: [], keys: [], pathKeys: [] };
  const seen = new Set();
  for (const node of nodes) {
    const key = nodeIdentity(node);
    if (seen.has(key)) continue;
    seen.add(key);
    result.nodes.push(node);
    result.keys.push(key);
    result.pathKeys.push(nodePathKey(node));
  }
  return result;
}

function getFamilyHarvestState(harvestState, family) {
  harvestState.families[family] ??= makeFamilyHarvestState([]);
  return harvestState.families[family];
}

function addNodeToHarvestState(familyState, node) {
  const key = nodeIdentity(node);
  if (familyState.keys.includes(key)) return false;
  familyState.keys.push(key);
  familyState.pathKeys.push(nodePathKey(node));
  familyState.nodes.push(node);
  return true;
}

async function saveHarvestState(config, harvestState) {
  for (const family of Object.keys(harvestState.families)) {
    const familyState = harvestState.families[family];
    await writeJsonAtomic(familyStatePath(config, family), {
      schemaVersion: 1,
      family,
      updatedAt: new Date().toISOString(),
      nodeCount: familyState.nodes.length,
      nodes: familyState.nodes
    });
  }
}

function mergeSnapshotNodesForFamilies(harvestState, families, fallbackNodes) {
  const merged = [];
  const seen = new Set();
  for (const family of families) {
    const state = harvestState.families[family];
    const familyNodes = state?.nodes?.length ? state.nodes : fallbackNodes.filter((node) => node.filterKind === family);
    for (const node of familyNodes) {
      const key = nodeIdentity(node);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(node);
    }
  }
  return merged;
}

function familyStatePath(config, family) {
  return path.join(config.outputDir, "state", `${slugify(family)}.json`);
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return null;
    return null;
  }
}
async function loadProgress(config) {
  if (!config.resume) return null;
  const file = progressPath(config);
  if (!(await exists(file))) return null;
  return JSON.parse(await readFile(file, "utf8"));
}

async function saveProgress(config, progress) {
  await mkdir(config.logDir, { recursive: true });
  await writeJsonAtomic(progressPath(config), { ...progress, runId: config.runId, updatedAt: new Date().toISOString() });
}

function progressPath(config) { return path.join(config.logDir, "latest-progress.json"); }
async function exists(filePath) { try { await access(filePath); return true; } catch { return false; } }
async function writeJsonAtomic(filePath, value) { await mkdir(path.dirname(filePath), { recursive: true }); const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`; await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8"); await copyFile(tmp, filePath); await rm(tmp, { force: true }).catch(() => {}); }
function nodeIdentity(node) { return createHash("sha256").update(JSON.stringify({ filterKind: node.filterKind, searchTerm: node.searchTerm, path: node.path, sourceUrl: node.sourceUrl, uiKey: node.uiKey })).digest("hex"); }
function nodePathKey(node) {
  return (node.path ?? []).map(normalizeText).join(" > ");
}
function resolveFromToolDir(targetPath) { return path.resolve(toolDir, targetPath); }
function applyNumericOverride(bounds, key, value) { if (value === undefined) return; const parsed = Number(value); if (!Number.isInteger(parsed) || parsed < 0) throw new Error(`Invalid ${key}: ${value}`); bounds[key] = parsed; }
function parseFamilyOverride(value) {
  if (value === undefined) return null;
  const familyAliases = new Map([
    ["orgao", "Orgao e cargo"],
    ["orgaos", "Orgao e cargo"],
    ["cargo", "Orgao e cargo"],
    ["cargos", "Orgao e cargo"],
    ["orgao cargo", "Orgao e cargo"],
    ["orgao e cargo", "Orgao e cargo"],
    ["banca", "Banca"],
    ["bancas", "Banca"],
    ["materia", "Materia e assunto"],
    ["materias", "Materia e assunto"],
    ["materia assunto", "Materia e assunto"],
    ["materia e assunto", "Materia e assunto"]
  ]);
  const families = String(value)
    .split(",")
    .map((family) => family.trim())
    .filter(Boolean)
    .map((family) => familyAliases.get(normalizeText(family)) ?? family);
  if (families.length === 0) throw new Error("Invalid families: expected at least one family name");
  return [...new Set(families)];
}
function normalizeText(value) { return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim(); }
function slugify(value) { return normalizeText(value).replace(/\s+/g, "-").slice(0, 80); }
function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

main().catch((error) => { console.error(error); process.exitCode = 1; });
