"use client";

import { useMemo, useState } from "react";
import {
  COR_FASE, FASES_ABERTAS, aberta, eur, ganha, metaDoMes, perdida, ponderado, primeiroDia, probDe,
  rotuloMes, ultimosMeses, valorDe, type DealBase,
} from "@/lib/pipeline";
import { dataCurta } from "@/lib/tipos";

export type DealLead = DealBase & { id: string; nome: string; setor: string | null; contacto: string | null; responsavel: string | null };
export type Meta = { mes: string; valor: number };

const W = 640, H = 210, PX = 8, PT = 14, PB = 24;

function caminho(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
}

export function PipelineVisao<L extends DealLead>({ leads, metas, hoje, onAbrir, onMeta }: {
  leads: L[]; metas: Meta[]; hoje: string; onAbrir: (l: L) => void; onMeta: (valor: number) => void;
}) {
  const [janela, setJanela] = useState<6 | 12>(12);
  const [hover, setHover] = useState<number | null>(null);
  const mesAtual = primeiroDia(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1);

  const d = useMemo(() => {
    const ganhas = leads.filter(ganha);
    const porMes = (mes: string) => ganhas.filter((l) => l.fechado_em?.slice(0, 7) === mes.slice(0, 7)).reduce((s, l) => s + valorDe(l), 0);
    const mesAnt = ultimosMeses(mesAtual, 2)[0];
    const ganhoMes = porMes(mesAtual), ganhoAnt = porMes(mesAnt);
    const abertas = leads.filter(aberta);
    const fechadas = ganhas.length + leads.filter(perdida).length;
    const meses = ultimosMeses(mesAtual, janela);
    const serie = meses.map((m) => ({ mes: m, ganho: porMes(m), meta: metaDoMes(metas, m) }));
    const [a, m0] = [+mesAtual.slice(0, 4), +mesAtual.slice(5, 7) - 1];
    const tri = Math.floor(m0 / 3) * 3;
    const mesesTri = [0, 1, 2].map((i) => primeiroDia(a, tri + i));
    const ganhoTri = mesesTri.reduce((s, m) => s + porMes(m), 0);
    const metaTri = mesesTri.map((m) => metaDoMes(metas, m));
    const temMetaTri = metaTri.some((x) => x !== null);
    const porFase = FASES_ABERTAS.map((f) => {
      const ls = abertas.filter((l) => l.fase === f);
      return { fase: f, n: ls.length, valor: ls.reduce((s, l) => s + valorDe(l), 0) };
    });
    return {
      ganhoMes, variacao: ganhoAnt > 0 ? Math.round(((ganhoMes - ganhoAnt) / ganhoAnt) * 100) : null,
      aberto: abertas.reduce((s, l) => s + valorDe(l), 0), nAbertas: abertas.length,
      conversao: fechadas ? Math.round((ganhas.length / fechadas) * 100) : null, fechadas,
      serie, total: serie.reduce((s, x) => s + x.ganho, 0), noAlvo: serie.filter((x) => x.meta !== null && x.ganho >= (x.meta ?? 0)).length,
      comMeta: serie.filter((x) => x.meta !== null).length,
      ganhoTri, metaTri: temMetaTri ? metaTri.reduce<number>((s, x) => s + (x ?? 0), 0) : null,
      trimestre: Math.floor(m0 / 3) + 1,
      porFase, quentes: abertas.filter((l) => valorDe(l) > 0).sort((x, y) => ponderado(y) - ponderado(x)).slice(0, 6),
    };
  }, [leads, metas, janela, mesAtual]);

  const maxY = Math.max(1, ...d.serie.flatMap((x) => [x.ganho, x.meta ?? 0])) * 1.15;
  const X = (i: number) => PX + (i * (W - 2 * PX)) / Math.max(1, d.serie.length - 1);
  const Y = (v: number) => PT + (1 - v / maxY) * (H - PT - PB);
  const ptsGanho = d.serie.map((s, i) => [X(i), Y(s.ganho)] as [number, number]);
  const ptsMeta = d.serie.map((s, i) => [X(i), Y(s.meta ?? 0)] as [number, number]);
  const haMeta = d.comMeta > 0;
  const pctTri = d.metaTri ? Math.min(100, Math.round((d.ganhoTri / d.metaTri) * 100)) : null;
  const totalMix = d.porFase.reduce((s, f) => s + f.valor, 0);
  const sh = hover !== null ? d.serie[hover] : null;

  function definirMeta() {
    const v = prompt(`Meta de vendas para ${rotuloMes(mesAtual)} (€). Vale também para os meses seguintes até definires outra.`, String(metaDoMes(metas, mesAtual) ?? ""));
    if (v === null) return;
    const n = Number(v.replace(/\s/g, "").replace(",", "."));
    if (Number.isFinite(n) && n >= 0) onMeta(n);
  }

  return (
    <div className="grid" style={{ gap: 14 }}>
      <div className="grid kpis">
        <div className="kpi hi">
          <div className="v num">{eur(d.ganhoMes)}</div>
          <div className="n">Ganho este mês {d.variacao !== null && <span className={"pill " + (d.variacao >= 0 ? "lime" : "coral")} style={{ marginLeft: 6 }}>{d.variacao >= 0 ? "+" : ""}{d.variacao}% vs mês anterior</span>}</div>
        </div>
        <div className="kpi"><div className="v num">{eur(d.aberto)}</div><div className="n">Pipeline em aberto · {d.nAbertas} {d.nAbertas === 1 ? "negócio" : "negócios"}</div></div>
        <div className="kpi"><div className="v num">{d.conversao === null ? "—" : d.conversao + "%"}</div><div className="n">Taxa de conversão{d.fechadas ? ` · ${d.fechadas} fechados` : " · sem negócios fechados"}</div></div>
      </div>

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0, flex: 1 }}>Receita ganha</h3>
          <div className="seg">
            {([6, 12] as const).map((n) => <button key={n} type="button" className={"sb" + (janela === n ? " on" : "")} onClick={() => setJanela(n)}>{n}M</button>)}
          </div>
          <button type="button" className="btn sm" onClick={definirMeta}>{haMeta ? "Alterar meta" : "Definir meta"}</button>
        </div>
        <div style={{ margin: "10px 0 2px" }}>
          <span className="num" style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.04em" }}>{eur(d.total)}</span>
          <span className="faint" style={{ marginLeft: 8, fontSize: 12 }}>
            ganhos em {janela} meses{haMeta ? ` · ${d.noAlvo} de ${d.comMeta} na meta` : " · sem meta definida"}
          </span>
        </div>
        <div style={{ position: "relative" }}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Receita ganha por mês" style={{ width: "100%", height: "auto", display: "block" }}
            onMouseLeave={() => setHover(null)}
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - r.left) / r.width) * W;
              setHover(Math.max(0, Math.min(d.serie.length - 1, Math.round(((x - PX) / (W - 2 * PX)) * (d.serie.length - 1)))));
            }}>
            <defs><linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--lime)" stopOpacity=".28" /><stop offset="1" stopColor="var(--lime)" stopOpacity="0" /></linearGradient></defs>
            {[0, 0.5, 1].map((f) => <line key={f} x1={PX} x2={W - PX} y1={Y(maxY * f / 1.15)} y2={Y(maxY * f / 1.15)} stroke="var(--line-soft)" />)}
            {d.serie.length > 1 && <path d={`${caminho(ptsGanho)} L${X(d.serie.length - 1)},${H - PB} L${X(0)},${H - PB} Z`} fill="url(#gr)" />}
            {haMeta && <path d={caminho(ptsMeta)} fill="none" stroke="var(--moss)" strokeWidth="1.4" strokeDasharray="5 5" />}
            <path d={caminho(ptsGanho)} fill="none" stroke="var(--lime)" strokeWidth="2.2" strokeLinecap="round" />
            {hover !== null && <><line x1={X(hover)} x2={X(hover)} y1={PT} y2={H - PB} stroke="var(--line)" /><circle cx={X(hover)} cy={Y(d.serie[hover].ganho)} r="4.5" fill="var(--lime)" stroke="var(--abyss)" strokeWidth="2" /></>}
            {d.serie.map((s, i) => (i % (janela === 12 ? 2 : 1) === 0) && <text key={s.mes} x={X(i)} y={H - 6} textAnchor="middle" fontSize="10.5" fill="var(--faint)">{rotuloMes(s.mes)}</text>)}
          </svg>
          {sh && (
            <div className="card" style={{ position: "absolute", top: 0, left: `${(X(hover!) / W) * 100}%`, transform: `translateX(${hover! > d.serie.length / 2 ? "-105%" : "5%"})`, padding: "8px 11px", fontSize: 12, pointerEvents: "none", whiteSpace: "nowrap" }}>
              <b style={{ textTransform: "capitalize" }}>{rotuloMes(sh.mes)}</b><br />
              Ganho <b style={{ color: "var(--lime)" }}>{eur(sh.ganho)}</b>
              {sh.meta !== null && <><br /><span className="faint">Meta {eur(sh.meta)}</span></>}
            </div>
          )}
        </div>
        <div className="faint" style={{ fontSize: 11.5, display: "flex", gap: 14 }}>
          <span><span style={{ color: "var(--lime)" }}>●</span> Receita ganha</span>
          {haMeta && <span>╌╌ Meta mensal</span>}
        </div>
      </div>

      <div className="card">
        <h3 style={{ display: "flex" }}>Negócios quentes<span className="faint" style={{ marginLeft: "auto", fontWeight: 400, textTransform: "none", letterSpacing: 0 }}>por valor ponderado</span></h3>
        {d.quentes.length === 0 ? (
          <div className="empty" style={{ padding: "18px 0" }}>Sem negócios com valor. Define o valor de uma lead para ela aparecer aqui.</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))", gap: 10 }}>
            {d.quentes.map((l) => (
              <button key={l.id} type="button" onClick={() => onAbrir(l)} className="deal" style={{ background: COR_FASE[l.fase ?? ""] ?? "var(--amber)" }}>
                <span style={{ fontSize: 11, opacity: .75 }}>{l.fecho_previsto ? "Fecha " + dataCurta(l.fecho_previsto) : "Sem data de fecho"}</span>
                <b style={{ fontSize: 15, lineHeight: 1.2 }}>{l.nome}</b>
                <span style={{ fontSize: 11.5, opacity: .75 }}>{[l.setor, l.contacto].filter(Boolean).join(" · ") || "—"}</span>
                <span style={{ marginTop: "auto", display: "flex", alignItems: "baseline", gap: 6 }}>
                  <b className="num" style={{ fontSize: 20, letterSpacing: "-0.03em" }}>{eur(valorDe(l))}</b>
                  <span style={{ fontSize: 11, opacity: .75 }}>{l.fase} · {probDe(l)}%</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))" }}>
        <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <h3 style={{ alignSelf: "stretch", margin: 0 }}>Quota do T{d.trimestre}</h3>
          {pctTri === null ? (
            <div className="empty" style={{ padding: "18px 0" }}>Define uma meta mensal para ver a quota do trimestre.</div>
          ) : (
            <>
              <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={`Quota do trimestre: ${pctTri}%`}>
                <circle cx="70" cy="70" r="56" fill="none" stroke="var(--line)" strokeWidth="12" />
                <circle cx="70" cy="70" r="56" fill="none" stroke="var(--lime)" strokeWidth="12" strokeLinecap="round"
                  strokeDasharray={`${(pctTri / 100) * 351.86} 351.86`} transform="rotate(-90 70 70)" />
                <text x="70" y="70" textAnchor="middle" fontSize="28" fontWeight="700" fill="var(--mist)">{pctTri}%</text>
                <text x="70" y="90" textAnchor="middle" fontSize="10.5" fill="var(--faint)">da quota do T{d.trimestre}</text>
              </svg>
              <div className="faint" style={{ fontSize: 12 }}>{eur(d.ganhoTri)} de {eur(d.metaTri ?? 0)}</div>
            </>
          )}
        </div>

        <div className="card">
          <h3 style={{ margin: 0 }}>Distribuição por fase</h3>
          <div style={{ margin: "8px 0 2px" }}><span className="num" style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.04em" }}>{eur(totalMix)}</span>
            <span className="faint" style={{ marginLeft: 8, fontSize: 12 }}>em aberto · {d.nAbertas} negócios</span></div>
          <div style={{ display: "flex", height: 26, gap: 4, margin: "10px 0 12px" }}>
            {d.porFase.map((f) => <div key={f.fase} title={f.fase} style={{ flex: Math.max(f.valor, totalMix * 0.03) || 1, background: COR_FASE[f.fase], borderRadius: 8, opacity: f.n ? 1 : .25 }} />)}
          </div>
          {d.porFase.map((f) => (
            <div key={f.fase} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", fontSize: 13 }}>
              <span style={{ width: 9, height: 9, borderRadius: 9, background: COR_FASE[f.fase] }} />{f.fase}
              <span className="faint" style={{ marginLeft: "auto" }}>{f.n}</span><b className="num" style={{ minWidth: 76, textAlign: "right" }}>{eur(f.valor)}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
