// Regras do Roteiro do GV, usadas pela página (PDF) e pelo CSV — os dois mostram os mesmos PDVs.

import {
  acoesPorCesta,
  type Cliente,
  comparaPrioridade,
  diaDeHoje,
  diasVisita,
  opcoes,
  regiaoDaOperacao,
  skusQueFechamPortfolio,
} from "@/lib/score5";

export type FiltrosRoteiro = {
  regiao: string;
  operacao: string;
  gv: string;
  setor: string;
  cidade: string;
  visita: string; // dia da semana ("SEG"…) ou "TODOS"
  todos: boolean; // inclui PDVs sem pendência
  fecha100: boolean; // só PDVs em que 1 SKU fecha 100% do portfólio
  menorGapFat: boolean; // dentro do setor, PDV mais perto da meta de faturamento primeiro
};

export function lerFiltrosRoteiro(ler: (nome: string) => string, agora: Date): FiltrosRoteiro {
  return {
    regiao: ler("regiao"),
    operacao: ler("operacao"),
    gv: ler("gv"),
    setor: ler("setor"),
    cidade: ler("cidade"),
    visita: ler("visita") || diaDeHoje(agora),
    todos: ler("todos") === "1",
    fecha100: ler("fecha100") === "1",
    menorGapFat: ler("ordem") === "menorGapFat",
  };
}

/** Parâmetros da URL que reproduzem os filtros (para o link do CSV). */
export function paramsRoteiro(f: FiltrosRoteiro) {
  const p = new URLSearchParams();
  for (const k of ["regiao", "operacao", "gv", "setor", "cidade", "visita"] as const) if (f[k]) p.set(k, f[k]);
  if (f.todos) p.set("todos", "1");
  if (f.fecha100) p.set("fecha100", "1");
  if (f.menorGapFat) p.set("ordem", "menorGapFat");
  return p;
}

/** PDV entra no roteiro quando há algo a fazer: cesta pendente ou faturamento abaixo da meta. */
export function temOportunidade(c: Cliente) {
  return c.cestasPendentes > 0 || c.faturamento.status === "PENDENTE";
}

export function rotuloGv(gv: string) {
  return gv === "-1" ? "Sem GV" : `GV ${gv}`;
}

export function rotuloSetor(rn: string) {
  return rn === "-1" ? "Sem setor" : `Setor ${rn}`;
}

export function faltaFaturar(c: Cliente) {
  return c.faturamento.status === "PENDENTE" ? c.faturamento.faltam ?? 0 : 0;
}

export type Oferta = { coluna: number; nome: string; codigo?: string; alavanca: number; versao: boolean };

/**
 * Lista única de SKUs a ofertar no PDV, somando todas as cestas pendentes.
 * O mesmo SKU que vale para duas cestas aparece uma vez só (marcado com ★).
 */
export function ofertasDoPdv(c: Cliente) {
  const mapa = new Map<number, Oferta>();
  const semEstoque = new Set<string>();

  for (const a of acoesPorCesta(c)) {
    if (a.cesta.status !== "PENDENTE") continue;
    // Só avisa quando a falta de estoque impede fechar a cesta (e ignora "OUTROS", que não é produto)
    if (a.semCobertura > 0) {
      a.bloqueados.filter((b) => !b.startsWith("OUTROS")).forEach((b) => semEstoque.add(b));
    }
    for (const s of a.sugeridos) {
      const atual = mapa.get(s.coluna);
      mapa.set(s.coluna, {
        coluna: s.coluna,
        nome: s.nome,
        codigo: a.comEstoque ? s.itens[0]?.codigo : undefined,
        alavanca: Math.max(atual?.alavanca ?? 0, s.alavanca),
        versao: s.tipo === "VERSAO",
      });
    }
  }

  const ofertas = [...mapa.values()].sort((x, y) => y.alavanca - x.alavanca);
  return { ofertas, semEstoque: [...semEstoque] };
}

/** Faturamento pendente pelo valor que falta; concluído ou sem meta vai para o fim. */
function pesoGapFat(c: Cliente) {
  return c.faturamento.status === "PENDENTE" ? (c.faturamento.faltam ?? 0) : Number.POSITIVE_INFINITY;
}

/**
 * PDVs do roteiro, na ordem do PDF: por setor e, dentro do setor, pela prioridade comercial
 * (ou pelo menor gap de faturamento, quando escolhido).
 */
export function pdvsDoRoteiro(clientes: Cliente[], f: FiltrosRoteiro) {
  const doDia = clientes.filter(
    (c) =>
      (!f.regiao || regiaoDaOperacao(c.operacao) === f.regiao) &&
      (!f.operacao || c.operacao === f.operacao) &&
      (!f.gv || c.gv === f.gv) &&
      (!f.setor || c.rn === f.setor) &&
      (!f.cidade || (c.cidade || "Sem cidade") === f.cidade) &&
      (f.visita === "TODOS" || diasVisita(c.visita).includes(f.visita))
  );
  const lista = f.fecha100
    ? doDia.filter((c) => skusQueFechamPortfolio(c).length > 0)
    : f.todos
      ? doDia
      : doDia.filter(temOportunidade);
  const compara = f.menorGapFat
    ? (a: Cliente, b: Cliente) => pesoGapFat(a) - pesoGapFat(b) || comparaPrioridade(a, b)
    : comparaPrioridade;
  return opcoes(lista.map((c) => c.rn)).flatMap((rn) => lista.filter((c) => c.rn === rn).sort(compara));
}
