import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { AreaTexto, Botao, Campo, Pagina } from "@/components/subido";
import { PainelSimulacao } from "./PainelSimulacao";
import { WhatsAppDemo } from "./WhatsAppDemo";
import { usePapel } from "@/features/plataforma/papel";
import { CAMPOS_EMPRESA_DEMO, MAX_CAMPO_EMPRESA, MAX_NOME_EMPRESA } from "./tipos";
import { empresaSchema, empresaVazia, type DadosEmpresa, type EmpresaDemo } from "./empresa";
import { listarEmpresasDemo, salvarEmpresaDemo, excluirEmpresaDemo } from "./empresas.functions";
import s from "./TelaDemonstracoes.module.css";

export function TelaDemonstracoes() {
  const { papel } = usePapel();
  if (papel !== "admin") return <Pagina className={s['pagina']}><h1>Demonstrações</h1><p>Acesso exclusivo de administradores.</p></Pagina>;
  return <Empresas />;
}

function Empresas() {
  const listar = useServerFn(listarEmpresasDemo);
  const salvar = useServerFn(salvarEmpresaDemo);
  const excluir = useServerFn(excluirEmpresaDemo);
  const consulta = useQuery({ queryKey: ["demonstracao", "empresas"], queryFn: () => listar() });
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<DadosEmpresa | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [ocupada, setOcupada] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const empresa = consulta.data?.find(e => e.id === selecionada) ?? null;
  const empresas = (consulta.data ?? []).filter(e => `${e.nome} ${e.nicho}`.toLocaleLowerCase("pt-BR").includes(busca.toLocaleLowerCase("pt-BR")));

  function editar(e?: EmpresaDemo) {
    setRascunho(e ? empresaSchema.parse(e) : empresaVazia());
    setEditandoId(e?.id ?? null); setConfirmar(false); setErro("");
  }
  async function gravar() {
    if (!rascunho || ocupada) return;
    const valida = empresaSchema.safeParse(rascunho);
    if (!valida.success) { setErro(valida.error.issues[0]?.message ?? "Confira os campos."); return; }
    setOcupada(true); setErro("");
    try {
      const resultado = await salvar({ data: { empresa: valida.data, ...(editandoId ? { id: editandoId } : {}) } });
      await consulta.refetch(); setSelecionada(resultado.id); setRascunho(null);
    } catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível salvar a empresa."); }
    finally { setOcupada(false); }
  }
  async function apagar() {
    if (!empresa || ocupada) return;
    setOcupada(true); setErro("");
    try { await excluir({ data: { id: empresa.id } }); await consulta.refetch(); setSelecionada(null); setConfirmar(false); }
    catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível excluir a empresa."); }
    finally { setOcupada(false); }
  }

  return <Pagina className={s['pagina']}>
    <header className={s['topo']}><div><h1 id="titulo-area-demonstracoes">Demonstrações</h1><p>Luma · Cria Forma</p></div><Botao icone={<Plus size={18} />} onClick={() => editar()} disabled={ocupada}>Nova empresa</Botao></header>
    {(erro || consulta.isError) && <p role="alert" className={s['aviso']}>{erro || "Não foi possível carregar as empresas."}{consulta.isError && <Botao variante="discreto" onClick={() => void consulta.refetch()}>Tentar novamente</Botao>}</p>}
    <div className={s['layout']}>
      <aside className={s['lista']} aria-label="Empresas da demonstração"><h2>Empresas <small>({consulta.data?.length ?? 0})</small></h2>
        <Campo id="buscar-empresa-demo" rotulo="Buscar empresa" placeholder="Nome ou nicho" value={busca} onChange={e => setBusca(e.target.value)} />
        <div className={s['itens']}>{consulta.isPending ? <p>Carregando empresas…</p> : empresas.map(e => <Botao key={e.id} variante="discreto" className={`${s['empresa']} ${selecionada === e.id ? s['ativa'] : ""}`} aria-pressed={selecionada === e.id} disabled={ocupada} icone={<Building2 size={18} />} onClick={() => { setSelecionada(e.id); setRascunho(null); setConfirmar(false); setErro(""); }}><span>{e.nome}<small>{e.nicho || "Sem nicho informado"}</small></span></Botao>)}
          {!consulta.isPending && !empresas.length && <p>{busca ? "Nenhuma empresa encontrada." : "Nenhuma empresa cadastrada."}</p>}
        </div>
      </aside>
      <section className={s['principal']}>
        <WhatsAppDemo empresaId={empresa?.id ?? null} nome={empresa?.nome ?? null} />
        {rascunho ? <form className={s['formulario']} onSubmit={e => { e.preventDefault(); void gravar(); }}>
          <h2>{editandoId ? "Editar empresa" : "Nova empresa"}</h2>
          <Campo id="demo-nome" rotulo="Nome da empresa" value={rascunho.nome} required maxLength={MAX_NOME_EMPRESA} onChange={e => setRascunho({ ...rascunho, nome: e.target.value })} />
          <div className={s['campos']}>{CAMPOS_EMPRESA_DEMO.map(([campo, rotulo]) => <AreaTexto key={campo} id={`demo-${campo}`} rotulo={rotulo} linhas={3} maxCaracteres={MAX_CAMPO_EMPRESA} value={rascunho[campo]} onChange={e => setRascunho({ ...rascunho, [campo]: e.target.value })} />)}</div>
          <footer><Botao variante="discreto" disabled={ocupada} onClick={() => { setRascunho(null); setErro(""); }}>Cancelar</Botao><Botao type="submit" icone={<Save size={18} />} carregando={ocupada}>Salvar empresa</Botao></footer>
        </form> : empresa ? <>
          <header className={s['cabecalho']}><div><h2>{empresa.nome}</h2><p>{empresa.nicho || "Nicho não informado"}</p></div><div className={s['acoes']}><Botao variante="contorno" tamanho="compacto" icone={<Pencil size={16} />} onClick={() => editar(empresa)}>Editar</Botao><Botao variante="discreto" tamanho="compacto" aria-label="Excluir empresa" title="Excluir empresa" icone={<Trash2 size={16} />} onClick={() => setConfirmar(true)}>Excluir</Botao></div></header>
          {confirmar && <div role="alert" className={s['acoes']}><p>Excluir {empresa.nome}?</p><Botao variante="perigo" carregando={ocupada} onClick={() => void apagar()}>Confirmar exclusão</Botao><Botao variante="discreto" disabled={ocupada} onClick={() => setConfirmar(false)}>Cancelar</Botao></div>}
          <dl className={s['detalhes']}>{CAMPOS_EMPRESA_DEMO.filter(([c]) => empresa[c]).map(([c,r]) => <div key={c}><dt>{r}</dt><dd>{empresa[c]}</dd></div>)}</dl>
          <PainelSimulacao key={empresa.id} empresaId={empresa.id} nome={empresa.nome} />
        </> : <div className={s['vazio']}><Building2 size={36} /><h2>{consulta.data?.length ? "Selecione uma empresa" : "Empresas da próxima reunião"}</h2><Botao variante="contorno" icone={<Plus size={18} />} onClick={() => editar()}>Cadastrar empresa</Botao></div>}
      </section>
    </div>
  </Pagina>;
}