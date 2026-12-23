// Monta a planilha no próprio aparelho e a entrega como download. Nada é enviado.
import { montarZip } from "@/lib/zip";
import { livroDoCronograma, type EntradaPlanilha } from "./livro";

const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** O pacote comprimido; sem o CompressionStream (navegadores antigos), sem compressão. */
async function comprimir(dados: Uint8Array): Promise<Uint8Array> {
  const fluxo = new Blob([dados as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

export async function baixarPlanilha(x: Omit<EntradaPlanilha, "logo">): Promise<void> {
  // sem rede, a planilha sai sem o desenho
  const logo = await fetch("/img/logo-planilha.png")
    .then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null))
    .catch(() => null);
  const partes = livroDoCronograma({ ...x, logo });
  let zip: Blob;
  try {
    const prontos = new Map(await Promise.all(partes.map(async (p) => [p.dados, await comprimir(p.dados)] as const)));
    zip = montarZip(partes, (dados) => prontos.get(dados)!);
  } catch {
    zip = montarZip(partes);
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([zip], { type: TIPO }));
  a.download = `Grifo_Cronograma_OAB_2Fase_Penal_${x.hoje}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
