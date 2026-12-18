import test from 'node:test';
import assert from 'node:assert/strict';
import { filterResume, parseKeywords, parseIncludeProjects, parseIncludeWorkSkills } from '../scripts/filter-resume.js';
import { renderMarkdown } from '../scripts/render-markdown.js';
import { render } from '../jsonresume-theme/index.js';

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

test('keeps the four most recent relevant experiences and matching highlights without changing the source', () => {
  const source = { work: [
    { name: 'Oldest', startDate: '2020', keywords: ['platform-engineering'] },
    { name: 'Third', startDate: '2023', keywords: ['platform-engineering'] },
    { name: 'Newest', startDate: '2025', custom: { highlights: [
      { summary: 'Built a platform', keywords: ['Platform Engineering'] },
      { summary: 'Managed a team', keywords: ['leadership'] }
    ] } },
    { name: 'Unrelated', startDate: '2026', keywords: ['security'] },
    { name: 'Fourth', startDate: '2022', keywords: ['platform-engineering'] },
    { name: 'Second', startDate: '2024', keywords: ['platform-engineering'] }
  ] };
  const original = structuredClone(source);
  const filtered = filterResume(source, parseKeywords('platform engineering'));
  assert.deepEqual(filtered.work.map(item => item.name), ['Newest', 'Second', 'Third', 'Fourth']);
  assert.deepEqual(filtered.work[0].custom.highlights,
    [{ summary: 'Built a platform', keywords: ['Platform Engineering'] }]);
  assert.deepEqual(source, original);
});

test('parses work skills as literal normalized labels', () => {
  assert.deepEqual(parseIncludeWorkSkills(undefined), []);
  assert.deepEqual(parseIncludeWorkSkills(' | '), []);
  assert.deepEqual(parseIncludeWorkSkills(' GraphQL | C# | GitHub Actions | github_actions | PHP '),
    ['graphql', 'c#', 'github-actions', 'php']);
});

test('skill inclusion adds older roles beyond four keyword matches and preserves highlight filtering', () => {
  const source = { basics: {}, work: [
    { name: 'Old PHP role', startDate: '2010', skills: ['PHP'], custom: { highlights: [
      { summary: 'Built a product', keywords: ['product-engineering'] }
    ] } },
    { name: 'Old matching role', startDate: '2011', skills: ['GraphQL'], keywords: ['security'] },
    ...['2022', '2023', '2024', '2025'].map(startDate => ({
      name: `Security ${startDate}`, startDate, skills: ['GraphQL'], custom: { highlights: [
        { summary: 'Security first', keywords: ['security'] },
        { summary: 'Security second', keywords: ['security'] }
      ] }
    })),
    { name: 'Excluded role', startDate: '2026', skills: ['PHP'], keywords: ['@personal'] },
    { name: 'Unrelated role', startDate: '2026', skills: ['PHPUnit'] },
    { name: 'No skills', startDate: '2026' }
  ], projects: [{ name: 'Unrelated project', skills: ['PHP'], keywords: ['product-engineering'] }] };
  const original = structuredClone(source);
  const filtered = filterResume(source, parseKeywords('security:1|!@personal'), {
    includeWorkSkills: parseIncludeWorkSkills(' php | graphql ')
  });
  assert.deepEqual(filtered.work.map(item => item.name),
    ['Security 2025', 'Security 2024', 'Security 2023', 'Security 2022', 'Old matching role', 'Old PHP role']);
  assert.deepEqual(filtered.work[0].custom.highlights,
    [{ summary: 'Security first', keywords: ['security'] }]);
  assert.deepEqual(filtered.work.at(-1).custom.highlights, []);
  assert.deepEqual(filtered.projects, []);
  for (const output of [renderMarkdown(filtered), render(filtered), JSON.stringify(filtered)]) {
    assert.ok(output.includes('Old PHP role'));
    assert.ok(!output.includes('Built a product'));
    assert.ok(!output.includes('Excluded role'));
  }
  assert.deepEqual(source, original);
});

test('work skill inclusion leaves an unfiltered resume intact and respects exclusion-only filters', () => {
  const source = { work: Array.from({ length: 6 }, (_, index) => ({
    name: `Role ${index}`, startDate: `202${index}`, skills: ['GitHub Actions'],
    keywords: index === 0 ? ['@personal'] : [], custom: { highlights: [
      { summary: 'Private highlight', keywords: ['@personal'] },
      { summary: 'Public highlight' }
    ] }
  })) };
  const options = { includeWorkSkills: parseIncludeWorkSkills('github_actions') };
  assert.deepEqual(filterResume(source, [], options), source);
  const filtered = filterResume(source, parseKeywords('!@personal'), options);
  assert.equal(filtered.work.length, 5);
  assert.ok(filtered.work.every(item => item.name !== 'Role 0'));
  assert.ok(filtered.work.every(item => item.custom.highlights.length === 1));
});

