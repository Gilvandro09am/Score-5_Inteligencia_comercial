import {
  carregarCompradores,
  conferirCadastro,
  MOTIVOS_DIVERGENCIA,
  regiaoDaOperacao,
  setorDaDivergencia,
} from "@/lib/score5";

// CSV da divergência Acomp (faturado 03.02.37) × BI Ambev (compradores.xlsx do Painel Digital):
// PDVs que compraram no mês e deveriam contar como compradores do setor, mas não estão contados no BI.
// Aceita os mesmos filtros da aba Compradores: regiao, operacao, gv, setor, cidade, motivo.

const COLUNAS = [
  "Operação",
  "GV",
  "Setor",
  "RN",
  "Cód PDV",
  "Nome PDV",
  "Cidade",
  "Motivo",
  "Detalhe",
  "Setor que faturou (acomp)",
  "Setor no BI",
  "Setor no cadastro (dClientes)",
  "GV no cadastro",
  "Status no cadastro",
  "Dia de visita",
  "Data de cadastro",
  "Cadastro confirma o setor?",
  "Conferência no cadastro",
  "Comprou com",
  "Notas no mês",
  "Última compra",
];

// Excel em português: ";" como separador e texto entre aspas quando precisa
function celula(v: string | number) {
  const s = String(v ?? "");
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const filtro = (k: string) => params.get(k)?.trim() ?? "";
  const base = await carregarCompradores();
  const bi = base.bi;
  if (!bi) {
    return new Response("O compradores.xlsx do BI ainda não foi processado.", { status: 404 });
  }

  const cliente = new Map(base.clientes.map((c) => [`${c.operacao}|${c.pdv}`, c]));
  const cobertas = new Set(bi.operacoes);

  const linhas = bi.divergencias
    // "BI sim · acomp não" é o caso contrário (BI conta e o faturado não tem nota)
    .filter((d) => d.motivo !== "biSim" && cobertas.has(d.operacao))
    .map((d) => {
      const setor = setorDaDivergencia(d);
      const rn = base.rns[`${d.operacao}|${setor}`];
      return {
        d,
        setor,
        gv: rn?.gv || d.cadastro?.gv || "",
        rn: setor === "0" ? "Balcão / sem RN" : (rn?.nome ?? ""),
      };
    })
    .filter(
      ({ d, setor, gv }) =>
        (!filtro("regiao") || regiaoDaOperacao(d.operacao) === filtro("regiao")) &&
        (!filtro("operacao") || d.operacao === filtro("operacao")) &&
        (!filtro("gv") || gv === filtro("gv")) &&
        (!filtro("setor") || setor === filtro("setor")) &&
        (!filtro("cidade") || d.cidade === filtro("cidade")) &&
        (!filtro("motivo") || d.motivo === filtro("motivo"))
    )
    .sort(
      (a, b) =>
        a.d.operacao.localeCompare(b.d.operacao, "pt-BR") ||
        a.setor.localeCompare(b.setor, "pt-BR", { numeric: true }) ||
        a.d.nome.localeCompare(b.d.nome, "pt-BR")
    );

  const corpo = linhas.map(({ d, setor, gv, rn }) => {
    const c = cliente.get(`${d.operacao}|${d.pdv}`);
    const motivo = MOTIVOS_DIVERGENCIA[d.motivo];
    const conf = conferirCadastro(d);
    const cad = d.cadastro;
    return [
      d.operacao,
      gv,
      setor === "0" ? "Balcão" : setor,
      rn,
      d.pdv,
      d.nome,
      d.cidade,
      motivo.texto,
      motivo.detalhe,
      d.setorAcomp === "0" ? "Balcão" : d.setorAcomp,
      d.setorBi || "Fora do BI",
      cad?.setor ?? "Não encontrado",
      cad?.gv ?? "",
      cad?.status ?? "",
      cad?.visita.replace(/\/$/, "") ?? "",
      cad?.dataCadastro ?? "",
      conf.ok ? "Sim" : "Não",
      conf.texto,
      c?.situacao === "bonificacao" ? "Só bonificação" : c?.situacao === "venda" ? "Venda" : "",
      c?.notas ?? "",
      c?.ultimaCompra ?? "",
    ]
      .map(celula)
      .join(";");
  });

  const csv = "﻿" + [COLUNAS.join(";"), ...corpo].join("\r\n") + "\r\n";
  const dia = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
  const escopo = filtro("setor") ? `-setor-${filtro("setor")}` : filtro("operacao") ? `-${filtro("operacao").replace(/^Pau Brasil /, "")}` : "";
  const nome = `compradores-fora-do-bi${escopo}-${dia}.csv`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.\-]+/g, "-");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
