import { legacySurveyQuestions, surveyQuestions, surveySelectedOptions } from '../../../utils/surveyContract.mjs';

const filters = {
  audience: 'audience',
  platform: 'platform',
  locale: 'locale',
  app: 'app_version',
};

export function isDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function surveyStats(rows, version) {
  const stats = new Map();
  for (const row of rows) {
    const answers = JSON.parse(row.answers);
    const questions = version === 1 ? legacySurveyQuestions(row.audience) : surveyQuestions(row.audience, answers);
    for (const id of questions) {
      if (!stats.has(id)) stats.set(id, { id, eligible: 0, answered: 0, options: new Map() });
      const entry = stats.get(id);
      entry.eligible++;
      const options = surveySelectedOptions(answers[id]).filter(value => typeof value === 'string' && value.trim());
      if (!options.length) continue;
      entry.answered++;
      if (id === 'pro_wish' || id === 'change_needed') continue;
      for (const value of new Set(options)) entry.options.set(value, (entry.options.get(value) ?? 0) + 1);
    }
  }
  return [...stats.values()].map(entry => ({ ...entry, options: [...entry.options].sort((a, b) => b[1] - a[1]) }));
}

export async function querySurvey(db, params) {
  const version = params.get('version') === '1' ? 1 : 2;
  const where = ['survey_version = ?'];
  const args = [version];
  for (const [key, column] of Object.entries(filters)) {
    const value = params.get(key)?.slice(0, 80);
    if (value) {
      where.push(column + ' = ?');
      args.push(value);
    }
  }
  for (const [key, operator] of [['from', '>='], ['to', '<=']]) {
    const day = params.get(key);
    if (day && isDay(day)) {
      where.push('received_day ' + operator + ' ?');
      args.push(day);
    }
  }
  const question = params.get('question');
  const option = params.get('option');
  if (/^[a-z_]+$/.test(question ?? '') && option && option.length <= 80) {
    where.push('EXISTS (SELECT 1 FROM json_each(answers, ?) AS answer WHERE answer.value = ?)');
    args.push('$.' + question, option);
  }
  const query = params.get('q')?.trim().slice(0, 120);
  if (query) {
    where.push('instr(lower(comment || details || answers), lower(?)) > 0');
    args.push(query);
  }
  const offset = Math.min(1_000_000, Math.max(0, Number.parseInt(params.get('offset') ?? '', 10) || 0));
  const condition = where.join(' AND ');
  const projection = 'received_day, app_version, platform, locale, audience, answers, details, comment';
  // Limit the combined D1 payload to a page of comments and compact aggregates.
  const [count, page, summary, choices] = await db.batch([
    db.prepare('SELECT COUNT(*) AS total FROM survey_responses WHERE ' + condition).bind(...args),
    db.prepare('SELECT ' + projection + ' FROM survey_responses WHERE ' + condition +
      ' ORDER BY received_day DESC, submission_id DESC LIMIT 20 OFFSET ?').bind(...args, offset),
    db.prepare('SELECT audience, answers FROM survey_responses WHERE ' + condition +
      ' ORDER BY received_day DESC, submission_id DESC LIMIT 1000').bind(...args),
    db.prepare('SELECT DISTINCT app_version, platform, locale FROM survey_responses WHERE survey_version = ?').bind(version),
  ]);
  return {
    total: count.results[0].total,
    sample: summary.results.length,
    stats: surveyStats(summary.results, version),
    rows: page.results.map(row => ({ ...row, answers: JSON.parse(row.answers), details: JSON.parse(row.details) })),
    filters: Object.fromEntries(Object.entries(filters).filter(([key]) => key !== 'audience').map(([key, column]) =>
      [key, [...new Set(choices.results.map(row => row[column]))].sort()])),
  };
}
