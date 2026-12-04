import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { filterResume, parseKeywords, parseIncludeProjects } from '../scripts/filter-resume.js';
import { renderMarkdown } from '../scripts/render-markdown.js';
import { render } from '../jsonresume-theme/index.js';

const source = yaml.load(readFileSync(new URL('../resume.yaml', import.meta.url), 'utf8'));

test('parses pipe-separated categories in either display or slug form', () => {
  assert.deepEqual(parseKeywords(' Security | platform-engineering | security | people management '),
    [{ keyword: 'security', maxHighlights: undefined, exclude: false },
      { keyword: 'platform-engineering', maxHighlights: undefined, exclude: false },
      { keyword: 'people-management', maxHighlights: undefined, exclude: false }]);
  assert.deepEqual(parseKeywords(undefined), []);
  assert.deepEqual(parseKeywords('security|new category'),
    [{ keyword: 'security', maxHighlights: undefined, exclude: false },
      { keyword: 'new-category', maxHighlights: undefined, exclude: false }]);
  assert.deepEqual(parseKeywords('platform engineering:1|leadership;2'),
    [{ keyword: 'platform-engineering', maxHighlights: 1, exclude: false },
      { keyword: 'leadership', maxHighlights: 2, exclude: false }]);
  assert.deepEqual(parseKeywords('!personal'),
    [{ keyword: 'personal', maxHighlights: undefined, exclude: true }]);
  assert.throws(() => parseKeywords('leadership:many'), /Invalid resume keyword filter/);
  assert.throws(() => parseKeywords('leadership:0'), /positive integer/);
  assert.throws(() => parseKeywords('!personal:2'), /Invalid resume keyword filter/);
  assert.throws(() => parseKeywords('!'), /Invalid resume keyword filter/);
});

test('keeps the four most recent relevant experiences and matching highlights', () => {
  const filtered = filterResume(source, parseKeywords('platform engineering'));
  assert.equal(filtered.work.length, 4);
  assert.deepEqual(filtered.work.map(item => item.name),
    ['Overclock Labs', 'Printify Inc.', 'First Asset HR', 'Namecheap Inc']);
  assert.ok(filtered.work[0].custom.highlights.every(highlight =>
    highlight.keywords.includes('platform-engineering')));
  assert.equal(source.work[0].custom.highlights.length, 15);
});

test('multiple categories match by union; unrelated projects disappear from every output', () => {
  const filtered = filterResume(source, parseKeywords('security|people management'));
  assert.deepEqual(filtered.work.map(item => item.name),
    ['Overclock Labs', 'Infozahyst', 'Namecheap Inc', 'Ciklum (outstaff)']);
  assert.deepEqual(filtered.projects.map(item => item.name), ['CASL and UCAST', 'YouCan', '0 Step checkout']);
  const markdown = renderMarkdown(filtered);
  const html = render(filtered);
  assert.ok(markdown.includes('### CASL and UCAST'));
  assert.ok(!markdown.includes('### AI skills'));
  assert.ok(!html.includes('Real-time Video Player for Dahua'));
});

test('omits the projects section when the selected category has no matching projects', () => {
  const filtered = filterResume(source, parseKeywords('distributed systems'));
  assert.deepEqual(filtered.projects, []);
  assert.ok(!renderMarkdown(filtered).includes('## Projects'));
  assert.ok(!render(filtered, { interactive: true }).includes("Projects I'm proud of"));
});

test('leadership and people management each select the YouCan technical delivery highlight', () => {
  for (const keyword of ['leadership', 'people management']) {
    const filtered = filterResume(source, parseKeywords(keyword));
    const youCan = filtered.projects.find(project => project.name === 'YouCan');
    assert.ok(youCan, keyword);
    assert.equal(youCan.custom.highlights.length, 1, keyword);
    assert.match(youCan.custom.highlights[0].summary, /Owned technical delivery/, keyword);
  }
});

test('agentic engineering includes the AI skills project', () => {
  const filtered = filterResume(source, parseKeywords('agentic engineering'));
  assert.ok(filtered.projects.some(item => item.name === 'AI skills'));
});

test('limits highlights per keyword within each entry and leaves unnumbered keywords unrestricted', () => {
  const filtered = filterResume(source, parseKeywords('platform engineering:1|leadership:2'));
  const overclock = filtered.work.find(item => item.name === 'Overclock Labs');
  assert.deepEqual(overclock.custom.highlights.map(highlight => highlight.summary),
    [source.work[0].custom.highlights[0].summary, source.work[0].custom.highlights[3].summary]);
  const unlimited = filterResume(source, parseKeywords('platform engineering'));
  assert.ok(unlimited.work[0].custom.highlights.length > overclock.custom.highlights.length);
});

