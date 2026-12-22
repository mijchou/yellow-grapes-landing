#!/usr/bin/env node
/**
 * Build-time render of the Terms of Service and Privacy Policy.
 *
 * Reads the canonical documents from Firestore (the single source of truth,
 * authored by the master panel) with the Firebase Admin SDK and writes static
 * `terms.html` / `privacy.html` to the repo root. Runs at BUILD time only — the
 * deployed pages are plain static HTML with no Firebase SDK and no runtime fetch.
 *
 * Auth (a trusted server-side read that bypasses Firestore security rules):
 *   - CI:    env FIREBASE_SERVICE_ACCOUNT = the full service-account JSON string.
 *   - Local: env GOOGLE_APPLICATION_CREDENTIALS = path to the key file (ADC).
 * If neither is present the build fails loudly (we never deploy a blank policy).
 *
 * All paths/IDs/locales live in ./legal.config.js.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { initializeApp, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const config = require('./legal.config.js');
const { escapeHtml, layout } = require('./layout');

const ROOT = path.join(__dirname, '..');

// ── Small helpers ────────────────────────────────────────────────────────────

/**
 * Render a Firestore body into HTML. Bodies are authored as lightly-marked text:
 *   - a line starting with `#`..`######` becomes a heading (ATX markdown) — `#`
 *     maps to <h2> (the page <h1> is the document title), `##` to <h3>, etc.;
 *   - blank lines separate <p> paragraphs; single newlines become <br>.
 * All text is HTML-escaped (the `#` markers are stripped, never shown literally).
 */
function renderBody(body) {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let para = [];
  const flush = () => {
    if (para.length) {
      out.push(`<p>${para.map(escapeHtml).join('<br />')}</p>`);
      para = [];
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*\S)\s*$/);
    if (h) {
      flush();
      const level = Math.min(h[1].length + 1, 4); // `#` -> h2, `##` -> h3, …
      out.push(`<h${level}>${escapeHtml(h[2])}</h${level}>`);
    } else {
      para.push(line);
    }
  }
  flush();
  return out.join('\n          ');
}

/** An article is "empty" if neither its title nor body has visible text. */
function isEmptyArticle(article) {
  const title = (article[config.fields.article.title] || '').trim();
  const body = (article[config.fields.article.body] || '').trim();
  return !title && !body;
}

/** Format a JS Date for a given locale, or null. */
function formatDate(date, intlLocale) {
  if (!date) return null;
  return new Intl.DateTimeFormat(intlLocale, { dateStyle: 'long' }).format(date);
}

/** "Last updated" line per locale (the visible drift safeguard). */
function lastUpdatedLine(localeKey, dateStr, version) {
  if (localeKey === 'zh') {
    const v = version != null ? ` · 第 ${version} 版` : '';
    return dateStr ? `最後更新：${dateStr}${v}` : `最後更新：—${v}`;
  }
  const v = version != null ? ` · v${version}` : '';
  return dateStr ? `Last updated: ${dateStr}${v}` : `Last updated: —${v}`;
}

/** Localized notice shown when a locale has no authored articles yet. */
function missingNotice(localeKey) {
  return localeKey === 'zh'
    ? '本文件目前僅提供英文版，請使用上方的語言切換查看。'
    : 'This document is currently only available in Chinese — use the language toggle above.';
}

// ── Template ─────────────────────────────────────────────────────────────────

/** Render one article ({ title, body }) to HTML. */
function renderArticle(article) {
  const titleField = config.fields.article.title;
  const bodyField = config.fields.article.body;
  const title = article[titleField];
  const heading = title ? `<h2>${escapeHtml(title)}</h2>\n          ` : '';
  return `<article class="legal-article">\n          ${heading}${renderBody(article[bodyField])}\n        </article>`;
}

/** Render the <section data-lang="…"> block for one locale. */
function renderLocaleSection(localeKey, pageDef, parsed) {
  const articles = parsed.articlesByLocale[localeKey] || [];
  const updated = lastUpdatedLine(
    localeKey,
    parsed.dateByLocale[localeKey],
    parsed.version,
  );
  const heading = pageDef.title[localeKey];
  const body = articles.length
    ? articles.map(renderArticle).join('\n        ')
    : `<p class="legal-missing">${missingNotice(localeKey)}</p>`;
  return `      <section data-lang="${localeKey}" lang="${config.locales[localeKey].htmlLang}">
        <h1>${escapeHtml(heading)}</h1>
        <p class="last-updated">${escapeHtml(updated)}</p>
        ${body}
      </section>`;
}

function renderPage(pageDef, parsed) {
  const initial = parsed.populated.includes(config.defaultLocale)
    ? config.defaultLocale
    : parsed.populated[0];
  const sections = Object.keys(config.locales)
    .map(locale => renderLocaleSection(locale, pageDef, parsed))
    .join('\n');

  return layout({
    path: pageDef.path,
    title: {
      zh: pageDef.title.zh + ' — Yellow Grapes',
      en: pageDef.title.en + ' — Yellow Grapes',
    },
    description: pageDef.title.en + ' for Yellow Grapes.',
    languages: parsed.populated,
    initial,
    head: '  <noscript><style>html .policy [data-lang] { display: block; }</style></noscript>',
    main: `  <main id="main" class="policy">
${sections}
  </main>`,
  });
}

