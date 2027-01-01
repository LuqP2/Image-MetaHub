import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import messages from '../../../i18n/pt-BR.json';
import { surveyOptionGroup } from '../../../utils/surveyContract.mjs';
import './style.css';
import { Overview } from './overview';

const dictionary = messages as Record<string, string>;
const monthDay = (day: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(day));
const person = (value: string) => dictionary['survey.audience.' + value] ?? value;
const questionTitle = (value: string) => dictionary['survey.question.' + value] ?? value.replaceAll('_', ' ');
const optionTitle = (question: string, value: string, version: string) => {
  if (question === 'change_needed' || question === 'pro_wish') return value;
  const group = version === '1' ? question : surveyOptionGroup(question as Parameters<typeof surveyOptionGroup>[0], value);
  const key = group === 'features' && question !== 'interest_feature' ? 'featureShort' : group;
  return dictionary['survey.option.' + key + '.' + value] ?? value.replaceAll('_', ' ');
};
type Survey = {
  total: number;
  sample: number;
  filters: Record<string, string[]>;
  stats: { id: string; eligible: number; answered: number; options: [string, number][] }[];
  rows: { received_day: string; app_version: string; platform: string; locale: string; audience: string;
    answers: Record<string, string | string[] | null>; details: Record<string, string>; comment: string }[];
};

