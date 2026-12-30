import {
  carregarClientes,
  comFaturamentoCerveja,
  dataISO,
  NOME_DIA,
  proximaAcao,
  skusQueFechamPortfolio,
} from "@/lib/score5";
import { faltaFaturar, lerFiltrosRoteiro, ofertasDoPdv, pdvsDoRoteiro } from "../roteiro";

// CSV do Roteiro do GV: os mesmos PDVs e a mesma ordem do PDF, com os mesmos filtros
// (regiao, operacao, gv, setor, cidade, visita, todos, fecha100, ordem).

const COLUNAS = [
  "#",
  "Operação",
  "GV",
  "Setor",
  "Cód PDV",
  "Nome PDV",
  "Base",
  "Cidade",
  "Dia de visita",
  "Meta faturamento",
  "Cerveja 03.02.37",
  "Real fScore",
  "Falta faturar",
  "Atingimento %",
  "Task FAT validada",
  "Cestas pendentes",
  "Cestas (real/meta)",
  "SKUs a ofertar",
  "Sem estoque",
  "1 SKU fecha 100%",
  "Próxima ação",
];

function celula(v: string | number) {
  const s = String(v ?? "");
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Número no formato do Excel em português: 1234,56 (sem separador de milhar)
const valor = (n: number | null | undefined) =>
  n == null ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const agora = new Date();
  const filtros = lerFiltrosRoteiro((k) => params.get(k)?.trim() ?? "", agora);

  const clientes = (await carregarClientes()).map(comFaturamentoCerveja);
  const pdvs = pdvsDoRoteiro(clientes, filtros);

  const corpo = pdvs.map((c, i) => {
    const fat = c.faturamento;
    const { ofertas, semEstoque } = ofertasDoPdv(c);
    const cestas = c.cestas.filter((x) => x.status !== "SEM_META");
    const fecham = skusQueFechamPortfolio(c);
    return [
      i + 1,
      c.operacao,
      c.gv === "-1" ? "Sem GV" : c.gv,
      c.rn === "-1" ? "Sem setor" : c.rn,
      c.pdv,
      c.nomeFantasia,
      c.base,
      c.cidade ?? "",
      c.visita.replace(/\/$/, ""),
      valor(fat.meta),
      valor(fat.cerveja0237),
      valor(fat.realizadoRelatorio ?? fat.realizado),
      fat.meta === null ? "" : valor(faltaFaturar(c)),
      fat.atingimento == null ? "" : String(fat.atingimento).replace(".", ","),
      fat.taskFatOk ? "Sim" : "Não",
      c.cestasPendentes,
      cestas
        .map((x) => `${x.nome} ${x.realizado}/${x.meta}${x.status === "CONCLUIDA" ? " ok" : ` falta ${x.faltam}`}`)
        .join(" | "),
      ofertas.map((o) => `${o.versao ? "+1 versão de " : ""}${o.nome}${o.codigo ? ` (cód. ${o.codigo})` : ""}`).join(" | "),
      semEstoque.join(" | "),
      fecham.map((p) => p.nome).join(" ou "),
      proximaAcao(c).texto,
    ]
      .map(celula)
      .join(";");
  });

  const csv = "\uFEFF" + [COLUNAS.join(";"), ...corpo].join("\r\n") + "\r\n";
  const nome = [
    "Roteiro",
    filtros.operacao ? filtros.operacao.replace(/^Pau Brasil /, "") : filtros.regiao || null,
    filtros.gv ? `GV${filtros.gv}` : null,
    filtros.setor ? `Setor${filtros.setor}` : null,
    filtros.cidade || null,
    filtros.visita === "TODOS" ? "TodosOsDias" : (NOME_DIA[filtros.visita] ?? filtros.visita),
    filtros.fecha100 ? "1SKU100" : null,
    filtros.menorGapFat ? "MenorGap" : null,
    dataISO(agora),
  ]
    .filter(Boolean)
    .join("_")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.\-]+/g, "-");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
