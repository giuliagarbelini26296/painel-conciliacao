'use client';

import { useEffect, useState } from 'react';
import { Activity, ArrowDownToLine, CheckCircle2, CircleAlert, Clock3, Database, GitCompareArrows, Search, Wallet } from 'lucide-react';

const statuses = {
  matched: { label: 'Conciliado', metric: 'Conciliados', icon: CheckCircle2 },
  missing: { label: 'Sem pagamento', metric: 'Sem pagamento', icon: Clock3 },
  divergent: { label: 'Valor divergente', metric: 'Valor divergente', icon: CircleAlert },
};
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const timestamp = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const dateLabel = (date) => date.split('-').reverse().join('/');
const amount = (cents) => cents === null ? '—' : money.format(cents / 100);

async function api(path, options) {
  const response = await fetch('/api/' + path, { cache: 'no-store', ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Falha ao acessar o painel.');
  return data;
}

function Metrics({ result, active, onSelect }) {
  const matched = result?.summary.matched ?? 0;
  const total = result?.rows.length ?? 0;
  const rate = total ? Math.round(100 * matched / total) : 0;

  return <section className="metrics" aria-label="Indicadores da conciliação">
    {Object.entries(statuses).map(([key, { metric, icon: Icon }]) =>
      <button key={key} className={'metric ' + key} aria-pressed={active === key}
        onClick={() => onSelect(active === key ? '' : key)}>
        <span className="metric-icon"><Icon size={19} aria-hidden="true" /></span>
        <span>{metric}</span><strong>{result ? result.summary[key] : '—'}</strong>
      </button>
    )}
    <div className="metric rate">
      <span className="metric-icon"><Activity size={19} aria-hidden="true" /></span>
      <span>Taxa de conciliação</span><strong>{total ? rate + '%' : '—'}</strong>
      {total > 0 && <progress value={matched} max={total} aria-label="Proporção de pedidos conciliados" />}
    </div>
  </section>;
}

function exportCsv(rows) {
  const lines = ['Pedido;Data;Valor do pedido;Valor pago;Diferença;Status'];
  const decimal = (cents) => cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
  for (const row of rows) {
    lines.push([row.orderId, dateLabel(row.day), decimal(row.amount), decimal(row.paid),
      decimal(row.difference), statuses[row.status].label].join(';'));
  }
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'conciliacao.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Orders({ result, filter, setFilter }) {
  const [query, setQuery] = useState('');
  const rows = (result?.rows ?? []).filter((row) =>
    (!filter || row.status === filter) && String(row.orderId).includes(query.trim().replace(/^#/, ''))
  );
  return <section className="panel orders" aria-labelledby="orders-title">
    <div className="panel-heading">
      <div><h2 id="orders-title">Pedidos</h2><p>{result ? rows.length + ' de ' + result.rows.length + ' pedidos' : 'Execute uma conciliação para carregar os pedidos.'}</p></div>
      <button className="secondary" type="button" disabled={!rows.length} onClick={() => exportCsv(rows)}>
        <ArrowDownToLine size={16} aria-hidden="true" /> Exportar CSV
      </button>
    </div>
    <div className="filters">
      <label className="search"><Search size={17} aria-hidden="true" />
        <input aria-label="Buscar por número do pedido" placeholder="Buscar por número do pedido" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <label>Status
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">Todos</option>
          {Object.entries(statuses).map(([key, status]) => <option key={key} value={key}>{status.metric}</option>)}
        </select>
      </label>
    </div>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabela de pedidos">
      <table>
        <thead><tr>{['Pedido', 'Data', 'Valor do pedido', 'Valor pago', 'Diferença', 'Status'].map((label) =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{rows.length ? rows.map((row) =>
          <tr key={row.orderId}>
            <th scope="row">#{row.orderId}</th><td>{dateLabel(row.day)}</td>
            <td>{amount(row.amount)}</td><td>{amount(row.paid)}</td>
            <td className={row.difference < 0 ? 'negative' : ''}>{amount(row.difference)}</td>
            <td><span className={'badge ' + row.status}>{statuses[row.status].label}</span></td>
          </tr>) : <tr><td colSpan={6} className="empty">{result ? 'Nenhum pedido para os filtros selecionados.' : 'Os resultados aparecerão aqui.'}</td></tr>}</tbody>
      </table>
    </div>
  </section>;
}

export default function Dashboard() {
  const [config, setConfig] = useState(null);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [filter, setFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    api('config').then((data) => {
      const date = data.sampleDate || new Date().toLocaleDateString('sv-SE');
      setFrom(date);
      setTo(date);
      setConfig(data);
    }).catch(() => setFeedback('Não foi possível carregar a configuração. Recarregue a página para tentar novamente.'));
    api('history').then(setHistory).catch(() => setFeedback('Não foi possível carregar o histórico.'));
  }, []);

  async function run(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback('Conciliando pedidos…');
    try {
      const data = await api('runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to }),
      });
      setResult(data);
      setFeedback(data.rows.length ? data.rows.length + ' pedidos processados.' : 'Nenhum pedido encontrado no período.');
      await api('history').then(setHistory).catch(() => setFeedback('Conciliação concluída. Não foi possível atualizar o histórico.'));
    } catch (error) {
      setFeedback(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <header className="masthead"><div className="container top">
      <div className="brand"><span className="logo"><GitCompareArrows size={21} aria-hidden="true" /></span> Painel de Conciliação</div>
      {config && <span className="mode"><Database size={15} aria-hidden="true" />{config.mode === 'demo' ? 'Dados fictícios' : 'Bancos conectados'}</span>}
    </div></header>
    <main className="container">
      <section className="hero">
        <div><h1>Pedidos e pagamentos</h1><p>Compare pedidos do Oracle com pagamentos do SQL Server e identifique divergências por período.</p></div>
        <form onSubmit={run}>
          <label>Data inicial<input type="date" required value={from} onChange={(event) => setFrom(event.target.value)} /></label>
          <label>Data final<input type="date" required min={from || undefined} value={to} onChange={(event) => setTo(event.target.value)} /></label>
          <button className="primary" type="submit" disabled={!config || busy}><GitCompareArrows size={17} aria-hidden="true" />{busy ? 'Conciliando…' : 'Executar conciliação'}</button>
        </form>
        <p className="feedback" role="status">{feedback}</p>
      </section>
      <Metrics result={result} active={filter} onSelect={setFilter} />
      <Orders result={result} filter={filter} setFilter={setFilter} />
      <section className="panel" aria-labelledby="history-title">
        <div className="panel-heading"><h2 id="history-title"><Wallet size={20} aria-hidden="true" /> Histórico de execuções</h2></div>
        <ul className="history">
          {history.length ? history.map((entry) => <li key={entry.id}>
            <div><strong>{dateLabel(entry.from)} a {dateLabel(entry.to)}</strong><span>{timestamp.format(new Date(entry.ranAt))}</span></div>
            <div className="history-statuses">{Object.entries(statuses).map(([key, status]) =>
              <span className={'badge ' + key} key={key}>{entry.summary[key]} · {status.metric}</span>)}</div>
          </li>) : <li className="empty">Nenhuma execução registrada.</li>}
        </ul>
      </section>
    </main>
  </>;
}
