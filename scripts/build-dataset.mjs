import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TOPIC_KEYS = [
  "sliding_window",
  "binary_search",
  "monotonic_stack",
  "grid",
  "bitwise_operations",
  "graph",
  "dynamic_programming",
  "data_structure",
  "math",
  "greedy",
  "trees",
  "string",
];

const UPSTREAM_BASE =
  "https://raw.githubusercontent.com/huxulm/lc-rating/main/apps/web/public/studyplan";
const LEETCODE_GRAPHQL_URL = "https://leetcode.com/graphql";
const DIFFICULTY_MAP = { Easy: 1, Medium: 2, Hard: 3 };

const HAS_CJK = /[\u4e00-\u9fff]/;

export function translateHeading(rawTitle, translations, untranslated) {
  const trimmed = (rawTitle ?? "").trim();
  if (!trimmed) return "";
  if (Object.prototype.hasOwnProperty.call(translations, trimmed)) {
    return translations[trimmed];
  }
  if (HAS_CJK.test(trimmed)) {
    untranslated.add(trimmed);
  }
  return trimmed;
}

function transformNode(topicKey, rawNode, catalog, translations, untranslated) {
  const problems = [];
  const seenInNode = new Map();
  for (const p of rawNode.problems ?? []) {
    if (!p?.slug) continue;
    const entry = catalog.get(p.slug);
    if (!entry) continue; // Filter CN-only or non-leetcode.com problems
    const score = typeof p.score === "number" ? Math.round(p.score) : null;
    const existing = seenInNode.get(p.slug);
    if (existing) {
      if (existing.score === null && score !== null) {
        existing.score = score;
      }
      continue;
    }
    const item = {
      id: entry.frontendId || String(p.id ?? ""),
      slug: p.slug,
      title: entry.title,
      difficulty: entry.difficulty,
      score,
      is_premium: Boolean(entry.paidOnly || p.isPremium),
    };
    seenInNode.set(p.slug, item);
    problems.push(item);
  }

  const children = [];
  for (const child of rawNode.children ?? []) {
    const transformed = transformNode(
      topicKey,
      child,
      catalog,
      translations,
      untranslated
    );
    if (transformed.problems.length > 0 || transformed.children.length > 0) {
      children.push(transformed);
    }
  }

  return {
    id: `${topicKey}/${rawNode.id}`,
    title: translateHeading(rawNode.title, translations, untranslated),
    last_update: null,
    problems,
    children,
  };
}

export function transformTopic(
  topicKey,
  rawTopic,
  catalog,
  translations,
  untranslated
) {
  const children = [];
  for (const child of rawTopic.children ?? []) {
    const transformed = transformNode(
      topicKey,
      child,
      catalog,
      translations,
      untranslated
    );
    if (transformed.problems.length > 0 || transformed.children.length > 0) {
      children.push(transformed);
    }
  }

  return {
    id: topicKey,
    title: translateHeading(rawTopic.title, translations, untranslated),
    last_update: rawTopic.last_update ?? null,
    problems: [],
    children,
  };
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function fetchLeetCodeCatalog() {
  const catalog = new Map();
  const limit = 1000;
  let skip = 0;
  let total = Infinity;

  while (skip < total) {
    const res = await fetch(LEETCODE_GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      body: JSON.stringify({
        query: `query ($limit: Int, $skip: Int) {
          problemsetQuestionList: questionList(categorySlug: "", limit: $limit, skip: $skip, filters: {}) {
            total: totalNum
            questions: data {
              frontendQuestionId: questionFrontendId
              title
              titleSlug
              difficulty
              isPaidOnly
            }
          }
        }`,
        variables: { limit, skip },
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${LEETCODE_GRAPHQL_URL}`);
    }
    const json = await res.json();
    const list = json.data?.problemsetQuestionList;
    if (!list) throw new Error("Unexpected GraphQL response from leetcode.com");
    total = list.total ?? 0;
    const questions = list.questions ?? [];
    if (questions.length === 0) break;
    for (const q of questions) {
      if (!q?.titleSlug) continue;
      catalog.set(q.titleSlug, {
        frontendId: String(q.frontendQuestionId ?? ""),
        title: String(q.title ?? q.titleSlug),
        difficulty: DIFFICULTY_MAP[q.difficulty] ?? 2,
        paidOnly: Boolean(q.isPaidOnly),
      });
    }
    skip += questions.length;
  }
  return catalog;
}

export async function buildDataset() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const translationsPath = path.join(__dirname, "translations.json");
  const outPath = path.resolve(
    __dirname,
    "../src-tauri/resources/problemset.json"
  );

  const translations = JSON.parse(await fs.readFile(translationsPath, "utf8"));
  const catalog = await fetchLeetCodeCatalog();
  const untranslated = new Set();

  const topics = [];
  for (const key of TOPIC_KEYS) {
    const rawTopic = await fetchJson(`${UPSTREAM_BASE}/${key}.json`);
    topics.push(
      transformTopic(key, rawTopic, catalog, translations, untranslated)
    );
  }

  const output = {
    generated_at: new Date().toISOString(),
    topics,
  };

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(output, null, 2) + "\n", "utf8");

  console.log(
    `Built ${topics.length} topics (${catalog.size} catalog problems). Untranslated headings: ${untranslated.size}`
  );
  if (untranslated.size > 0) {
    console.log("Untranslated headings:");
    for (const h of untranslated) {
      console.log(`  - ${h}`);
    }
  }
  return { output, untranslated };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  buildDataset().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