function SurveyPanel({ initialFilters }: { initialFilters: Record<string, string> }) {
  const [version, setVersion] = useState('2');
  const [filters, setFilters] = useState<Record<string, string>>(initialFilters);
  const [data, setData] = useState<Survey>();
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [view, setView] = useState('questions');
  const params = new URLSearchParams({ version, offset: String(offset), ...filters }).toString();

  useEffect(() => {
    const abort = new AbortController();
    setData(undefined);
    setError('');
    fetch('/api/survey?' + params, { signal: abort.signal })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 403 ? 'Sessão encerrada. Recarregue para entrar.' : 'Não foi possível consultar o formulário.');
        setData(await response.json());
      })
      .catch(error => { if (!abort.signal.aborted) setError(error.message); });
    return () => abort.abort();
  }, [params]);

  function filter(key: string, value: string) {
    setOffset(0);
    setFilters(current => ({ ...current, [key]: value }));
  }

  return <>
    <div className="heading"><div><h1>Formulário</h1><p>{data ? data.total.toLocaleString('pt-BR') + ' respostas no recorte' : 'Respostas dos usuários'}</p></div></div>
    <form className="filters" onSubmit={event => {
      event.preventDefault();
      filter('q', String(new FormData(event.currentTarget).get('q') ?? ''));
    }}>
      <label>Formulário<select value={version} onChange={event => { setVersion(event.target.value); setFilters({}); setOffset(0); }}><option value="2">Versão 2</option><option value="1">Versão 1</option></select></label>
      {[['audience', 'Perfil'], ['platform', 'Plataforma'], ['locale', 'Idioma'], ['app', 'Versão do app']].map(([key, name]) => {
        const available = key === 'audience' ? ['free', 'trial_active', 'trial_expired', 'pro'] : data?.filters[key] ?? [];
        return <label key={key}>{name}<select value={filters[key] ?? ''} onChange={event => filter(key, event.target.value)}>
          <option value="">Todos</option>{[...new Set([...available, filters[key]].filter(Boolean))].map(value => <option key={value} value={value}>{key === 'audience' ? person(value) : value}</option>)}
        </select></label>;
      })}
      <label>De<input type="date" value={filters.from ?? ''} max={filters.to} onChange={event => filter('from', event.target.value)} /></label>
      <label>Até<input type="date" value={filters.to ?? ''} min={filters.from} onChange={event => filter('to', event.target.value)} /></label>
      <label className="search">Buscar nas respostas<span><input key={version} name="q" placeholder="Comentário ou resposta" /><button>Buscar</button></span></label>
    </form>
    <div className="tabs">
      <button aria-pressed={view === 'questions'} onClick={() => setView('questions')}>Por pergunta</button>
      <button aria-pressed={view === 'responses'} onClick={() => setView('responses')}>Respostas individuais</button>
      {filters.option && <button onClick={() => filter('option', '')}>{optionTitle(filters.question, filters.option, version)} ×</button>}
      {filters.q && <button onClick={() => filter('q', '')}>Busca ativa ×</button>}
    </div>
    {error && <p role="alert" className="notice">{error}</p>}
    {!data && !error && <p role="status" className="notice">Carregando…</p>}
    {data?.total === 0 && <p className="notice">Nenhuma resposta neste recorte.</p>}
    {data && view === 'questions' && <>
      {data.stats.filter(item => ['purchase_barrier', 'purchase_motive', 'purchase_reason', 'discovery'].includes(item.id) && item.options.length > 0).map(item => {
        const [option, matches] = item.options[0];
        return <button key={item.id} className="survey-insight" onClick={() => {
          setFilters(current => ({ ...current, question: item.id, option }));
          setOffset(0);
          setView('responses');
        }}>{optionTitle(item.id, option, version)} · {matches} de {item.answered} respostas à pergunta “{questionTitle(item.id)}”{data.sample < data.total ? ' na amostra' : ''}</button>;
      })}
      {data.sample < data.total && <p className="notice">Os gráficos mostram as {data.sample.toLocaleString('pt-BR')} respostas mais recentes deste recorte.</p>}
      <div className="question-grid">{data.stats.map(item => <article className="card" key={item.id}>
        <h2>{questionTitle(item.id)}</h2>
        <p>{item.answered} de {item.eligible} responderam{item.eligible !== item.answered ? ' · ' + (item.eligible - item.answered) + ' em branco' : ''}</p>
        {item.options.map(([option, count]) => <button className="answer-bar" key={option} onClick={() => {
          setFilters(current => ({ ...current, question: item.id, option }));
          setOffset(0);
          setView('responses');
        }}>
          <span>{optionTitle(item.id, option, version)}</span><strong>{count} · {Math.round(100 * count / item.answered)}%</strong>
          <meter min={0} max={item.answered} value={count} aria-label={optionTitle(item.id, option, version)} />
        </button>)}
      </article>)}</div>
    </>}
    {data && view === 'responses' && <section className="responses">
      {data.rows.map((row, index) => <details key={params + index} className="card">
        <summary><strong>{person(row.audience)}</strong><span>{monthDay(row.received_day)} · {row.platform} · {row.locale} · v{row.app_version}</span></summary>
        {row.comment && <blockquote>{row.comment}</blockquote>}
        <dl>{Object.entries(row.answers).map(([id, answer]) => <div key={id}><dt>{questionTitle(id)}</dt>
          <dd>{answer ? (Array.isArray(answer) ? answer : [answer]).map(value => optionTitle(id, value, version)).join(' · ') : 'Em branco'}</dd>
          {Object.entries(row.details).filter(([key]) => key.startsWith(id + '.')).map(([key, detail]) => <dd className="detail" key={key}>{optionTitle(id, key.slice(id.length + 1), version)} · {detail}</dd>)}
        </div>)}</dl>
      </details>)}
      {data.total > 20 && <div className="pagination"><button disabled={offset === 0} onClick={() => setOffset(offset - 20)}>Anterior</button>
        <span>{offset + 1}–{Math.min(offset + 20, data.total)} de {data.total}</span>
        <button disabled={offset + 20 >= data.total} onClick={() => setOffset(offset + 20)}>Próxima</button></div>}
    </section>}
  </>;
}

function App() {
  const [page, setPage] = useState('overview');
  const [surveyRange, setSurveyRange] = useState<Record<string, string>>({});
  return <><header className="top"><div className="brand"><span className="mark">IM</span> Image MetaHub
    <nav className="nav" aria-label="Análises">
      <button aria-pressed={page === 'overview'} onClick={() => setPage('overview')}>Visão geral</button>
      <button aria-pressed={page === 'survey'} onClick={() => setPage('survey')}>Formulário</button>
    </nav>
  </div></header><main>
    {page === 'overview' ? <Overview openSurvey={range => { setSurveyRange(range); setPage('survey'); }} /> : <SurveyPanel initialFilters={surveyRange} />}
  </main></>;
}

createRoot(document.getElementById('root')!).render(<App />);
