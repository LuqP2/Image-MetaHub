import { useEffect, useState } from 'react';

type Day = { day: string; count: number };
type TrialDay = Day & { kind: 'initial' | 'reactivation' };
type SaleDay = Day & { currency: string | null; plan: string; amount: number | null; unknown_amounts: number };
type OverviewData = {
  period: { from: string; to: string; previousFrom: string; previousTo: string };
  trials: { days: TrialDay[]; firstDay: string | null; campaigns: { campaign: string; count: number }[];
    distribution: { reactivations: number; count: number }[]; active: number } | null;
  sales: { days: SaleDay[]; firstDay: string | null } | null;
  survey: { days: Day[] } | null;
};
const dayMs = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const count = (rows: Day[]) => rows.reduce((sum, row) => sum + row.count, 0);
const number = new Intl.NumberFormat('pt-BR');
const date = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: 'short' });
const periodRows = <T extends Day>(rows: T[], from: string, to: string) => rows.filter(row => row.day >= from && row.day <= to);

function Trend({ title, rows, from, to }: { title: string; rows: Day[]; from: string; to: string }) {
  const start = Date.parse(from);
  const days = Math.round((Date.parse(to) - start) / dayMs) + 1;
  const step = Math.max(1, Math.ceil(days / 30));
  const buckets = Array.from({ length: Math.ceil(days / step) }, (_, i) => {
    const first = iso(start + i * step * dayMs);
    const last = iso(start + Math.min(days - 1, (i + 1) * step - 1) * dayMs);
    return { first, last, count: count(periodRows(rows, first, last)) };
  });
  const max = Math.max(1, ...buckets.map(bucket => bucket.count));
  const label = (first: string, last: string) => date.format(new Date(first)) + (first === last ? '' : ' a ' + date.format(new Date(last)));
  return <article className="card"><h2>{title}</h2>
    <div className="chart" aria-hidden="true">{buckets.map(bucket => <meter key={bucket.first} min={0} max={max} value={bucket.count} title={label(bucket.first, bucket.last) + ' · ' + bucket.count} />)}</div>
    <div className="chart-range"><span>{date.format(new Date(from))}</span><span>{date.format(new Date(to))}</span></div>
    <details><summary>Ver valores</summary><table><tbody>{buckets.map(bucket => <tr key={bucket.first}><th scope="row">{label(bucket.first, bucket.last)}</th><td>{number.format(bucket.count)}</td></tr>)}</tbody></table></details>
  </article>;
}

function Metric({ title, value, previous, covered }: { title: string; value: number | null; previous?: number; covered?: boolean }) {
  return <article className="card metric"><h2>{title}</h2><strong>{value === null ? '—' : number.format(value)}</strong>
    <p>{value === null ? 'Fonte indisponível' : covered === false ? 'Cobertura anterior não confirmada' : previous === undefined ? 'Neste período' :
      'Antes: ' + number.format(previous) + ' · ' + (value - previous > 0 ? '+' : '') + number.format(value - previous)}</p></article>;
}

