import { dinheiroExato, dinheiroSinal, type Cliente } from "@/lib/score5";

export function FaturadoCerveja({ fat }: { fat: Cliente["faturamento"] }) {
  const score = fat.realizadoRelatorio ?? fat.realizado;
  const delta = fat.realizado - score;
  return (
    <div className="tabular-nums">
      <div className={`mb-1 rounded border-l-2 px-1.5 py-1 print:px-1 ${fat.meta !== null && fat.realizado >= fat.meta
        ? "border-emerald-600 bg-emerald-50 text-emerald-900"
        : "border-indigo-600 bg-indigo-50 text-indigo-900"}`}>
        <p className="text-[10px] font-semibold uppercase print:text-[8px]">
          {fat.cerveja0237 != null ? "Cerveja · 03.02.37" : "fScore"}
        </p>
        <p className="text-base font-extrabold leading-tight print:text-[11px]">
          {dinheiroExato(fat.cerveja0237 ?? score)}
        </p>
      </div>
      {fat.cerveja0237 != null && Math.abs(delta) > 1 && (
        <p className="font-medium text-amber-800">
          fScore {dinheiroExato(score)} · Δ {dinheiroSinal(delta)}
        </p>
      )}
      {fat.taskFatOk && <p className="font-semibold text-emerald-700">✓ Task FAT validada</p>}
    </div>
  );
}
