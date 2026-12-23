// Os ícones de traço do cronograma, um por material.
import type { Atividade } from "@/lib/cronograma/tipos";

const TRACOS: Record<Atividade["tipo"] | "recalcular" | "mais" | "opcoes" | "calendario", string> = {
  video: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M10 8.5l5.5 3.5L10 15.5z",
  lei: "M12 6.5C10 5 7 4.5 3.5 4.5V18C7 18 10 18.5 12 20c2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20",
  peca: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  questoes: "M4 6l1.5 1.5L8 5M4 12.5L5.5 14 8 11.5M4 19l1.5 1.5L8 18M12 6.5h8M12 13h8M12 19.5h8",
  simulado: "M5 14a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 10v4l2.5 1.5M9.5 3h5",
  revisao: "M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5",
  livre: "M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z",
  recalcular: "M20 11a8 8 0 0 0-14.3-4.3L3.5 9M3.5 4v5h5M4 13a8 8 0 0 0 14.3 4.3l2.2-2.3M20.5 20v-5h-5",
  mais: "M12 5v14M5 12h14",
  opcoes: "M5 12h.01M12 12h.01M19 12h.01",
  calendario: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
};

export function Icone({ nome, tamanho = 18 }: { nome: keyof typeof TRACOS; tamanho?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth={nome === "opcoes" ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={TRACOS[nome]} />
    </svg>
  );
}