export function Overview({ openSurvey }: { openSurvey: (range: { from: string; to: string }) => void }) {
  const [range, setRange] = useState(() => {
    const now = Date.now();
    return { from: iso(now - 30 * dayMs), to: iso(now - dayMs) };
  });
  const [data, setData] = useState<OverviewData>();
  const [error, setError] = useState('');
  const today = iso(Date.now());
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError('');
    fetch('/api/overview?' + new URLSearchParams(range), { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error(response.status === 400 ? 'Escolha um período válido de até 366 dias.' : 'Não foi possível carregar a visão geral.');
      setData(await response.json());
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [range]);
  const selected = <T extends Day>(rows: T[] = []) => periodRows(rows, range.from, range.to);
  const previous = (rows: Day[] = []) => data ? count(periodRows(rows, data.period.previousFrom, data.period.previousTo)) : 0;
  const initials = data?.trials?.days.filter(row => row.kind === 'initial');
  const reactivations = data?.trials?.days.filter(row => row.kind === 'reactivation');
  const trialCovered = Boolean(data?.trials?.firstDay && data.trials.firstDay <= data.period.previousFrom);
  const salesCovered = Boolean(data?.sales?.firstDay && data.sales.firstDay <= data.period.previousFrom);
  const salesRows = selected(data?.sales?.days);
  const totals = new Map<string, number>();
  for (const row of salesRows) {
    if (row.currency && row.amount !== null) totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.amount);
  }
  const plans = new Map<string, number>();
  for (const row of salesRows) plans.set(row.plan, (plans.get(row.plan) ?? 0) + row.count);
  function formatMoney(minor: number, currency: string) {
    const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency });
    return formatter.format(minor / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2));
  }

  return <>
    <div className="heading"><div><h1>Visão geral</h1><p>Trials, respostas e vendas</p></div></div>
    <div className="filters">
      {[1, 7, 30, 90].map(days => <button key={days} onClick={() => {
        const now = Date.now();
        setRange(days === 1 ? { from: today, to: today } : { from: iso(now - days * dayMs), to: iso(now - dayMs) });
      }}>{days === 1 ? 'Hoje' : days + ' dias'}</button>)}
      <label>De<input type="date" value={range.from} max={range.to} onChange={event => { if (event.target.value) setRange({ ...range, from: event.target.value }); }} /></label>
      <label>Até<input type="date" value={range.to} min={range.from} max={today} onChange={event => { if (event.target.value) setRange({ ...range, to: event.target.value }); }} /></label>
      <span>UTC</span>
    </div>
    {error && <p className="notice" role="alert">{error}</p>}
    {!data && !error && <p className="notice" role="status">Carregando…</p>}
    {data && <>
      {range.to === today && <p className="notice">Hoje ainda está em andamento. A comparação anterior usa o mesmo tempo decorrido para trials e vendas.</p>}
      <div className="metrics">
        <Metric title="Novos trials" value={initials ? count(selected(initials)) : null} previous={previous(initials)} covered={trialCovered} />
        <Metric title="Reativações" value={reactivations ? count(selected(reactivations)) : null} previous={previous(reactivations)} covered={trialCovered} />
        <Metric title="Respostas" value={data.survey ? count(selected(data.survey.days)) : null} previous={range.to === today ? undefined : previous(data.survey?.days)} />
        <Metric title="Pagamentos confirmados" value={data.sales ? count(salesRows) : null} previous={previous(data.sales?.days)} covered={salesCovered} />
      </div>
      {trialCovered && salesCovered && initials &&
        count(selected(initials)) > previous(initials) && count(salesRows) < previous(data.sales?.days) &&
        <p className="notice">Neste recorte, as primeiras ativações aumentaram de {number.format(previous(initials))} para {number.format(count(selected(initials)))} e os pagamentos caíram de {number.format(previous(data.sales?.days))} para {number.format(count(salesRows))}.</p>}
      <div className="question-grid">
        {initials && <Trend title="Primeiras ativações" rows={initials} {...range} />}
        {reactivations && <Trend title="Reativações" rows={reactivations} {...range} />}
        {data.sales && <Trend title="Pagamentos" rows={salesRows} {...range} />}
        {data.survey && <article className="card"><h2>Respostas do formulário</h2><p>{count(selected(data.survey.days))} envios neste período.</p>
          <button onClick={() => openSurvey(range)}>Explorar respostas</button></article>}
        {data.trials && <article className="card"><h2>Trials e campanhas</h2>
          <p>{number.format(data.trials.active)} válidos ao fim do recorte · Primeira ativação registrada {data.trials.firstDay ?? 'indisponível'}</p>
          <h3>Resgates no período</h3>
          {data.trials.campaigns.length ? <table><tbody>{data.trials.campaigns.map(row => <tr key={row.campaign}><th scope="row">{row.campaign}</th><td>{number.format(row.count)}</td></tr>)}</tbody></table> : <p>Nenhum resgate registrado.</p>}
          <h3>Resgates acumulados por máquina</h3>
          <table><tbody>{[0, 1, 2, 3].map(value => <tr key={value}><th scope="row">{value === 3 ? '3 ou mais' : value}</th><td>{number.format(data.trials!.distribution.find(row => row.reactivations === value)?.count ?? 0)}</td></tr>)}</tbody></table>
          <p>A modalidade de ativação e o histórico dos trials locais estão indisponíveis.</p>
        </article>}
        {data.sales && <article className="card"><h2>Vendas</h2><p>Valor bruto dos pagamentos registrados, por moeda</p>
          {totals.size ? <table><tbody>{[...totals].map(([currency, total]) => <tr key={currency}><th scope="row">{currency.toUpperCase()}</th><td>{formatMoney(total, currency)}</td></tr>)}</tbody></table> : <p>Nenhum valor registrado no recorte.</p>}
          <h3>Pagamentos por plano</h3><table><tbody>{[...plans].map(([plan, total]) => <tr key={plan}><th scope="row">{{ lifetime: 'Vitalício', monthly: 'Mensal', annual: 'Anual', subscription: 'Assinatura' }[plan] ?? plan}</th><td>{number.format(total)}</td></tr>)}</tbody></table>
          <p>Inclui renovações · Primeiro pagamento registrado {data.sales.firstDay ?? 'indisponível'}</p>
          {salesRows.some(row => row.unknown_amounts > 0 || !row.currency) && <p>Alguns pagamentos têm valor ou moeda indisponível.</p>}
        </article>}
      </div>
    </>}
  </>;
}
