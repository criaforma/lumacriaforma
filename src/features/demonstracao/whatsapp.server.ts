// Canal isolado: as RPCs preservam a decisão de encaminhamento e reservam antes da IA/envio.
import { generateText, type ModelMessage } from "ai";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { adaptadorDe } from "@/features/mensageria/gateways";
import { carregarConexao, conexaoAtiva } from "@/features/mensageria/nucleo/conexoes.server";
import { ErroGateway, type ConexaoServidor, type Evento, type Identificador } from "@/features/mensageria/nucleo/tipos";
import { cabeEnvio, TETO_ENVIO_TEXTO_MS } from "@/features/mensageria/nucleo/prazo";
import { lerChaveUtilizavel } from "@/features/mensageria/ia/chaves.server";
import { criarModelo, opcoesDoProvedor } from "@/features/mensageria/ia/modelo.server";
import { montarInstrucoesDemonstracao } from "./instrucoes";
import { comandoDeModo, respostaDoComando, telefoneDosIds, TEXTO_SO_POR_ESCRITO } from "./regras";
import type { ContextoDemo } from "./tipos";

const idsSchema = z.array(z.object({ tipo: z.enum(["telefone", "bsuid", "lid", "zernio_conversa"]), valor: z.string() }));
const trabalhoSchema = z.object({
  sessao: z.string().uuid(), empresa: z.string(), contexto: z.record(z.string()),
  modo: z.enum(["simular", "explicar"]), conexao: z.string().uuid(), destino: idsSchema,
  mensagens: z.array(z.object({ id: z.string().uuid(), direcao: z.enum(["entrada", "saida"]), tipo: z.string(), texto: z.string().nullable(), status: z.string() })),
});
const envioSchema = z.object({ id: z.string().uuid(), texto: z.string(), conexao: z.string().uuid(), destino: idsSchema, telefone: z.string(), tentativas: z.number() });

/** Só é chamado depois da assinatura e da gravação no inbox existente. */
export async function encaminharEventoDemo(ev: Evento, c: ConexaoServidor, ids: Identificador[] = []): Promise<boolean> {
  if (ev.tipo === "entrada") {
    const { data, error } = await supabaseAdmin.rpc("demo_registrar_entrada", {
      p_conexao: c.id, p_telefone: telefoneDosIds(ids) ?? "", p_ids: ids as unknown as Json, p_msg: ev.msg as unknown as Json,
    });
    if (error || !["fora", "registrada", "duplicada"].includes(String(data))) throw new Error("demo_entrada_falhou");
    return data !== "fora";
  }
  if (ev.tipo === "saida_celular") {
    const { data, error } = await supabaseAdmin.rpc("demo_registrar_saida", {
      p_conexao: c.id, p_telefone: telefoneDosIds(ids) ?? "", p_ids: ids as unknown as Json, p_msg: ev.msg as unknown as Json,
    });
    if (error || typeof data !== "boolean") throw new Error("demo_eco_falhou");
    return data;
  }
  if (ev.tipo === "status") {
    const { data, error } = await supabaseAdmin.rpc("demo_atualizar_status", {
      p_conexao: c.id, p_id: ev.id, p_status: ev.status, p_momento: ev.momento,
    });
    if (error) throw new Error("demo_status_falhou");
    return data > 0;
  }
  return false;
}

// Releitura paginada dos callbacks desde a reserva: inclui os que esgotaram retries antes
// de o identificador do envio ser salvo. Não marca outros eventos como processados.
async function reconciliarEnvio(c: ConexaoServidor, ids: string[], desde: string, fimEm: number) {
  const a = adaptadorDe(c.gateway);
  if (!a) throw new Error("demo_conexao_indisponivel");
  let ultimo = 0;
  for (;;) {
    if (fimEm - Date.now() < 2_000) throw new Error("demo_reconciliacao_pendente");
    const { data, error } = await supabaseAdmin.from("eventos_webhook").select("id,payload")
      .eq("conexao_id", c.id).gte("recebido_em", desde).gt("id", ultimo).order("id").limit(100);
    if (error) throw new Error("demo_reconciliacao_falhou");
    for (const e of data) {
      for (const ev of a.traduzir(e.payload, c)) {
        if (ev.tipo === "status" && ids.includes(ev.id)) await encaminharEventoDemo(ev, c);
        if (ev.tipo === "saida_celular" && (ids.includes(ev.msg.id_externo) || (ev.msg.id_gateway && ids.includes(ev.msg.id_gateway)))) {
          await encaminharEventoDemo(ev, c, ev.ids);
        }
      }
      ultimo = e.id;
    }
    if (data.length < 100) return;
  }
}

