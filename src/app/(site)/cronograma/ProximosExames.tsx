// Quando são os próximos exames: as datas do edital e do calendário da OAB e, depois delas, a previsão.
import { difDias, porExtenso } from "@/lib/cronograma/datas";
import { NOME_CERTEZA, type ProximoExame } from "@/lib/cronograma/exames";
import styles from "./cronograma.module.css";

export function ProximosExames({ proximos, escolhido, hoje }: { proximos: ProximoExame[]; escolhido: number | null; hoje: string }) {
  return (
    <section className={styles.proximos} aria-labelledby="proximos-exames">
      <h2 id="proximos-exames">Quando é o próximo Exame de Ordem</h2>
      <ol>
        {proximos.map((e) => (
          <li key={e.numero} data-escolhido={e.numero === escolhido || undefined} data-certeza={e.certeza}>
            <b>{e.numero}º Exame</b>
            <span>
              2ª fase: <strong>{porExtenso(e.segundaFase)}</strong>
            </span>
            <span>1ª fase: {porExtenso(e.primeiraFase)}</span>
            <small>
              {difDias(hoje, e.segundaFase) === 0 ? "é hoje" : `faltam ${difDias(hoje, e.segundaFase)} dias`} ·{" "}
              {e.fonte ? (
                <a href={e.fonte} target="_blank" rel="noopener">
                  {NOME_CERTEZA[e.certeza]}
                </a>
              ) : (
                NOME_CERTEZA[e.certeza]
              )}
            </small>
          </li>
        ))}
      </ol>
      <p>
        A previsão usa o intervalo médio entre os últimos exames, no domingo mais próximo. A data certa só sai no edital: quando ele for publicado,
        troque o dia em Personalizar, e o cronograma se ajusta.
      </p>
    </section>
  );
}
