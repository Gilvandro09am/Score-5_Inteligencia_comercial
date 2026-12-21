import { dinheiro, dinheiroSinal, type Cliente } from "@/lib/score5";

export function FaturadoCerveja({ fat }: { fat: Cliente["faturamento"] }) {
  const score = fat.realizadoRelatorio ?? fat.realizado;
  const delta = fat.realizado - score;
  return (
    <div className="tabular-nums">
      <p className={fat.meta !== null && fat.realizado >= fat.meta
        ? "font-bold text-emerald-700" : "font-bold text-indigo-800"}>
        {fat.cerveja0237 != null ? "Cerveja" : "fScore"} {dinheiro(fat.cerveja0237 ?? score)}
      </p>
      {fat.cerveja0237 != null && Math.abs(delta) > 1 && (
        <p className="font-medium text-amber-800">
          fScore {dinheiro(score)} · Δ {dinheiroSinal(delta)}
        </p>
      )}
      {fat.taskFatOk && <p className="font-semibold text-emerald-700">✓ Task FAT validada</p>}
    </div>
  );
}
