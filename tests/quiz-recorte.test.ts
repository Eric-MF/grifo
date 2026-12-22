import { beforeEach, describe, expect, it, vi } from "vitest";
import { TEMAS_COM_TREINO } from "../src/lib/estatisticas/diagnostico";
import { sortearPergunta, tamanhoDoRecorte } from "../src/quiz/banco";
import { lerRecorte, nomeDoRecorte, noRecorte, type Recorte } from "../src/quiz/recorte";

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
});

describe("o treino dirigido", () => {
  it("lê o recorte do endereço e ignora o que não existe", () => {
    expect(lerRecorte("?parte=subsidiarias")).toEqual({ tipo: "parte", id: "subsidiarias" });
    expect(lerRecorte("?assunto=regime")).toEqual({ tipo: "assunto", id: "regime" });
    expect(lerRecorte("?tipo=peca")).toEqual({ tipo: "tipo", id: "peca" });
    expect(lerRecorte("?parte=xyz")).toBeNull();
    expect(lerRecorte("")).toBeNull();
    expect(nomeDoRecorte({ tipo: "assunto", id: "regime" })).toBe("Regime inicial");
  });

  it("sorteia só as perguntas do recorte", () => {
    for (const r of [{ tipo: "parte", id: "subsidiarias" }, { tipo: "assunto", id: "nulidade" }, { tipo: "tipo", id: "discursiva" }] as Recorte[])
      for (let i = 0; i < 30; i++) expect(noRecorte(sortearPergunta({ recorte: r }), r)).toBe(true);
  });

  it("cada parte que o diagnóstico manda treinar tem perguntas bastantes", () => {
    for (const id of TEMAS_COM_TREINO) expect(tamanhoDoRecorte({ tipo: "parte", id }), id).toBeGreaterThanOrEqual(20);
  });
});