test('multiple categories match by union; unrelated projects disappear from every output', () => {
  const source = { basics: {}, work: [
    { name: 'Security role', keywords: ['security'] },
    { name: 'Management role', custom: { highlights: [
      { summary: 'Led a team', keywords: ['people-management'] }
    ] } },
    { name: 'Unrelated role', keywords: ['platform-engineering'] }
  ], projects: [
    { name: 'Security project', keywords: ['security'] },
    { name: 'Management project', keywords: ['people-management'] },
    { name: 'Unrelated project', keywords: ['platform-engineering'] }
  ] };
  const filtered = filterResume(source, parseKeywords('security|people management'));
  assert.deepEqual(filtered.work.map(item => item.name), ['Security role', 'Management role']);
  assert.deepEqual(filtered.projects.map(item => item.name), ['Security project', 'Management project']);
  for (const output of [renderMarkdown(filtered), render(filtered), JSON.stringify(filtered)]) {
    assert.ok(output.includes('Security project'));
    assert.ok(output.includes('Management project'));
    assert.ok(!output.includes('Unrelated project'));
  }
});

test('omits the projects section when the selected category has no matching projects', () => {
  const source = { basics: {}, projects: [{ name: 'Example', keywords: ['security'] }] };
  const filtered = filterResume(source, parseKeywords('distributed systems'));
  assert.deepEqual(filtered.projects, []);
  assert.ok(!renderMarkdown(filtered).includes('## Projects'));
  assert.ok(!render(filtered, { interactive: true }).includes("Projects I'm proud of"));
});

test('each keyword on a project highlight can select that project and highlight', () => {
  const highlight = { summary: 'Delivered a project', keywords: ['leadership', 'people-management'] };
  const source = { projects: [{ name: 'Example', custom: { highlights: [
    highlight,
    { summary: 'Built a platform', keywords: ['platform-engineering'] }
  ] } }] };
  for (const keyword of ['leadership', 'people management']) {
    const filtered = filterResume(source, parseKeywords(keyword));
    assert.deepEqual(filtered.projects.map(project => project.name), ['Example'], keyword);
    assert.deepEqual(filtered.projects[0].custom.highlights, [highlight], keyword);
  }
});

test('entry-level project keywords select projects without highlights', () => {
  const project = { name: 'Example', keywords: ['agentic-engineering'] };
  const source = { projects: [project, { name: 'Unrelated', keywords: ['security'] }] };
  assert.deepEqual(filterResume(source, parseKeywords('agentic engineering')).projects, [project]);
});

test('limits highlights per keyword within each entry and leaves unnumbered keywords unrestricted', () => {
  const highlights = [
    { summary: 'Platform first', keywords: ['platform-engineering'] },
    { summary: 'Platform second', keywords: ['platform-engineering'] },
    { summary: 'Leadership first', keywords: ['leadership'] },
    { summary: 'Leadership second', keywords: ['leadership'] },
    { summary: 'Leadership third', keywords: ['leadership'] }
  ];
  const source = { work: [
    { name: 'First role', custom: { highlights } },
    { name: 'Second role', custom: { highlights: structuredClone(highlights) } }
  ] };
  const filtered = filterResume(source, parseKeywords('platform engineering:1|leadership:2'));
  for (const item of filtered.work) {
    assert.deepEqual(item.custom.highlights.map(highlight => highlight.summary),
      ['Platform first', 'Leadership first', 'Leadership second']);
  }
  const unlimited = filterResume(source, parseKeywords('platform engineering'));
  assert.deepEqual(unlimited.work[0].custom.highlights, highlights.slice(0, 2));
});

test('orders work and project highlights by keyword, preserving source order within each keyword', () => {
  const highlights = [
    { summary: 'Security', keywords: ['security'] },
    { summary: 'Agentic', keywords: ['agentic-engineering'] },
    { summary: 'Platform first', keywords: ['Platform Engineering'] },
    { summary: 'Troubleshooting first', keywords: ['troubleshooting'] },
    { summary: 'Unrelated', keywords: ['leadership'] },
    { summary: 'Troubleshooting second', keywords: ['troubleshooting'] },
    { summary: 'Platform second', keywords: ['platform-engineering'] }
  ];
  const source = { basics: {},
    work: [{ name: 'Role', custom: { highlights } }],
    projects: [{ name: 'Project', custom: { highlights: structuredClone(highlights) } }]
  };
  const original = structuredClone(source);
  const filtered = filterResume(source,
    parseKeywords('troubleshooting|platform engineering|security|agentic engineering'));
  const expected = ['Troubleshooting first', 'Troubleshooting second',
    'Platform first', 'Platform second', 'Security', 'Agentic'];
  for (const item of [filtered.work[0], filtered.projects[0]]) {
    assert.deepEqual(item.custom.highlights.map(highlight => highlight.summary), expected);
  }
  const markdown = renderMarkdown(filtered);
  for (let index = 1; index < expected.length; index++) {
    assert.ok(markdown.indexOf(expected[index - 1]) < markdown.indexOf(expected[index]));
  }
  assert.deepEqual(source, original);
});