// ── Firestore fetch + parse ──────────────────────────────────────────────────

function resolveCredential() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw && raw.trim()) {
    let json;
    try {
      json = JSON.parse(raw);
    } catch (err) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is set but is not valid JSON: ' + err.message);
    }
    return cert(json);
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return applicationDefault();
  }
  throw new Error(
    'No Firebase credentials found. Set FIREBASE_SERVICE_ACCOUNT (JSON string, used in CI) ' +
      'or GOOGLE_APPLICATION_CREDENTIALS (path to a key file, for local builds).',
  );
}

/** Pull the fields we need out of a Firestore document snapshot. */
function parseDoc(snap, pageKey) {
  if (!snap.exists) {
    throw new Error(`Firestore doc ${config.collection}/${snap.id} for "${pageKey}" does not exist.`);
  }
  const data = snap.data() || {};
  const version = data[config.fields.version];

  const updatedAtRaw = data[config.fields.updatedAt];
  const updatedAt =
    updatedAtRaw && typeof updatedAtRaw.toDate === 'function' ? updatedAtRaw.toDate() : null;

  const articlesByLocale = {};
  const dateByLocale = {};
  const populated = []; // locales that actually have visible content
  for (const localeKey of Object.keys(config.locales)) {
    const loc = config.locales[localeKey];
    const arr = data[loc.field];
    // Drop empty article slots (e.g. a placeholder {title:'', body:''}) so an
    // unfilled language renders the "missing" notice, not a blank section.
    const articles = (Array.isArray(arr) ? arr : []).filter((a) => !isEmptyArticle(a));
    articlesByLocale[localeKey] = articles;
    dateByLocale[localeKey] = formatDate(updatedAt, loc.intl);
    if (articles.length) populated.push(localeKey);
  }

  // At least one locale must have content — otherwise we'd ship a blank policy.
  if (populated.length === 0) {
    throw new Error(
      `Firestore doc ${config.collection}/${snap.id} has no content in any locale ` +
        `(${Object.values(config.locales).map((l) => l.field).join(', ')}). ` +
        `Refusing to write a blank page.`,
    );
  }
  if (!populated.includes(config.defaultLocale)) {
    console.warn(
      `  ⚠ ${snap.id}: default locale "${config.defaultLocale}" is empty; ` +
        `page will open in "${populated[0]}".`,
    );
  }
  if (updatedAt == null) {
    console.warn(`  ⚠ ${snap.id}: no "${config.fields.updatedAt}" — "Last updated" will show "—".`);
  }

  return { version, articlesByLocale, dateByLocale, populated };
}

async function main() {
  const credential = resolveCredential();
  const app = initializeApp({ credential, projectId: config.projectId });
  const db = getFirestore();

  const activeProject = app.options.projectId;
  console.log(`Reading "${config.collection}" from project "${activeProject}" …`);
  if (activeProject !== config.projectId) {
    console.warn(
      `  ⚠ Active project "${activeProject}" differs from config.projectId "${config.projectId}" ` +
        `— the service-account key likely belongs to a different project.`,
    );
  }

  for (const pageKey of Object.keys(config.pages)) {
    const pageDef = config.pages[pageKey];
    const snap = await db.collection(config.collection).doc(pageDef.docId).get();
    if (!snap.exists) {
      // List what IS there so the failure pinpoints wrong-project / wrong-id / not-published.
      const existing = (await db.collection(config.collection).listDocuments()).map((d) => d.id);
      throw new Error(
        `Doc "${config.collection}/${pageDef.docId}" (for "${pageKey}") not found in project ` +
          `"${activeProject}". Existing docs in "${config.collection}": ` +
          `[${existing.join(', ') || '(none)'}]. Check the service-account key is for the right ` +
          `project and that the policy has been published there.`,
      );
    }
    const parsed = parseDoc(snap, pageKey);
    const html = renderPage(pageDef, parsed);
    const outPath = path.join(ROOT, pageDef.outFile);
    fs.writeFileSync(outPath, html, 'utf8');
    const counts = Object.keys(config.locales)
      .map((l) => `${l}:${parsed.articlesByLocale[l].length}`)
      .join(' ');
    console.log(`  ✓ ${pageDef.outFile}  (v${parsed.version} · ${counts})  → ${pageDef.path}`);
  }

  console.log('Legal pages built.');
}

// Run when invoked directly; export the pure renderers for offline testing.
if (require.main === module) {
  main().catch((err) => {
    console.error('\n✗ build-legal failed:', err.message);
    process.exit(1);
  });
}

module.exports = { renderPage, parseDoc, escapeHtml, renderBody, formatDate };
