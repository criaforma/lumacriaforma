import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, MessageCircle, Play, RefreshCw, Square } from "lucide-react";
import { Botao, BotaoIcone, Campo } from "@/components/subido";
import { estadoDemoWhatsApp, salvarCelularDemo, ativarDemoWhatsApp, encerrarDemoWhatsApp, mensagensDemoWhatsApp } from "./whatsapp.functions";
import s from "./TelaDemonstracoes.module.css";

const statusMensagem: Record<string, string> = {
  pendente: "Preparando resposta", respondida: "Respondida", ignorada: "Ignorada", na_fila: "Aguardando envio", enviando: "Enviando",
  enviada: "Aceita pelo WhatsApp", entregue: "Entregue", lida: "Lida", falhou: "Falhou", cancelada: "Cancelada",
};
const erros: Record<string, string> = {
  geracao_incerta: "A resposta foi interrompida e não será repetida automaticamente.",
  envio_incerto: "O envio não foi confirmado. Não haverá reenvio automático.",
  demo_cerebro_indisponivel: "Confira o Cérebro da Luma na Configuração.",
  demo_conexao_indisponivel: "O WhatsApp não está disponível.",
  demo_sessao_encerrada: "A demonstração foi encerrada antes do envio.",
  demo_resposta_vazia: "O Cérebro não retornou uma resposta.",
  falha_no_gateway: "O WhatsApp recusou o envio.", falha_no_gateway_envio: "O WhatsApp recusou o envio.",
};