test('a shared highlight appears once at its first selected keyword and counts toward each keyword limit', () => {
  const source = { work: [{ name: 'Example', custom: { highlights: [
    { summary: 'both', keywords: ['platform-engineering', 'leadership'] },
    { summary: 'platform', keywords: ['platform-engineering'] },
    { summary: 'leadership', keywords: ['leadership'] }
  ] } }] };
  const filtered = filterResume(source, parseKeywords('leadership:2|platform engineering:2'));
  assert.deepEqual(filtered.work[0].custom.highlights.map(highlight => highlight.summary),
    ['both', 'leadership', 'platform']);
  const limited = filterResume(source, parseKeywords('leadership:1|platform engineering:1'));
  assert.deepEqual(limited.work[0].custom.highlights.map(highlight => highlight.summary), ['both']);
});

test('entry-level keywords also honor a highlight limit', () => {
  const source = { work: [{ name: 'Example', keywords: ['leadership'],
    custom: { highlights: [{ summary: 'first' }, { summary: 'second' }] } }] };
  assert.deepEqual(filterResume(source, parseKeywords('leadership:1')).work[0].custom.highlights,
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
  const source = { basics: { name: 'Example', email: 'example@example.com' } };
  const filtered = filterResume(source, [], { hideEmail: true });
  assert.equal(source.basics.email, 'example@example.com');
  assert.ok(!Object.hasOwn(filtered.basics, 'email'));
  assert.ok(!renderMarkdown(filtered).includes(source.basics.email));
  assert.ok(!render(filtered, { interactive: true }).includes(source.basics.email));
  assert.ok(!JSON.stringify(filtered).includes(source.basics.email));
});

test('excluding projects works with and without keyword filters in every output', () => {
  const source = { basics: {}, projects: [
    { name: 'Security project', keywords: ['security'] },
    { name: 'Unrelated project', keywords: ['platform-engineering'] }
  ] };
  for (const keywords of [[], parseKeywords('security|leadership:1')]) {
    const filtered = filterResume(source, keywords, { includeProjects: false });
    assert.deepEqual(filtered.projects, []);
    assert.ok(!renderMarkdown(filtered).includes('## Projects'));
    assert.ok(!render(filtered, { interactive: true }).includes("Projects I'm proud of"));
  }
  assert.deepEqual(filterResume(source, []).projects, source.projects);
  assert.deepEqual(filterResume(source, parseKeywords('security')).projects, [source.projects[0]]);
});

test('numeric project limit applies after keyword matching', () => {
  const source = { projects: [
    { name: 'Unrelated', keywords: ['security'] },
    { name: 'First match', keywords: ['platform-engineering'] },
    { name: 'Second match', keywords: ['product-engineering'] },
    { name: 'Third match', keywords: ['platform-engineering'] }
  ] };
  const keywords = parseKeywords('platform engineering|product engineering');
  assert.deepEqual(filterResume(source, keywords).projects, source.projects.slice(1));
  assert.deepEqual(filterResume(source, keywords, { includeProjects: 2 }).projects,
    source.projects.slice(1, 3));
  assert.deepEqual(filterResume(source, [], { includeProjects: 2 }).projects,
    source.projects.slice(0, 2));
  assert.deepEqual(filterResume(source, keywords, { includeProjects: 0 }).projects, []);
});

test('exclusion removes tagged projects before the project limit is applied', () => {
  const source = { basics: {}, projects: [
    { name: 'Personal project', keywords: ['product-engineering', '@personal'] },
    { name: 'First professional project', keywords: ['product-engineering'] },
    { name: 'Second professional project', keywords: ['product-engineering'] },
    { name: 'Third professional project', keywords: ['product-engineering'] }
  ] };
  const keywords = parseKeywords('product engineering|!@personal');
  const filtered = filterResume(source, keywords, { includeProjects: 2 });
  assert.deepEqual(filtered.projects, source.projects.slice(1, 3));
  assert.ok(!renderMarkdown(filtered).includes('Personal project'));
  assert.ok(!render(filtered).includes('Personal project'));
});

test('exclusion removes individual highlights and does not spend a highlight limit', () => {
  const source = { work: [{ name: 'Example', custom: { highlights: [
    { summary: 'personal first', keywords: ['leadership', 'personal'] },
    { summary: 'professional second', keywords: ['leadership'] },
    { summary: 'professional third', keywords: ['leadership'] }
  ] } }] };
  const filtered = filterResume(source, parseKeywords('leadership:1|!personal'));
  assert.deepEqual(filtered.work[0].custom.highlights.map(highlight => highlight.summary),
    ['professional second']);
});

test('exclusion alone keeps untagged entries and drops tagged entries and highlights', () => {
  const entries = [
    { name: 'Untagged' },
    { name: 'Personal', keywords: ['personal'] },
    { name: 'Professional', keywords: ['security'], custom: { highlights: [
      { summary: 'Personal highlight', keywords: ['personal'] },
      { summary: 'Untagged highlight' }
    ] } }
  ];
  const source = { work: structuredClone(entries), projects: structuredClone(entries) };
  const filtered = filterResume(source, parseKeywords('!personal'));
  for (const items of [filtered.work, filtered.projects]) {
    assert.deepEqual(items.map(item => item.name), ['Untagged', 'Professional']);
    assert.deepEqual(items[1].custom.highlights, [{ summary: 'Untagged highlight' }]);
  }
});
