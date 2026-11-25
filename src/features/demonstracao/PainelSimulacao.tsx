import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { MessageSquare, Plus, Send, Trash2 } from "lucide-react";
import { AreaTexto, Botao } from "@/components/subido";
import { MarcaCriaForma } from "@/components/cria-forma/MarcaCriaForma";
import { apagarSimulacao, enviarSimulacao, historicoSimulacao, iniciarSimulacao, sessoesSimulacao } from "./simulacao.functions";
import type { ModoDemo } from "./tipos";
import s from "./TelaDemonstracoes.module.css";

export function PainelSimulacao({ empresaId, nome }: { empresaId: string; nome: string }) {
  const listar = useServerFn(sessoesSimulacao);
  const iniciar = useServerFn(iniciarSimulacao);
  const historico = useServerFn(historicoSimulacao);
  const enviar = useServerFn(enviarSimulacao);
  const apagar = useServerFn(apagarSimulacao);
  const [sessao, setSessao] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoDemo>("simular");
  const [pergunta, setPergunta] = useState("");
  const [ocupada, setOcupada] = useState(false);
  const [erro, setErro] = useState("");
  const [confirma, setConfirma] = useState(false);
  const trava = useRef(false);
  const fim = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const sessoes = useQuery({ queryKey: ["demo-tela", empresaId], queryFn: () => listar({ data: { empresaId } }) });
  const mensagens = useInfiniteQuery({
    queryKey: ["demo-tela-turnos", sessao], enabled: !!sessao,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => sessao ? historico({ data: { sessaoId: sessao, ...(pageParam ? { antes: pageParam } : {}) } }) : Promise.resolve([]),
    getNextPageParam: p => p.length === 50 ? p[0]?.criada_em : undefined,
    refetchInterval: q => q.state.data?.pages.some(p => p.some(t => t.status === "processando")) ? 4000 : false,
  });
  const turnos = mensagens.data?.pages.slice().reverse().flat() ?? [];
  const pendente = turnos.some(t => t.status === "processando");
  const historicoIndisponivel = mensagens.isPending || mensagens.isError;
  const ultimoId = turnos.at(-1)?.id;
  useEffect(() => { fim.current?.scrollIntoView({ block: "nearest" }); }, [ultimoId, ocupada]);
  async function anteriores() {
    const el = lista.current;
    const altura = el?.scrollHeight ?? 0;
    const topo = el?.scrollTop ?? 0;
    await mensagens.fetchNextPage();
    requestAnimationFrame(() => { if (el) el.scrollTop = topo + el.scrollHeight - altura; });
  }
  const nomeSessao = sessoes.data?.find(s => s.id === sessao)?.empresa_nome ?? nome;
  async function nova() {
    if (trava.current) return;
    trava.current = true; setOcupada(true); setErro("");
    try { const r = await iniciar({ data: { empresaId } }); await sessoes.refetch(); setSessao(r.id); setPergunta(""); setConfirma(false); }
    catch { setErro("Não foi possível iniciar a conversa. Tente novamente."); }
    finally { trava.current = false; setOcupada(false); }
  }
  async function perguntar() {
    if (!sessao || trava.current || pendente || historicoIndisponivel || !pergunta.trim()) return;
    trava.current = true; setOcupada(true); setErro("");
    const texto = pergunta.trim();
    try {
      const r = await enviar({ data: { sessaoId: sessao, turnoId: crypto.randomUUID(), modo, pergunta: texto } });
      if (r.ok) setPergunta(""); else setErro(r.erro);
    } catch { setErro("Não foi possível confirmar a resposta. Consulte o histórico antes de reenviar a pergunta."); }
    finally { await mensagens.refetch(); trava.current = false; setOcupada(false); }
  }
  async function excluir() {
    if (!sessao || trava.current) return;
    trava.current = true; setOcupada(true); setErro("");
    try { await apagar({ data: { sessaoId: sessao } }); setSessao(null); setConfirma(false); await sessoes.refetch(); }
    catch { setErro("Não foi possível excluir a conversa."); }
    finally { trava.current = false; setOcupada(false); }
  }
  return <section className={s['painel']} aria-label="Atendimento simulado">
    <header className={s['painelTopo']}><MarcaCriaForma /><div><h3>Luma</h3><small>{nomeSessao} · Simulação</small></div></header>
    <div className={s['barraHistorico']}>
      <label>Conversas salvas<select aria-label="Conversas salvas" value={sessao ?? ""} disabled={ocupada} onChange={e => { setSessao(e.target.value || null); setPergunta(""); setConfirma(false); setErro(""); }}><option value="">Selecione uma conversa</option>{sessoes.data?.map((s,i) => <option key={s.id} value={s.id}>{new Date(s.criada_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {sessoes.data.length - i}</option>)}</select></label>
      <Botao tamanho="compacto" variante="contorno" icone={<Plus size={16} />} disabled={ocupada} onClick={() => void nova()}>Nova conversa</Botao>
      {sessao && <Botao variante="discreto" tamanho="compacto" aria-label="Excluir conversa" title="Excluir conversa" disabled={ocupada} icone={<Trash2 size={16} />} onClick={() => setConfirma(true)}>Excluir</Botao>}
    </div>
    {confirma && <div className={s['barraHistorico']} role="alert"><p>Excluir esta conversa e suas mensagens?</p><Botao variante="perigo" carregando={ocupada} onClick={() => void excluir()}>Confirmar exclusão</Botao><Botao variante="discreto" disabled={ocupada} onClick={() => setConfirma(false)}>Cancelar</Botao></div>}
    <div className={s['modos']} role="group" aria-label="Papel da Luma"><Botao tamanho="compacto" variante={modo === "simular" ? "suave" : "discreto"} aria-pressed={modo === "simular"} disabled={ocupada} onClick={() => setModo("simular")}>Simular atendimento</Botao><Botao tamanho="compacto" variante={modo === "explicar" ? "suave" : "discreto"} aria-pressed={modo === "explicar"} disabled={ocupada} onClick={() => setModo("explicar")}>Explicar solução</Botao></div>
    {(erro || sessoes.isError || mensagens.isError) && <p role="alert" className={s['erroPainel']}>{erro || "Não foi possível carregar o histórico."}<Botao variante="discreto" tamanho="compacto" onClick={() => { void sessoes.refetch(); void mensagens.refetch(); }}>Atualizar histórico</Botao></p>}
    <div ref={lista} className={s['mensagens']} role="log" aria-label="Mensagens da simulação" aria-live="polite">
      {mensagens.hasNextPage && <Botao variante="discreto" tamanho="compacto" carregando={mensagens.isFetchingNextPage} onClick={() => void anteriores()}>Mensagens anteriores</Botao>}
      {!turnos.length && <div className={s['espera']}><MessageSquare size={28} /><p>{sessao ? "Nenhuma mensagem nesta conversa." : "Nenhuma conversa selecionada."}</p></div>}
      {turnos.map(t => <div key={t.id} className={s['turno']}><div className={s['pergunta']}><small>Você · {t.modo === "simular" ? "Cliente" : "Apresentação"}</small><p>{t.pergunta}</p></div><div className={s['resposta']}><small>Luma</small><p>{t.resposta || t.erro || "Resposta em processamento…"}</p></div></div>)}
      {ocupada && <p role="status">Luma está respondendo…</p>}<div ref={fim} />
    </div>
    <form className={s['entrada']} onSubmit={e => { e.preventDefault(); void perguntar(); }}><AreaTexto id="demo-pergunta" rotulo={modo === "simular" ? "Pergunta de atendimento" : "Pergunta sobre a solução"} linhas={2} maxCaracteres={4000} value={pergunta} onChange={e => setPergunta(e.target.value)} disabled={!sessao || ocupada || pendente || historicoIndisponivel} placeholder="Sua pergunta…" /><Botao type="submit" carregando={ocupada} disabled={!sessao || pendente || historicoIndisponivel || !pergunta.trim()} icone={<Send size={16} />}>Enviar pergunta</Botao></form>
  </section>;
}