export function WhatsAppDemo({ empresaId, nome }: { empresaId: string | null; nome: string | null }) {
  const consultar = useServerFn(estadoDemoWhatsApp);
  const salvar = useServerFn(salvarCelularDemo);
  const ativar = useServerFn(ativarDemoWhatsApp);
  const encerrar = useServerFn(encerrarDemoWhatsApp);
  const historico = useServerFn(mensagensDemoWhatsApp);
  const estado = useQuery({ queryKey: ["demonstracao", "whatsapp"], queryFn: () => consultar(), refetchInterval: 5_000 });
  const sessao = estado.data?.ativa;
  const sessaoHistorico = sessao ?? estado.data?.ultima;
  const mensagens = useQuery({ queryKey: ["demonstracao", "whatsapp", sessaoHistorico?.id],
    queryFn: () => sessaoHistorico ? historico({ data: { sessaoId: sessaoHistorico.id } }) : Promise.resolve([]), enabled: !!sessaoHistorico,
    refetchInterval: sessao ? 3_000 : false });
  const [telefone, setTelefone] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState(false);
  const [erro, setErro] = useState("");
  const [troca, setTroca] = useState<{ sessaoId: string; empresaId: string; nome: string } | null>(null);
  const pronta = !ocupada && !!empresaId && !!estado.data?.telefone && !!estado.data?.conexao && telefone === null && !estado.isError;
  const confirmandoTroca = troca !== null && troca.sessaoId === sessao?.id && troca.empresaId === empresaId;

  async function executar(acao: () => Promise<unknown>) {
    if (ocupada) return;
    setOcupada(true); setErro("");
    try { await acao(); await estado.refetch(); setTroca(null); }
    catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível concluir a operação."); }
    finally { setOcupada(false); }
  }

  return <section className={s['whatsapp']} aria-label="Demonstração no WhatsApp">
    <header className={s['cabecalho']}><div><h2><MessageCircle size={20} /> WhatsApp</h2><p>Cérebro da Luma</p></div>
      <BotaoIcone variante="discreto" tamanho="compacto" alinharDica="fim" rotulo="Atualizar WhatsApp da demonstração" icone={<RefreshCw size={16} />} onClick={() => { void estado.refetch(); if (sessaoHistorico) void mensagens.refetch(); }} />
    </header>
    {(erro || estado.isError || mensagens.isError) && <p role="alert" className={s['aviso']}>{erro || "Não foi possível atualizar a demonstração do WhatsApp."}</p>}
    <form className={s['celular']} onSubmit={e => { e.preventDefault(); void executar(async () => { await salvar({ data: { telefone: telefone ?? estado.data?.telefone ?? "" } }); setTelefone(null); }); }}>
      <Campo id="celular-demo-whatsapp" rotulo="Celular autorizado" type="tel" placeholder="DDD e número" value={telefone ?? estado.data?.telefone ?? ""} disabled={!!sessao || ocupada} onChange={e => setTelefone(e.target.value)} />
      <Botao type="submit" variante="contorno" icone={<Check size={16} />} disabled={!!sessao || ocupada || estado.isPending}>Confirmar celular</Botao>
    </form>
    {estado.data?.telefone && <p className={s['confirmacao']}>Celular confirmado: +{estado.data.telefone}</p>}
    {telefone !== null && <p className={s['confirmacao']}>Confirme o celular antes de ativar.</p>}
    <div className={s['whatsappEstado']}>
      <p><strong>{sessao ? `Ativa: ${sessao.empresa_nome}` : estado.isPending ? "Consultando demonstração…" : estado.isError ? "Estado da demonstração indisponível" : "Nenhuma demonstração ativa"}</strong></p>
      {sessao && <p>+{sessao.telefone} · {sessao.modo === "simular" ? "Simular atendimento" : "Explicar solução"}</p>}
      {!estado.data?.conexao && estado.isSuccess && <p role="status">Nenhum WhatsApp conectado.</p>}
      {estado.data?.conexao && <p>WhatsApp · {estado.data.conexao.gateway} · {estado.data.conexao.status === "conectada" ? "Conectado" : "Confira a conexão"}</p>}
      <div className={s['acoes']}>
        <Botao icone={<Play size={16} />} disabled={!pronta || sessao?.empresa_id === empresaId}
          onClick={() => { if (sessao && empresaId && nome) setTroca({ sessaoId: sessao.id, empresaId, nome }); else if (empresaId) void executar(() => ativar({ data: { empresaId } })); }}>
          {sessao && sessao.empresa_id !== empresaId ? "Trocar empresa ativa" : nome ? `Ativar ${nome}` : "Selecione uma empresa para ativar"}
        </Botao>
        {sessao && <Botao variante="contorno" icone={<Square size={16} />} disabled={ocupada} onClick={() => void executar(() => encerrar())}>Encerrar demonstração</Botao>}
      </div>
      {confirmandoTroca && troca && <div role="alert" className={s['troca']}><p>Encerrar {sessao?.empresa_nome} e ativar {troca.nome}?</p>
        <div className={s['acoes']}><Botao disabled={!pronta} onClick={() => void executar(() => ativar({ data: { empresaId: troca.empresaId } }))}>Confirmar troca</Botao><Botao variante="discreto" onClick={() => setTroca(null)}>Cancelar</Botao></div></div>}
    </div>
    {sessaoHistorico && <div className={s['mensagens']} aria-label="Histórico do WhatsApp" aria-live="polite">
      {!sessao && <p className={s['confirmacao']}>Última demonstração · {sessaoHistorico.empresa_nome}</p>}
      {!mensagens.data?.length && <p className={s['confirmacao']}>{mensagens.isPending ? "Carregando mensagens…" : sessao ? "Aguardando mensagem do celular autorizado." : "Nenhuma mensagem nesta demonstração."}</p>}
      {mensagens.data?.map(m => <div key={m.id} className={s['turno']}><div className={m.direcao === "entrada" ? s['pergunta'] : s['resposta']}>
        <small>{m.direcao === "entrada" ? "Você" : "Luma"} · {new Date(m.criado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</small>
        <p>{m.texto || "Mensagem sem texto"}</p><small>{statusMensagem[m.status] ?? "Aguardando"}</small>
        {m.status === "falhou" && <p role="status" className={s['aviso']}>{erros[m.erro ?? ""] ?? "Não foi possível concluir. A mensagem não será repetida automaticamente."}</p>}
      </div></div>)}
    </div>}
  </section>;
}