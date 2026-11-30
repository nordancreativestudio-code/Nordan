"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { SelectOpcoes } from "@/components/SelectOpcoes";
import { Gaveta } from "@/components/Gaveta";
import { useToast } from "@/components/Toast";
import { dataCurta, dataPt, linkEmail, linkSeguro, linkWhatsApp, nul, tabelaEmFalta } from "@/lib/tipos";
import { useEquipa, pc } from "@/components/Equipa";
import { PipelineVisao, type Meta } from "@/components/leads/PipelineVisao";
import { COR_FASE, FASES_ABERTAS, FASE_GANHO, FASE_PERDIDO, PROB_FASE, aberta, eur, ganha, perdida, ponderado, primeiroDia, probDe, valorDe } from "@/lib/pipeline";

type Lead = {
  id: string; nome: string; setor: string | null; subsetor: string | null; fase: string | null; estado: string; canal: string | null;
  contacto: string | null; telefone: string | null; email: string | null; web: string | null;
  primeiro_contacto: string | null; contacto_1: string | null; contacto_2: string | null; contacto_email: string | null;
  reuniao: string | null; ultimo_contacto: string | null; proximo_contacto: string | null; proximo_acao: string | null;
  decisor: string | null; cargo: string | null; resultado: string | null; motivo: string | null; formato: string | null;
  notas: string | null; cliente_id: string | null;
  valor: number | null; probabilidade: number | null; fecho_previsto: string | null; responsavel: string | null;
  aberto_em: string | null; fechado_em: string | null; origem: string | null;
};
type Email = {
  id: string; empresa: string; tipo: string | null; estado: string | null; email: string | null; enviado: string | null;
  hora: string | null; assunto: string | null; modelo: string | null; thread_url: string | null; respondeu: string | null;
  lead_id: string | null; notas: string | null;
};
const PESSOAS = ["Nuno", "André"];
const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
const novaLead = (): Partial<Lead> => ({ estado: "Novo", fase: FASES_ABERTAS[0], aberto_em: hoje(), probabilidade: null });

const TXT = ["nome", "subsetor", "contacto", "telefone", "email", "web", "proximo_acao", "decisor", "cargo", "motivo", "formato", "notas", "origem"] as const;
const SEL = ["setor", "fase", "canal", "resultado", "responsavel"] as const;
const DAT = ["primeiro_contacto", "contacto_1", "contacto_2", "contacto_email", "reuniao", "ultimo_contacto", "proximo_contacto", "fecho_previsto", "aberto_em"] as const;
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return String(v ?? "").trim() === "" || !Number.isFinite(n) ? null : n; };