test('a highlight selected by either keyword appears once, in source order', () => {
  const sample = { work: [{ name: 'Example', startDate: '2026', custom: { highlights: [
    { summary: 'both', keywords: ['platform-engineering', 'leadership'] },
    { summary: 'platform', keywords: ['platform-engineering'] },
    { summary: 'leadership', keywords: ['leadership'] }
  ] } }] };
  const filtered = filterResume(sample, parseKeywords('platform engineering:1|leadership:2'));
  assert.deepEqual(filtered.work[0].custom.highlights.map(highlight => highlight.summary), ['both', 'leadership']);
});

test('entry-level keywords also honor a highlight limit', () => {
  const sample = { work: [{ name: 'Example', startDate: '2026', keywords: ['leadership'],
    custom: { highlights: [{ summary: 'first' }, { summary: 'second' }] } }] };
  assert.deepEqual(filterResume(sample, parseKeywords('leadership:1')).work[0].custom.highlights,
    [{ summary: 'first' }]);
});

test('project inclusion accepts true, false, or a maximum count', () => {
  assert.equal(parseIncludeProjects(undefined), true);
  assert.equal(parseIncludeProjects('true'), true);
  assert.equal(parseIncludeProjects('false'), false);
  assert.equal(parseIncludeProjects('0'), 0);
  assert.equal(parseIncludeProjects('2'), 2);
  assert.throws(() => parseIncludeProjects('no'), /RESUME_INCLUDE_PROJECTS/);
  assert.throws(() => parseIncludeProjects('-1'), /RESUME_INCLUDE_PROJECTS/);
  assert.throws(() => parseIncludeProjects('1.5'), /RESUME_INCLUDE_PROJECTS/);
});

test('hiding email removes it from every resume format without changing the source', () => {
  const filtered = filterResume(source, [], { hideEmail: true });
  assert.ok(source.basics.email);
  assert.ok(!Object.hasOwn(filtered.basics, 'email'));
  assert.ok(!renderMarkdown(filtered).includes(source.basics.email));
  assert.ok(!render(filtered, { interactive: true }).includes(source.basics.email));
  assert.ok(!JSON.stringify(filtered).includes(source.basics.email));
});

test('excluding projects works with and without keyword filters in every output', () => {
  for (const keywords of [[], parseKeywords('security|leadership:1')]) {
    const filtered = filterResume(source, keywords, { includeProjects: false });
    assert.deepEqual(filtered.projects, []);
    assert.ok(!renderMarkdown(filtered).includes('## Projects'));
    assert.ok(!render(filtered, { interactive: true }).includes("Projects I'm proud of"));
  }
  assert.equal(filterResume(source, []).projects.length, source.projects.length);
  assert.deepEqual(filterResume(source, parseKeywords('security')).projects.map(item => item.name),
    ['CASL and UCAST', 'YouCan', '0 Step checkout']);
});

test('numeric project limit applies after keyword matching', () => {
  const keywords = parseKeywords('platform engineering|product engineering');
  const matches = filterResume(source, keywords).projects;
  assert.ok(matches.length > 2);
  assert.deepEqual(filterResume(source, keywords, { includeProjects: 2 }).projects,
    matches.slice(0, 2));
  assert.deepEqual(filterResume(source, [], { includeProjects: 2 }).projects,
    source.projects.slice(0, 2));
  assert.deepEqual(filterResume(source, keywords, { includeProjects: 0 }).projects, []);
});

test('exclusion removes tagged projects before the project limit is applied', () => {
  const keywords = parseKeywords('product engineering|!@personal');
  const filtered = filterResume(source, keywords, { includeProjects: 2 });
  assert.deepEqual(filtered.projects.map(project => project.name), ['YouCan', 'GoUpBoard']);
  assert.ok(!renderMarkdown(filtered).includes('### Babysitter'));
  assert.ok(!render(filtered).includes('Real-time Video Player for Dahua'));
});

test('exclusion removes individual highlights and does not spend a highlight limit', () => {
  const sample = { work: [{ name: 'Example', startDate: '2026', custom: { highlights: [
    { summary: 'personal first', keywords: ['leadership', 'personal'] },
    { summary: 'professional second', keywords: ['leadership'] },
    { summary: 'professional third', keywords: ['leadership'] }
  ] } }] };
  const filtered = filterResume(sample, parseKeywords('leadership:1|!personal'));
  assert.deepEqual(filtered.work[0].custom.highlights.map(highlight => highlight.summary),
    ['professional second']);
});

test('exclusion alone keeps untagged entries and drops tagged entries', () => {
  const filtered = filterResume(source, parseKeywords('!personal'));
  assert.ok(filtered.work.length <= 4);
  assert.ok(filtered.projects.every(project => !(project.keywords || []).includes('personal')));
  assert.ok(filtered.projects.some(project => project.name === 'CASL and UCAST'));
});
