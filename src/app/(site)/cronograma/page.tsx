import type { Metadata } from "next";
import { dadosCronograma } from "@/content/cronograma";
import { Cronograma } from "./Cronograma";

export const metadata: Metadata = {
  title: "Cronograma de estudos da 2ª fase de Penal",
  description:
    "Um cronograma até o dia da 2ª fase da OAB em Direito Penal, montado para o tempo que você tem: vídeos, Vade Mecum, peças, questões e simulados, com a data do próximo exame e a planilha para baixar.",
};

export default function CronogramaPage() {
  return (
    <div className="container section">
      <Cronograma dados={dadosCronograma()} />
    </div>
  );
}