export function LeadsView() {
  const [sb] = useState(() => createClient());
  const toast = useToast();
  const router = useRouter();
  const pedido = useSearchParams().get("lead");
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [emails, setEmails] = useState<Email[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const { pessoas } = useEquipa();
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<"geral" | "leads" | "emails">("geral");
  const [vista, setVista] = useState<"fase" | "setor">("fase");
  const [fPessoa, setFPessoa] = useState("");
  const [desfazer, setDesfazer] = useState<{ texto: string; antes: Lead } | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [fSetor, setFSetor] = useState("");
  const [fProx, setFProx] = useState(false);
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<Partial<Lead> | null>(null);
  const [formEmail, setFormEmail] = useState<Partial<Email> | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [arrastar, setArrastar] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const carregar = useCallback(async () => {
    const [l, e, m] = await Promise.all([
      sb.from("leads").select("*").order("nome").limit(5000),
      sb.from("emails_prospecao").select("*").order("enviado", { ascending: false, nullsFirst: false }).limit(5000),
      sb.from("metas_vendas").select("mes,valor").order("mes"),
    ]);
    const er = l.error ?? e.error;
    if (er) { setErro(tabelaEmFalta(er) ? "falta-migracao" : er.message); setLeads([]); return; }
    if (m.error) { setErro(tabelaEmFalta(m.error) ? "falta-0016" : m.error.message); setLeads([]); return; }
    setErro(null);
    setLeads((l.data as Lead[]).map((x) => ({ ...x, valor: x.valor === null ? null : Number(x.valor) })));
    setEmails(e.data as Email[]);
    setMetas((m.data ?? []).map((x) => ({ mes: x.mes as string, valor: Number(x.valor) })));
  }, [sb]);

  useEffect(() => { Promise.resolve().then(carregar); }, [carregar]);
  useEffect(() => {
    const h = () => (aba === "emails" ? setFormEmail({}) : setForm(novaLead()));
    window.addEventListener("nordan:novo", h);
    return () => window.removeEventListener("nordan:novo", h);
  }, [aba]);

  // ?lead=<id> (vindo do Calendário): abre a gaveta dessa lead
  useEffect(() => {
    if (!pedido || !leads) return;
    const l = leads.find((x) => x.id === pedido);
    Promise.resolve().then(() => { if (l) setForm(l); router.replace("/leads"); });
  }, [pedido, leads, router]);

  const t = hoje();
  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (leads ?? []).filter((l) =>
      (!fSetor || l.setor === fSetor) && (!fPessoa || l.responsavel === fPessoa) &&
      (!fProx || (l.proximo_contacto && l.proximo_contacto <= t)) &&
      (!q || [l.nome, l.contacto, l.email, l.telefone, l.notas, l.setor, l.proximo_acao].join(" ").toLowerCase().includes(q)));
  }, [leads, fSetor, fPessoa, fProx, busca, t]);

  const setores = useMemo(() => [...new Set((leads ?? []).map((l) => l.setor).filter(Boolean) as string[])].sort(), [leads]);
  const vencidos = (leads ?? []).filter((l) => aberta(l) && l.proximo_contacto && l.proximo_contacto <= t);
  const ativas = leads ?? [];
  const emailsDe = (id: string) => emails.filter((e) => e.lead_id === id);
  const nomeLead = useMemo(() => new Map((leads ?? []).map((l) => [l.id, l.nome])), [leads]);

  const colunas = useMemo(() => FASES_ABERTAS.map((c, i) => {
    const ls = filtradas.filter((l) => aberta(l) && (l.fase === c || (i === 0 && !FASES_ABERTAS.includes(l.fase as never))));
    return { fase: c, leads: ls, total: ls.reduce((a, l) => a + valorDe(l), 0) };
  }), [filtradas]);
  const mesAtual = primeiroDia(+t.slice(0, 4), +t.slice(5, 7) - 1);
  const fechadasMes = (fn: (l: Lead) => boolean) => (leads ?? []).filter((l) => fn(l) && l.fechado_em?.slice(0, 7) === mesAtual.slice(0, 7));
  const pAberto = ativas.filter(aberta);
  const aFecharMes = pAberto.filter((l) => l.fecho_previsto?.slice(0, 7) === mesAtual.slice(0, 7));
  const set = (k: keyof Lead, v: string | null) => setForm((f) => ({ ...f, [k]: v }));

  async function guardar() {
    if (!form?.nome?.trim()) return toast("O nome é obrigatório");
    const dados: Record<string, string | number | null> = { estado: form.estado || "Novo", nome: form.nome.trim() };
    for (const k of [...TXT, ...SEL, ...DAT]) if (k !== "nome") dados[k] = nul(form[k]) as string | null;
    dados.valor = num(form.valor);
    const prob = num(form.probabilidade);
    dados.probabilidade = prob === null ? null : Math.max(0, Math.min(100, Math.round(prob)));
    const antes = form.id ? leads?.find((x) => x.id === form.id) : undefined;
    if (dados.fase !== (antes?.fase ?? null)) Object.assign(dados, regrasFase(antes ?? {}, dados.fase as string | null), dados.fase === FASE_GANHO || dados.fase === FASE_PERDIDO ? {} : { probabilidade: dados.probabilidade ?? PROB_FASE[dados.fase as string] ?? null });
    setAGuardar(true);
    const r = form.id ? await sb.from("leads").update(dados).eq("id", form.id) : await sb.from("leads").insert(dados);
    setAGuardar(false);
    if (r.error) return toast("Erro: " + r.error.message);
    setForm(null); toast("Guardado"); carregar();
  }
  async function apagar() {
    if (!form?.id || !confirm("Apagar esta lead? Os emails ligados ficam sem lead.")) return;
    const r = await sb.from("leads").delete().eq("id", form.id);
    if (r.error) return toast("Erro: " + r.error.message);
    setForm(null); carregar();
  }
  /** Ajusta estado, data de fecho e probabilidade quando uma lead entra ou sai de Ganho/Perdido. */
  function regrasFase(antes: Partial<Lead>, fase: string | null) {
    const eraFechada = antes.fase === FASE_GANHO || antes.fase === FASE_PERDIDO;
    if (fase === FASE_GANHO) return { fase, estado: "Ganho", fechado_em: antes.fechado_em && eraFechada ? antes.fechado_em : t, probabilidade: 100 };
    if (fase === FASE_PERDIDO) return { fase, estado: "Perdido", fechado_em: antes.fechado_em && eraFechada ? antes.fechado_em : t, probabilidade: 0 };
    return eraFechada || antes.estado === "Ganho" || antes.estado === "Perdido"
      ? { fase, estado: "Conversa", fechado_em: null, probabilidade: PROB_FASE[fase ?? ""] ?? null }
      : { fase };
  }
  async function mover(id: string, fase: string) {
    const l = leads?.find((x) => x.id === id);
    if (!l || l.fase === fase) return;
    const mud = regrasFase(l, fase);
    setLeads((ls) => ls!.map((x) => (x.id === id ? { ...x, ...mud } : x)));
    const r = await sb.from("leads").update(mud).eq("id", id);
    if (r.error) { toast("Erro: " + r.error.message); carregar(); return; }
    if (fase === FASE_GANHO || fase === FASE_PERDIDO) {
      clearTimeout(timer.current);
      setDesfazer({ texto: `${l.nome} ${fase === FASE_GANHO ? "ganha" : "perdida"}${l.valor ? " · " + eur(l.valor) : ""}`, antes: l });
      timer.current = setTimeout(() => setDesfazer(null), 6000);
    }
  }
  async function anular() {
    const a = desfazer?.antes;
    if (!a) return;
    setDesfazer(null);
    const rest = { fase: a.fase, estado: a.estado, fechado_em: a.fechado_em, probabilidade: a.probabilidade };
    setLeads((ls) => ls!.map((x) => (x.id === a.id ? { ...x, ...rest } : x)));
    const r = await sb.from("leads").update(rest).eq("id", a.id);
    if (r.error) { toast("Erro: " + r.error.message); carregar(); }
  }
  async function guardarMeta(valor: number) {
    const r = await sb.from("metas_vendas").upsert({ mes: mesAtual, valor }, { onConflict: "mes" });
    if (r.error) return toast("Erro: " + r.error.message);
    toast("Meta guardada"); carregar();
  }

  const setE = (k: keyof Email, v: string | null) => setFormEmail((f) => ({ ...f, [k]: v }));
  async function guardarEmail() {
    if (!formEmail?.empresa?.trim()) return toast("A empresa é obrigatória");
    const dados: Record<string, string | null> = { empresa: formEmail.empresa.trim() };
    for (const k of ["tipo", "estado", "email", "enviado", "hora", "assunto", "modelo", "thread_url", "respondeu", "lead_id", "notas"] as const) dados[k] = nul(formEmail[k]) as string | null;
    setAGuardar(true);
    const r = formEmail.id ? await sb.from("emails_prospecao").update(dados).eq("id", formEmail.id) : await sb.from("emails_prospecao").insert(dados);
    setAGuardar(false);
    if (r.error) return toast("Erro: " + r.error.message);
    setFormEmail(null); toast("Guardado"); carregar();
  }
  async function apagarEmail() {
    if (!formEmail?.id || !confirm("Apagar este email?")) return;
    const r = await sb.from("emails_prospecao").delete().eq("id", formEmail.id);
    if (r.error) return toast("Erro: " + r.error.message);
    setFormEmail(null); carregar();
  }

  if (erro === "falta-migracao") return <div className="card"><div className="empty"><b>Falta correr a migração 0009</b>As tabelas de leads ainda não existem.</div></div>;
  if (erro === "falta-0016") return <div className="card"><div className="empty"><b>Falta correr a migração 0016</b>Corre supabase/migrations/0016_leads_pipeline.sql no SQL Editor do Supabase.</div></div>;
  if (erro) return <div className="card"><div className="empty"><b>Erro</b>{erro}</div></div>;
  if (!leads) return <div className="card"><div className="empty">A carregar…</div></div>;

  const avatar = (nome: string | null) => {
    if (!nome) return null;
    const p = pessoas.find((x) => x.nome === nome);
    return <span className="avatar" style={pc(p?.cor)} title={nome}>{p?.iniciais ?? nome.slice(0, 1)}</span>;
  };

  const cartao = (l: Lead) => {
    const atrasado = l.proximo_contacto && l.proximo_contacto <= t;
    return (
      <div key={l.id} className="pcard" draggable onDragStart={() => setArrastar(l.id)} onDragEnd={() => setArrastar(null)}
        onClick={() => setForm(l)} style={{ background: COR_FASE[l.fase ?? ""] ?? COR_FASE.Qualificação }}>
        <span className="pcab">{l.fecho_previsto ? "Fecha " + dataCurta(l.fecho_previsto) : "Sem data de fecho"}</span>
        <b className="pnome">{l.nome}</b>
        <span className="pcab">{[l.setor, l.contacto].filter(Boolean).join(" · ") || "—"}</span>
        <div className="prod">
          <b className="num">{l.valor ? eur(valorDe(l)) : "Sem valor"}</b>
          <span style={{ flex: 1 }} />
          {atrasado && <span className="pill" style={{ background: "rgba(0,40,31,.85)", color: "var(--coral)", borderColor: "transparent" }}>{dataCurta(l.proximo_contacto)}</span>}
          {avatar(l.responsavel)}
        </div>
        {l.proximo_acao && <span className="pcab">{l.proximo_acao}</span>}
      </div>
    );
  };

  const ganhoMes = fechadasMes(ganha), perdidoMes = fechadasMes(perdida);
  const proxFase = (l: Partial<Lead>) => { const i = FASES_ABERTAS.indexOf(l.fase as never); return i >= 0 && i < FASES_ABERTAS.length - 1 ? FASES_ABERTAS[i + 1] : i === FASES_ABERTAS.length - 1 ? FASE_GANHO : null; };

  const doLead = form?.id ? emailsDe(form.id) : [];

  return (
    <div className="grid" style={{ gap: 14 }}>
      <div className="seg" style={{ alignSelf: "start" }}>
        <button type="button" className={"sb" + (aba === "geral" ? " on" : "")} onClick={() => setAba("geral")}>Visão geral</button>
        <button type="button" className={"sb" + (aba === "leads" ? " on" : "")} onClick={() => setAba("leads")}>Pipeline</button>
        <button type="button" className={"sb" + (aba === "emails" ? " on" : "")} onClick={() => setAba("emails")}>Emails de prospeção<span className="tot" style={{ marginLeft: 6 }}>{emails.length}</span></button>
      </div>

      {aba === "geral" && <PipelineVisao leads={leads} metas={metas} hoje={t} onAbrir={setForm} onMeta={guardarMeta} />}

      {aba === "leads" && (
        <>
          <div className="grid kpis">
            <div className="kpi hi"><div className="v num">{eur(pAberto.reduce((a, l) => a + valorDe(l), 0))}</div><div className="n">Pipeline em aberto · {pAberto.length} negócios</div></div>
            <div className="kpi"><div className="v num">{eur(pAberto.reduce((a, l) => a + ponderado(l), 0))}</div><div className="n">Previsão ponderada</div></div>
            <div className="kpi"><div className="v num">{aFecharMes.length}<span className="pill amber" style={{ marginLeft: 8, fontSize: 12 }}>{eur(aFecharMes.reduce((a, l) => a + valorDe(l), 0))}</span></div><div className="n">A fechar este mês</div></div>
            <button type="button" className="kpi clic" style={{ textAlign: "left" }} onClick={() => setFProx(!fProx)}>
              <div className="v num" style={{ color: vencidos.length ? "var(--coral)" : undefined }}>{vencidos.length}</div>
              <div className="n">Contactos por fazer (hoje ou em atraso)</div></button>
          </div>

          <div className="card">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
              <input className="in" style={{ width: 200 }} placeholder="Pesquisar negócios…" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <div className="seg">
                <button type="button" className={"sb" + (!fPessoa ? " on" : "")} onClick={() => setFPessoa("")}>Todos</button>
                {PESSOAS.map((n) => <button key={n} type="button" className={"sb" + (fPessoa === n ? " on" : "")} style={pc(pessoas.find((p) => p.nome === n)?.cor)} onClick={() => setFPessoa(fPessoa === n ? "" : n)}>{n}</button>)}
              </div>
              <select className="in" style={{ width: "auto" }} value={fSetor} onChange={(e) => setFSetor(e.target.value)} aria-label="Setor">
                <option value="">Todos os setores</option>{setores.map((s) => <option key={s}>{s}</option>)}
              </select>
              <button type="button" className={"btn sm" + (fProx ? " pri" : "")} onClick={() => setFProx(!fProx)}>Contactos por fazer</button>
              <span style={{ flex: 1 }} />
              <div className="seg">
                <button type="button" className={"sb" + (vista === "fase" ? " on" : "")} onClick={() => setVista("fase")}>Quadro</button>
                <button type="button" className={"sb" + (vista === "setor" ? " on" : "")} onClick={() => setVista("setor")}>Lista</button>
              </div>
              <button className="btn pri" type="button" onClick={() => setForm(novaLead())}>+ Novo negócio</button>
            </div>

            {vista === "fase" && (
              <>
                <div className="pboard">
                  {colunas.map((c) => (
                    <div key={c.fase} className={"pcol" + (sobre === c.fase ? " over" : "")}
                      onDragOver={(e) => { e.preventDefault(); setSobre(c.fase); }} onDragLeave={() => setSobre(null)}
                      onDrop={() => { if (arrastar) mover(arrastar, c.fase); setArrastar(null); setSobre(null); }}>
                      <header>
                        <i style={{ background: COR_FASE[c.fase] }} /><b>{c.fase}</b><span className="ct">{c.leads.length}</span>
                        <span className="tt num">{eur(c.total)}</span>
                      </header>
                      <div className="corpo">
                        {c.leads.map(cartao)}
                        {c.leads.length === 0 && <div className="faint" style={{ fontSize: 12, padding: 6 }}>Largar aqui</div>}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="zonas">
                  {([[FASE_GANHO, "Ganho", ganhoMes, "ganho"], [FASE_PERDIDO, "Perdido", perdidoMes, "perdido"]] as const).map(([f, nome, ls, cls]) => (
                    <div key={f} className={"zona " + cls + (sobre === f ? " over" : "")}
                      onDragOver={(e) => { e.preventDefault(); setSobre(f); }} onDragLeave={() => setSobre(null)}
                      onDrop={() => { if (arrastar) mover(arrastar, f); setArrastar(null); setSobre(null); }}>
                      <b>{nome}</b>
                      <span className="faint">{ls.length} este mês{ls.length ? " · " + eur(ls.reduce((a, l) => a + valorDe(l), 0)) : ""}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {vista === "setor" && (() => {
              const ls = [...filtradas].sort((x, y) => ponderado(y) - ponderado(x));
              return ls.length === 0 ? <div className="empty" style={{ padding: "22px 0" }}>Nenhum negócio.</div> : (
                <div style={{ overflowX: "auto" }}>
                  <table><thead><tr><th>Negócio</th><th>Fase</th><th>Valor</th><th>Prob.</th><th>Ponderado</th><th>Fecho</th><th>Resp.</th><th>Próximo contacto</th></tr></thead>
                    <tbody>{ls.map((l) => (
                      <tr key={l.id} style={{ cursor: "pointer", opacity: perdida(l) ? 0.55 : 1 }} onClick={() => setForm(l)}>
                        <td>{l.nome}<div className="faint" style={{ fontSize: 11 }}>{[l.setor, l.contacto].filter(Boolean).join(" · ")}</div></td>
                        <td><span className="pill" style={{ color: COR_FASE[l.fase ?? ""] }}>{l.fase ?? "—"}</span></td>
                        <td className="num">{l.valor ? eur(valorDe(l)) : "—"}</td>
                        <td className="faint">{aberta(l) ? probDe(l) + "%" : "—"}</td>
                        <td className="num">{aberta(l) && l.valor ? eur(ponderado(l)) : "—"}</td>
                        <td className="faint">{dataPt(l.fecho_previsto) || "—"}</td>
                        <td className="faint">{l.responsavel ?? "—"}</td>
                        <td style={{ color: l.proximo_contacto && l.proximo_contacto <= t && aberta(l) ? "var(--coral)" : undefined }}>{dataPt(l.proximo_contacto) || "—"}</td>
                      </tr>))}</tbody></table>
                </div>
              );
            })()}
          </div>
        </>
      )}

      {aba === "emails" && <div className="card">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
          <input className="in" style={{ width: 200 }} placeholder="Pesquisar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <span style={{ flex: 1 }} />
          <button className="btn" type="button" onClick={() => setFormEmail({})}>+ Email</button>
        </div>
        {aba === "emails" && (() => {
          const q = busca.trim().toLowerCase();
          const ls = emails.filter((e) => !q || [e.empresa, e.email, e.assunto, e.tipo].join(" ").toLowerCase().includes(q));
          return ls.length === 0 ? <div className="empty" style={{ padding: "22px 0" }}>Sem emails de prospeção.</div> : (
            <div style={{ overflowX: "auto" }}>
              <table><thead><tr><th>Enviado</th><th>Empresa</th><th>Tipo</th><th>Estado</th><th>Assunto</th><th>Lead</th></tr></thead>
                <tbody>{ls.map((e) => (
                  <tr key={e.id} style={{ cursor: "pointer" }} onClick={() => setFormEmail(e)}>
                    <td style={{ whiteSpace: "nowrap" }}>{dataPt(e.enviado) || "—"}</td><td>{e.empresa}</td>
                    <td className="faint">{e.tipo ?? "—"}</td><td><span className={"pill" + (e.estado === "Respondeu" ? " lime" : "")}>{e.estado ?? "—"}</span></td>
                    <td className="faint">{e.assunto ?? "—"}</td><td className="faint">{nomeLead.get(e.lead_id ?? "") ?? "—"}</td>
                  </tr>))}</tbody></table>
            </div>
          );
        })()}
      </div>}

      {desfazer && (
        <div className="desfazer" role="status"><span>{desfazer.texto}</span><button type="button" onClick={anular}>Anular</button></div>
      )}

      <Gaveta aberta={form !== null} titulo={form?.id ? form.nome ?? "Lead" : "Nova lead"} onFechar={() => setForm(null)}
        rodape={form && <>{form.id && <button className="btn dgr" type="button" onClick={apagar}>Apagar</button>}<span style={{ flex: 1 }} />
          <button className="btn" type="button" onClick={() => setForm(null)}>Cancelar</button>
          <button className="btn pri" type="button" disabled={aGuardar} onClick={guardar}>{aGuardar ? "A guardar…" : "Guardar"}</button></>}>
        {form && (<>
          <div className="fld"><label>Nome / empresa</label><input className="in" autoFocus value={form.nome ?? ""} onChange={(e) => set("nome", e.target.value)} /></div>
          <div className="negocio">
            <div className="prog">{[...FASES_ABERTAS, FASE_GANHO].map((f, i) => {
              const ia = [...FASES_ABERTAS, FASE_GANHO].indexOf((form.fase ?? "") as never);
              return <button type="button" key={f} className={i <= ia ? "on" : ""} onClick={() => set("fase", f)} title={f}><i /><span>{f}</span></button>;
            })}</div>
            <div className="row2">
              <div className="fld"><label>Valor (€)</label><input className="in" inputMode="decimal" value={form.valor ?? ""} onChange={(e) => setForm((f) => ({ ...f, valor: e.target.value as unknown as number }))} /></div>
              <div className="fld"><label>Probabilidade (%)</label><input className="in" inputMode="numeric" placeholder={String(PROB_FASE[form.fase ?? ""] ?? "")} value={form.probabilidade ?? ""} onChange={(e) => setForm((f) => ({ ...f, probabilidade: e.target.value as unknown as number }))} /></div>
            </div>
            <div className="row2">
              <div className="fld"><label>Fecho previsto</label><input className="in" type="date" value={form.fecho_previsto ?? ""} onChange={(e) => set("fecho_previsto", e.target.value)} /></div>
              <div className="fld"><label>Responsável</label>
                <select className="in" value={form.responsavel ?? ""} onChange={(e) => set("responsavel", e.target.value || null)}>
                  <option value="">—</option>{PESSOAS.map((n) => <option key={n}>{n}</option>)}</select></div>
            </div>
            {form.valor ? <div className="faint" style={{ fontSize: 12 }}>Valor ponderado: <b className="num" style={{ color: "var(--mist)" }}>{eur(ponderado({ ...(form as Lead), valor: Number(String(form.valor).replace(",", ".")) || 0, probabilidade: num(form.probabilidade) }))}</b></div> : null}
            {form.id && proxFase(form) && <button type="button" className="btn pri sm" style={{ alignSelf: "flex-start" }}
              onClick={() => { const n = proxFase(form)!; setForm(null); mover(form.id!, n); }}>
              {proxFase(form) === FASE_GANHO ? "Marcar como ganho" : `Avançar para ${proxFase(form)}`}</button>}
          </div>
          <div className="row2">
            <div className="fld"><label>Setor</label><SelectOpcoes lista="lead_setor" valor={form.setor ?? ""} onChange={(v) => set("setor", v)} /></div>
            <div className="fld"><label>Subsetor</label><input className="in" value={form.subsetor ?? ""} onChange={(e) => set("subsetor", e.target.value)} /></div>
          </div>
          <div className="row2">
            <div className="fld"><label>Fase</label><SelectOpcoes lista="lead_fase" valor={form.fase ?? ""} onChange={(v) => set("fase", v)} /></div>
            <div className="fld"><label>Estado</label><SelectOpcoes lista="lead_estado" valor={form.estado ?? "Novo"} vazio={null} onChange={(v) => set("estado", v)} /></div>
          </div>
          <div className="row2">
            <div className="fld"><label>Canal</label><SelectOpcoes lista="lead_canal" valor={form.canal ?? ""} onChange={(v) => set("canal", v)} /></div>
            <div className="fld"><label>Resultado</label><SelectOpcoes lista="lead_resultado" valor={form.resultado ?? ""} onChange={(v) => set("resultado", v)} /></div>
          </div>
          <div className="row2">
            <div className="fld"><label>Pessoa de contacto</label><input className="in" value={form.contacto ?? ""} onChange={(e) => set("contacto", e.target.value)} /></div>
            <div className="fld"><label>Decisor</label><input className="in" value={form.decisor ?? ""} onChange={(e) => set("decisor", e.target.value)} /></div>
          </div>
          <div className="row2">
            <div className="fld"><label>Telefone</label><input className="in" value={form.telefone ?? ""} onChange={(e) => set("telefone", e.target.value)} />
              {linkWhatsApp(form.telefone) && <a className="faint" style={{ fontSize: 11 }} href={linkWhatsApp(form.telefone)!} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>}</div>
            <div className="fld"><label>Email</label><input className="in" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} />
              {linkEmail(form.email) && <a className="faint" style={{ fontSize: 11 }} href={linkEmail(form.email)!}>Escrever email</a>}</div>
          </div>
          <div className="row2">
            <div className="fld"><label>Cargo</label><input className="in" value={form.cargo ?? ""} onChange={(e) => set("cargo", e.target.value)} /></div>
            <div className="fld"><label>Site</label><input className="in" value={form.web ?? ""} onChange={(e) => set("web", e.target.value)} />
              {linkSeguro(form.web) && <a className="faint" style={{ fontSize: 11 }} href={linkSeguro(form.web)!} target="_blank" rel="noopener noreferrer">Abrir site</a>}</div>
          </div>
          <h3 style={{ margin: "6px 0 0" }}>Datas</h3>
          <div className="row2">
            {([["primeiro_contacto", "Primeiro contacto"], ["contacto_1", "1.º contacto"], ["contacto_2", "2.º contacto"], ["contacto_email", "Contacto por email"], ["reuniao", "Reunião"], ["ultimo_contacto", "Último contacto"]] as const).map(([k, r]) => (
              <div className="fld" key={k}><label>{r}</label><input className="in" type="date" value={form[k] ?? ""} onChange={(e) => set(k, e.target.value)} /></div>))}
          </div>
          <div className="row2">
            <div className="fld"><label>Próximo contacto</label><input className="in" type="date" value={form.proximo_contacto ?? ""} onChange={(e) => set("proximo_contacto", e.target.value)} /></div>
            <div className="fld"><label>Próxima ação</label><input className="in" value={form.proximo_acao ?? ""} onChange={(e) => set("proximo_acao", e.target.value)} /></div>
          </div>
          <div className="row2">
            <div className="fld"><label>Origem</label><input className="in" placeholder="manual, sellbird, …" value={form.origem ?? ""} onChange={(e) => set("origem", e.target.value)} /></div>
            <div className="fld"><label>Motivo (se perdida)</label><input className="in" value={form.motivo ?? ""} onChange={(e) => set("motivo", e.target.value)} /></div>
          </div>
          <div className="fld"><label>Notas</label><textarea className="in" value={form.notas ?? ""} onChange={(e) => set("notas", e.target.value)} /></div>
          {form.id && (
            <>
              <h3 style={{ margin: "6px 0 0" }}>Emails de prospeção<span className="tot">{doLead.length}</span></h3>
              <div className="lista">
                {doLead.map((e) => (
                  <div className="li" key={e.id} style={{ cursor: "pointer" }} onClick={() => { setForm(null); setAba("emails"); setFormEmail(e); }}>
                    <span className="nm">{e.assunto || e.empresa}</span><span className="faint" style={{ fontSize: 11 }}>{dataPt(e.enviado)}</span>
                    <span className={"pill" + (e.estado === "Respondeu" ? " lime" : "")}>{e.estado ?? "—"}</span>
                  </div>))}
                {doLead.length === 0 && <div className="faint" style={{ fontSize: 12 }}>Sem emails ligados.</div>}
              </div>
              <button className="btn sm" type="button" style={{ alignSelf: "flex-start" }}
                onClick={() => { const l = form; setForm(null); setAba("emails"); setFormEmail({ empresa: l.nome, lead_id: l.id, email: l.email, enviado: hoje() }); }}>+ Email para esta lead</button>
            </>
          )}
        </>)}
      </Gaveta>

      <Gaveta aberta={formEmail !== null} titulo={formEmail?.id ? "Email de prospeção" : "Novo email de prospeção"} onFechar={() => setFormEmail(null)}
        rodape={formEmail && <>{formEmail.id && <button className="btn dgr" type="button" onClick={apagarEmail}>Apagar</button>}<span style={{ flex: 1 }} />
          <button className="btn" type="button" onClick={() => setFormEmail(null)}>Cancelar</button>
          <button className="btn pri" type="button" disabled={aGuardar} onClick={guardarEmail}>{aGuardar ? "A guardar…" : "Guardar"}</button></>}>
        {formEmail && (<>
          <div className="fld"><label>Empresa</label><input className="in" autoFocus value={formEmail.empresa ?? ""} onChange={(e) => setE("empresa", e.target.value)} /></div>
          <div className="row2">
            <div className="fld"><label>Tipo</label><SelectOpcoes lista="email_tipo" valor={formEmail.tipo ?? ""} onChange={(v) => setE("tipo", v)} /></div>
            <div className="fld"><label>Estado</label><SelectOpcoes lista="email_estado" valor={formEmail.estado ?? ""} onChange={(v) => setE("estado", v)} /></div>
          </div>
          <div className="row2">
            <div className="fld"><label>Email</label><input className="in" value={formEmail.email ?? ""} onChange={(e) => setE("email", e.target.value)} /></div>
            <div className="fld"><label>Lead</label>
              <select className="in" value={formEmail.lead_id ?? ""} onChange={(e) => setE("lead_id", e.target.value || null)}>
                <option value="">—</option>{(leads ?? []).map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
              </select></div>
          </div>
          <div className="row2">
            <div className="fld"><label>Enviado em</label><input className="in" type="date" value={formEmail.enviado ?? ""} onChange={(e) => setE("enviado", e.target.value)} /></div>
            <div className="fld"><label>Hora</label><input className="in" value={formEmail.hora ?? ""} onChange={(e) => setE("hora", e.target.value)} placeholder="hh:mm" /></div>
          </div>
          <div className="fld"><label>Assunto</label><input className="in" value={formEmail.assunto ?? ""} onChange={(e) => setE("assunto", e.target.value)} /></div>
          <div className="row2">
            <div className="fld"><label>Modelo</label><input className="in" value={formEmail.modelo ?? ""} onChange={(e) => setE("modelo", e.target.value)} /></div>
            <div className="fld"><label>Respondeu</label><input className="in" value={formEmail.respondeu ?? ""} onChange={(e) => setE("respondeu", e.target.value)} /></div>
          </div>
          <div className="fld"><label>Link da conversa</label><input className="in" value={formEmail.thread_url ?? ""} onChange={(e) => setE("thread_url", e.target.value)} />
            {linkSeguro(formEmail.thread_url) && <a className="faint" style={{ fontSize: 11 }} href={linkSeguro(formEmail.thread_url)!} target="_blank" rel="noopener noreferrer">Abrir conversa</a>}</div>
          <div className="fld"><label>Notas</label><textarea className="in" value={formEmail.notas ?? ""} onChange={(e) => setE("notas", e.target.value)} /></div>
        </>)}
      </Gaveta>
    </div>
  );
}