export async function demoTemPendencia(): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("demo_tem_pendencia");
  if (error) throw new Error("demo_pendencias_falhou");
  if (data) return true;
  const recuperacao = await supabaseAdmin.from("demo_mensagens").select("id").eq("erro", "reconciliacao_pendente").limit(1);
  if (recuperacao.error) throw new Error("demo_pendencias_falhou");
  if (recuperacao.data.length) return true;
  // As reservas interrompidas precisam de outra passada para virar falha visível.
  const r = await supabaseAdmin.from("demo_mensagens").select("id").eq("status", "enviando").limit(1);
  if (r.error) throw new Error("demo_pendencias_falhou");
  return r.data.length > 0;
}

async function recuperarStatus(fimEm: number) {
  if (fimEm - Date.now() < 5_000) return;
  const r = await supabaseAdmin.from("demo_mensagens").select("id,conexao_id,id_externo,id_gateway,criado_em")
    .eq("erro", "reconciliacao_pendente").order("pego_em", { ascending: true, nullsFirst: true }).limit(1);
  if (r.error) throw new Error("demo_recuperar_status_falhou");
  const m = r.data[0];
  if (!m) return;
  // Rotação persistida antes do trabalho: uma linha bloqueada não prende as demais.
  const rotacao = await supabaseAdmin.from("demo_mensagens").update({ pego_em: new Date().toISOString() }).eq("id", m.id).select("id");
  if (rotacao.error || !rotacao.data.length) throw new Error("demo_recuperar_status_falhou");
  const c = await carregarConexao(m.conexao_id);
  if (!c) return;
  await reconciliarEnvio(c, [m.id_externo ?? "", m.id_gateway ?? ""].filter(Boolean), new Date(Date.parse(m.criado_em) - 5_000).toISOString(), fimEm);
  const salvo = await supabaseAdmin.from("demo_mensagens").update({ erro: null }).eq("id", m.id).eq("erro", "reconciliacao_pendente").select("id");
  if (salvo.error) throw new Error("demo_recuperar_status_falhou");
}

async function gerar(fimEm: number): Promise<number> {
  if (fimEm - Date.now() < 20_000) return 0;
  const { data, error } = await supabaseAdmin.rpc("demo_pegar_trabalho");
  if (error) throw new Error("demo_reserva_falhou");
  if (!data) return 0;
  const t = trabalhoSchema.parse(data);
  const entradas = t.mensagens.filter(m => m.direcao === "entrada" && m.status === "pendente");
  if (!entradas.length) throw new Error("demo_reserva_sem_entrada");
  const ids = entradas.map(m => m.id);
  try {
    const c = await carregarConexao(t.conexao);
    if (!c || (await conexaoAtiva())?.id !== c.id) throw new Error("demo_conexao_indisponivel");
    let modo = t.modo;
    for (const m of entradas) modo = comandoDeModo(m.texto) ?? modo;
    const ultima = entradas.at(-1);
    let texto: string;
    if (ultima && comandoDeModo(ultima.texto)) texto = respostaDoComando(modo, t.empresa);
    else if (entradas.every(m => m.tipo !== "texto" || !m.texto?.trim())) texto = TEXTO_SO_POR_ESCRITO;
    else {
      const chave = await lerChaveUtilizavel("resposta");
      if (!chave.ok) throw new Error("demo_cerebro_indisponivel");
      const messages: ModelMessage[] = t.mensagens.filter(m => m.texto?.trim()).map(m => ({
        role: m.direcao === "entrada" ? "user" : "assistant", content: m.texto ?? "",
      }));
      const r = await generateText({
        model: criarModelo(chave.chave), providerOptions: opcoesDoProvedor(chave.chave.provedor),
        system: montarInstrucoesDemonstracao({ empresa: t.empresa, contexto: t.contexto as ContextoDemo, modo }),
        messages, maxRetries: 0, abortSignal: AbortSignal.timeout(Math.max(1, fimEm - Date.now() - 4_000)),
      });
      texto = r.text.trim();
      if (!texto) throw new Error("demo_resposta_vazia");
    }
    const r = await supabaseAdmin.rpc("demo_concluir_resposta", {
      p_sessao: t.sessao, p_entradas: ids, p_modo: modo, p_respostas: texto.split(/\n\s*\n/).filter(Boolean).slice(0, 3).map(v => v.slice(0, 4000)),
    });
    if (r.error) throw new Error("demo_gravar_resposta_falhou");
    // Zero é permitido somente quando o admin encerrou/trocou a sessão durante a IA.
    if (r.data === 0) {
      const s = await supabaseAdmin.from("demo_sessoes").select("ativa").eq("id", t.sessao).maybeSingle();
      if (s.error || s.data?.ativa) throw new Error("demo_gravar_resposta_falhou");
    }
    return 1;
  } catch (e) {
    const codigo = e instanceof Error && ["demo_cerebro_indisponivel", "demo_conexao_indisponivel", "demo_resposta_vazia"].includes(e.message) ? e.message : "geracao_incerta";
    const r = await supabaseAdmin.rpc("demo_falhar_resposta", { p_sessao: t.sessao, p_entradas: ids, p_erro: codigo, p_definitivo: true });
    if (r.error) throw new Error("demo_gravar_falha_falhou");
    return 1;
  }
}

