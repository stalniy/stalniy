function normalize(keyword) {
  return String(keyword).trim().toLowerCase().replace(/[\s_]+/g, '-');
}

function parseKeywords(value) {
  if (!value?.trim()) return [];
  const keywords = new Map();
  for (const part of value.split('|').map(part => part.trim()).filter(Boolean)) {
    const match = /^(!?)([^:;]+?)(?:\s*[:;]\s*(\d+))?$/.exec(part);
    if (!match || !normalize(match[2]) || match[2].trim().startsWith('!') ||
        (match[1] && match[3] !== undefined)) {
      throw new Error(`Invalid resume keyword filter: ${part}. Use "keyword" or "keyword:count".`);
    }
    const maxHighlights = match[3] === undefined ? undefined : Number(match[3]);
    if (maxHighlights !== undefined && (!Number.isSafeInteger(maxHighlights) || maxHighlights < 1)) {
      throw new Error(`Invalid highlight limit for ${match[2]}: use a positive integer.`);
    }
    const keyword = normalize(match[2]);
    keywords.set(match[1] + keyword, { keyword, maxHighlights, exclude: Boolean(match[1]) });
  }
  return [...keywords.values()];
}

function parseIncludeProjects(value) {
  if (value === undefined || value === '') return true;
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value))) return Number(value);
  throw new Error('RESUME_INCLUDE_PROJECTS must be "true", "false", or a non-negative integer.');
}

function parseIncludeWorkSkills(value) {
  return [...new Set((value || '').split('|').map(normalize).filter(Boolean))];
}

function filterResume(rawResume, keywords, {
  includeProjects = true, hideEmail = false, includeWorkSkills = []
} = {}) {
  let resume = rawResume;
  if (hideEmail) {
    resume = { ...resume, basics: { ...resume.basics } };
    delete resume.basics.email;
  }
  const limitProjects = projects => includeProjects === true ? projects :
    includeProjects === false ? [] : projects.slice(0, includeProjects);
  if (!keywords.length) return includeProjects === true ? resume :
    { ...resume, projects: limitProjects(resume.projects || []) };
  const includedKeywords = keywords.filter(({ exclude }) => !exclude);
  const selected = new Set(includedKeywords.map(({ keyword }) => keyword));
  const excluded = new Set(keywords.filter(({ exclude }) => exclude).map(({ keyword }) => keyword));
  const matches = (values, selection) => (values || []).some(value => selection.has(normalize(value)));
  const availableHighlights = item => (item.custom?.highlights || [])
    .filter(highlight => !matches(highlight.keywords, excluded));
  const relevant = item => !matches(item.keywords, excluded) &&
    (!includedKeywords.length || matches(item.keywords, selected) ||
      availableHighlights(item).some(highlight => matches(highlight.keywords, selected)));
  const filterHighlights = item => {
    if (!item.custom?.highlights) return item;
    const highlights = availableHighlights(item);
    if (!includedKeywords.length) return { ...item, custom: { ...item.custom, highlights } };
    const included = new Set();
    for (const { keyword, maxHighlights } of includedKeywords) {
      const ownMatch = (item.keywords || []).some(value => normalize(value) === keyword);
      let count = 0;
      highlights.forEach((highlight, index) => {
        if ((!ownMatch && !(highlight.keywords || []).some(value => normalize(value) === keyword)) ||
            count >= (maxHighlights ?? Infinity)) return;
        included.add(index);
        count++;
      });
    }
    return { ...item, custom: { ...item.custom,
      highlights: [...included].map(index => highlights[index]) } };
  };
  const newestFirst = (a, b) => (b.startDate || '').localeCompare(a.startDate || '') ||
    (b.endDate || '').localeCompare(a.endDate || '');
  const selectedSkills = new Set(includeWorkSkills.map(normalize));
  const work = (resume.work || []).filter(relevant).sort(newestFirst).slice(0, 4);
  const includedWork = new Set(work);
  for (const item of resume.work || []) {
    if (!matches(item.keywords, excluded) && matches(item.skills, selectedSkills)) {
      includedWork.add(item);
    }
  }

  return {
    ...resume,
    work: [...includedWork].sort(newestFirst).map(filterHighlights),
    projects: limitProjects((resume.projects || []).filter(relevant)).map(filterHighlights)
  };
}

export { normalize, parseKeywords, parseIncludeProjects, parseIncludeWorkSkills, filterResume };