async function enviar(fimEm: number): Promise<number> {
  if (!cabeEnvio(TETO_ENVIO_TEXTO_MS + 1_500, fimEm)) return 0;
  const desde = new Date(Date.now() - 5_000).toISOString();
  const r = await supabaseAdmin.rpc("demo_pegar_envio");
  if (r.error) throw new Error("demo_reserva_envio_falhou");
  if (!r.data) return 0;
  const m = envioSchema.parse(r.data);
  let c: ConexaoServidor | null = null;
  try {
    c = await carregarConexao(m.conexao);
    const a = c ? adaptadorDe(c.gateway) : null;
    if (!c || !a || (await conexaoAtiva())?.id !== c.id) throw new Error("demo_conexao_indisponivel");
    const ativa = await supabaseAdmin.from("demo_sessoes").select("id").eq("ativa", true).eq("conexao_id", c.id).eq("telefone", m.telefone).maybeSingle();
    if (ativa.error) throw new Error("demo_consultar_sessao_falhou");
    const origem = await supabaseAdmin.from("demo_mensagens").select("sessao_id").eq("id", m.id).maybeSingle();
    if (origem.error) throw new Error("demo_consultar_sessao_falhou");
    if (!ativa.data || origem.data?.sessao_id !== ativa.data.id) throw new Error("demo_sessao_encerrada");
    const resultado = await a.enviar({ destino: m.destino, tipo: "texto", texto: m.texto, chave: m.id, tentativa: m.tentativas }, c, { fimEm });
    if (!resultado.id_externo && !resultado.id_gateway) throw new Error("envio_incerto");
    // Retenta apenas a gravação, jamais o envio ao provedor.
    let salvo = false;
    for (let n = 0; n < 3 && !salvo; n++) {
      const s = await supabaseAdmin.rpc("demo_concluir_envio", { p_msg: m.id, p_id_externo: resultado.id_externo ?? "", p_id_gateway: resultado.id_gateway ?? "" });
      salvo = !s.error;
    }
    if (!salvo) throw new Error("envio_incerto");
    const agenda = await supabaseAdmin.from("demo_mensagens").update({ erro: "reconciliacao_pendente" }).eq("id", m.id).is("erro", null).select("id");
    if (agenda.error) throw new Error("demo_reconciliacao_falhou");
    await reconciliarEnvio(c, [resultado.id_externo ?? "", resultado.id_gateway ?? ""].filter(Boolean), desde, fimEm);
    const limpeza = await supabaseAdmin.from("demo_mensagens").update({ erro: null }).eq("id", m.id).eq("erro", "reconciliacao_pendente").select("id");
    if (limpeza.error) throw new Error("demo_reconciliacao_falhou");
    return 1;
  } catch (e) {
    // Falhas desconhecidas podem ter ocorrido depois da aceitação: nunca reenviar.
    const codigo = e instanceof ErroGateway && e.codigo !== "envio_incerto" && e.codigo !== "tempo_esgotado" ? "falha_no_gateway"
      : e instanceof Error && ["demo_conexao_indisponivel", "demo_sessao_encerrada"].includes(e.message) ? e.message : "envio_incerto";
    const s = await supabaseAdmin.rpc("demo_falhar_envio", { p_msg: m.id, p_erro: codigo, p_definitivo: true });
    if (s.error) throw new Error("demo_gravar_falha_envio_falhou");
    return 1;
  }
}

/** Uma passada limitada; o ciclo chama novamente e a rota renova enquanto houver reserva. */
export async function processarDemoWhatsApp(fimEm: number): Promise<number> {
  try { await recuperarStatus(fimEm); } catch { console.warn("demo_reconciliacao_pendente"); }
  const geradas = await gerar(fimEm);
  let enviadas = 0;
  while (enviadas < 3) {
    const n = await enviar(fimEm);
    if (!n) break;
    enviadas += n;
  }
  return geradas + enviadas;
}