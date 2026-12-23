// As medalhas dos badges, desenhadas em SVG (nenhum arquivo de imagem). Cada badge tem a sua forma (estrela, hexágono,
// engrenagem, escudo, rosa dos ventos, selo ondulado) e o seu ícone; o nível só troca o metal, que são as variáveis
// --m-* de badges.module.css. A grade tem 640 unidades, com o centro em 320; a luz vem do alto.
import { useId, type ReactNode } from "react";
import type { IdBadge, NivelBadge } from "@/lib/estatisticas/badges";
import styles from "./badges.module.css";

type Ponto = readonly [number, number];
type Url = (nome: string) => string;
const C = 320;
const n1 = (n: number) => Math.round(n * 10) / 10;
const polar = (r: number, graus: number): Ponto => [C + r * Math.cos((graus * Math.PI) / 180), C + r * Math.sin((graus * Math.PI) / 180)];
const caminho = (ps: readonly Ponto[], fechado = true) => `M${ps.map(([x, y]) => `${n1(x)} ${n1(y)}`).join("L")}${fechado ? "z" : ""}`;
const espelho = "translate(640 0) scale(-1 1)";

/** O tom do metal numa face: 0 é a sombra, 0,5 a cor do metal e 1 a luz. */
const tom = (t: number) => (t < 0.5 ? `color-mix(in srgb, var(--m-medio) ${Math.round(t * 200)}%, var(--m-escuro))` : `color-mix(in srgb, var(--m-luz) ${Math.round((t - 0.5) * 200)}%, var(--m-medio))`);
/** A luz numa face virada para a direção dada (em graus, no sentido da tela). */
const luzEm = (graus: number) => 0.52 + 0.44 * Math.cos(((graus - 266) * Math.PI) / 180);

interface Face {
  d: string;
  t: number;
}
/** Uma estrela em pirâmide: cada ponta tem duas faces, uma de cada lado da quina que vai do centro à ponta. */
function estrela(n: number, fora: number, dentro: number, [cx, cy]: Ponto = [C, C]): Face[] {
  const p = (r: number, g: number): Ponto => [cx + (r * Math.cos((g * Math.PI) / 180)), cy + r * Math.sin((g * Math.PI) / 180)];
  return Array.from({ length: n }, (_, i) => {
    const a = (i * 360) / n - 90;
    // as duas pontas na vertical têm uma face clara e uma escura: em cima, a da esquerda; embaixo, a da direita (o reflexo)
    const reta = i === 0 ? [0.94, 0.38] : i === n / 2 ? [0.55, 0.22] : null;
    return [-1, 1].map((lado, k) => ({ d: caminho([[cx, cy], p(dentro, a + (lado * 180) / n), p(fora, a)]), t: reta ? reta[k]! : luzEm(a + lado * 66) }));
  }).flat();
}
const contorno = (n: number, fora: number, dentro: number) => caminho(Array.from({ length: n * 2 }, (_, i) => polar(i % 2 ? dentro : fora, (i * 180) / n - 90)));
/** O selo ondulado: `bico` maior que 1 afina as pontas. */
const onda = (n: number, fora: number, dentro: number, bico: number) =>
  caminho(Array.from({ length: n * 14 }, (_, i) => polar(dentro + (fora - dentro) * (0.5 + 0.5 * Math.cos((i / 14) * 2 * Math.PI)) ** bico, (i * 360) / (n * 14) - 90)));

const ESTRELA_12 = { faces: estrela(12, 262, 214), d: contorno(12, 262, 214) };
const ESTRELA_16 = { d: contorno(16, 262, 233) };
const ONDA = onda(12, 261, 234, 1.12);
const ONDA_FINA = onda(12, 262, 236, 1.35);
const ENGRENAGEM = caminho(
  Array.from({ length: 12 }, (_, i) => {
    const a = i * 30 - 90;
    return [polar(226, a - 9.8), polar(258, a - 6.1), polar(258, a + 6.1), polar(226, a + 9.8)];
  }).flat(),
);
const hexagono = (r: number, giro: number) => Array.from({ length: 6 }, (_, i) => polar(r, i * 60 + giro));
/** Uma moldura de lados retos: cada lado é uma face entre o contorno de fora e o de dentro. */
const moldura = (fora: Ponto[], dentro: Ponto[], avesso = false): Face[] =>
  fora.map((a, i) => {
    const j = (i + 1) % fora.length;
    const meio = Math.atan2((a[1] + fora[j]![1]) / 2 - C, (a[0] + fora[j]![0]) / 2 - C) * (180 / Math.PI);
    return { d: caminho([a, fora[j]!, dentro[j]!, dentro[i]!]), t: luzEm(meio + (avesso ? 180 : 0)) };
  });
const HEX = {
  tras: caminho(hexagono(260, 0)),
  trasFaces: moldura(hexagono(260, 0), hexagono(246, 0)),
  fora: moldura(hexagono(253, -90), hexagono(213, -90)),
  dentro: moldura(hexagono(213, -90), hexagono(199, -90), true),
  campo: caminho(hexagono(199, -90)),
};
/** A rosa dos ventos: quatro pontas longas e quatro curtas. */
const VENTOS: Face[] = Array.from({ length: 8 }, (_, i) => {
  const a = i * 45 - 90;
  const longa = i % 2 === 0;
  const ponta = polar(longa ? 275 : 263, a);
  return [-1, 1].map((lado) => {
    const base = polar(188, a + lado * (longa ? 11.5 : 9));
    const [mx, my] = polar(222, a + lado * (longa ? 5 : 4.6));
    const [bx, by] = polar(180, a);
    return { d: `M${n1(bx)} ${n1(by)}L${n1(base[0])} ${n1(base[1])}Q${n1(mx)} ${n1(my)} ${n1(ponta[0])} ${n1(ponta[1])}z`, t: i % 4 === 0 ? (i ? [0.55, 0.22] : [0.94, 0.38])[lado < 0 ? 0 : 1]! : luzEm(a + lado * 66) };
  });
}).flat();

/** Uma folha de louro da base à ponta; `gorda` é a largura em relação ao comprimento. */
function folha([bx, by, px, py]: readonly number[], gorda: number, lado: -1 | 0 | 1 = 0) {
  const ux = px! - bx!;
  const uy = py! - by!;
  const p = (t: number, w: number) => `${n1(bx! + ux * t - uy * w)} ${n1(by! + uy * t + ux * w)}`;
  const ida = `C${p(0.22, gorda)} ${p(0.62, gorda * 1.05)} ${n1(px!)} ${n1(py!)}`;
  const volta = `C${p(0.62, -gorda * 1.05)} ${p(0.22, -gorda)} ${n1(bx!)} ${n1(by!)}z`;
  const reta = `L${n1(px!)} ${n1(py!)}`;
  return `M${n1(bx!)} ${n1(by!)}${lado === 1 ? `${ida}z` : lado === -1 ? `${reta}${volta}` : ida + volta}`;
}
/** Os ramos, medidos do lado esquerdo (o direito é o espelho): [base x, base y, ponta x, ponta y] de cada folha. */
const RAMO_ALTO = {
  caule: "M306 463C290 462 272 458 257 449C236 436 214 412 203 398C188 374 179 350 177 328C176 300 182 268 194 246C201 232 210 222 222 212",
  folhas: [
    [212, 222, 251, 196], [207, 236, 215, 199], [202, 241, 240, 231], [187, 266, 188, 227], [187, 270, 221, 249], [181, 301, 169, 264], [181, 303, 204, 276], [177, 339, 158, 301], [178, 339, 197, 302],
    [181, 376, 160, 340], [181, 376, 196, 334], [206, 404, 167, 380], [204, 404, 202, 364], [230, 432, 184, 412], [228, 432, 216, 389], [259, 451, 213, 446], [257, 449, 237, 412], [288, 461, 245, 467], [286, 460, 262, 428],
  ],
};
const RAMO_BAIXO = {
  caule: "M297 478C282 476 262 471 238 459C216 446 196 424 186 404C172 382 164 350 163 312",
  folhas: [
    [163, 316, 162, 277], [163, 347, 142, 309], [164, 347, 178, 309], [166, 383, 141, 344], [166, 381, 180, 341], [188, 406, 150, 388], [187, 406, 187, 371], [206, 438, 168, 420], [205, 436, 202, 395], [238, 461, 193, 455],
    [236, 457, 221, 419], [271, 472, 227, 478], [269, 470, 245, 437],
  ],
};
const RAMO_CURTO = {
  caule: "M222 444C208 432 190 406 182 390C172 366 165 340 167 308",
  folhas: [
    [166, 314, 173, 274], [166, 335, 145, 301], [167, 336, 183, 304], [170, 366, 143, 334], [170, 366, 183, 327], [184, 393, 149, 368], [183, 391, 186, 354], [201, 419, 162, 400], [200, 416, 196, 378], [219, 441, 180, 432],
    [217, 438, 212, 400],
  ],
};
const RAMO_DE_FORA = {
  caule: "M101 296C103 340 114 380 138 426C160 466 196 500 252 528",
  folhas: [
    [106, 361, 121, 306], [128, 420, 126, 366], [152, 462, 146, 412],
    [101, 299, 100, 234], [107, 363, 67, 295], [131, 418, 67, 360], [160, 468, 84, 425], [205, 505, 119, 482], [251, 534, 169, 529],
  ],
};
function Ramos({ ramo, u, gorda, fora }: { ramo: { caule: string; folhas: number[][] }; u: Url; gorda: number; fora?: boolean }) {
  const lado = (
    <>
      <path d={ramo.caule} fill="none" stroke="var(--m-claro)" strokeWidth={fora ? 6 : 4} strokeLinecap="round" />
      <path d={ramo.folhas.map((f) => folha(f, gorda)).join("")} fill={u("folha")} />
      <path d={ramo.folhas.map((f) => folha(f, gorda, -1)).join("")} fill="var(--m-sombra)" opacity={fora ? 0.24 : 0.1} />
    </>
  );
  return (
    <g filter={u("relevo")}>
      <g>{lado}</g>
      <g transform={espelho}>{lado}</g>
    </g>
  );
}

const Faces = ({ faces }: { faces: Face[] }) => faces.map((f) => <path key={f.d} d={f.d} fill={tom(f.t)} stroke={tom(f.t)} strokeWidth="0.8" />);

/** O campo dentro do aro: o brilho em quatro quadrantes do metal escovado e a sombra que o aro faz nele. */
function Campo({ r, u }: { r: number; u: Url }) {
  return (
    <>
      <circle cx={C} cy={C} r={r} fill={u("campo")} />
      <path d={`M320 320V${C - r}A${r} ${r} 0 0 1 ${C + r} 320z`} fill="var(--m-fundo-3)" opacity="0.3" />
      <path d={`M320 320V${C + r}A${r} ${r} 0 0 1 ${C - r} 320z`} fill="var(--m-fundo-3)" opacity="0.2" />
      <circle cx={C} cy={C} r={r} fill={u("clarao")} />
      <circle cx={C} cy={C} r={r} fill={u("fundura")} />
    </>
  );
}
function Aro({ fora, dentro, u }: { fora: number; dentro: number; u: Url }) {
  const l = fora - dentro;
  return (
    <>
      <circle cx={C} cy={C} r={fora + 5} fill="var(--m-sombra)" opacity="0.1" />
      <circle cx={C} cy={C} r={fora + 2} fill="var(--m-sombra)" opacity="0.16" />
      {/* um tubo: o lado de fora, o brilho no meio e a volta para dentro, já na sombra */}
      <circle cx={C} cy={C} r={fora} fill={u("tubo")} />
      <circle cx={C} cy={C} r={dentro + l * 0.56} fill="none" stroke={u("aro")} strokeWidth={l * 0.46} />
      <circle cx={C} cy={C} r={dentro + l * 0.16} fill="none" stroke={u("aroAvesso")} strokeWidth={l * 0.34} opacity="0.75" />
      <Campo r={dentro} u={u} />
    </>
  );
}
/** Uma chapa lisa com a quina de luz na borda. */
const Chapa = ({ d, u }: { d: string; u: Url }) => (
  <>
    <path d={d} fill={u("chapa")} stroke={u("quina")} strokeWidth="6" strokeLinejoin="round" />
    <path d={d} fill="none" stroke="var(--m-luz)" strokeWidth="1.5" strokeLinejoin="round" opacity="0.35" />
  </>
);

/** O escudo por fora do louro da "Na nota" e o de dentro: metade esquerda, que o espelho completa. */
const ESCUDO = {
  fora: "M320 65C268 106 192 138 117 143C110 262 120 362 180 450C218 508 268 550 320 574",
  quina: "M320 101C270 138 206 163 145 169C140 272 150 356 204 434C238 484 276 518 320 541",
  campo: "M320 117C274 150 216 176 158 182C154 276 164 350 215 424C248 470 282 502 320 522",
  menor: "M320 175C290 202 250 218 210 220C209 300 212 352 246 396C268 424 294 444 320 455",
  menorDentro: "M320 199C294 222 262 235 232 238C232 300 235 344 262 384C279 408 298 424 320 432",
};
/** Fecha o contorno da metade esquerda com o espelho dela. */
function inteiro(metade: string) {
  const ns = metade.match(/-?[\d.]+/g)!.map(Number);
  const ps: Ponto[] = [];
  for (let i = 0; i < ns.length; i += 2) ps.push([ns[i]!, ns[i + 1]!]);
  const volta = ps.slice(0, -1).reverse().map(([x, y]) => `${640 - x} ${y}`);
  let d = metade;
  for (let i = 0; i < volta.length; i += 3) d += `C${volta.slice(i, i + 3).join(" ")}`;
  return `${d}z`;
}

/** A forma de cada medalha, do fundo até o campo onde fica o ícone. */
const FORMAS: Record<IdBadge, (u: Url) => ReactNode> = {
  "em-dia": (u) => <Estrela12 u={u} />,
  "nota-alta": (u) => <Estrela12 u={u} />,
  "mao-na-massa": (u) => (
    <>
      <g filter={u("queda")}>
        <path d={HEX.tras} fill={u("chapa")} />
        <Faces faces={HEX.trasFaces} />
      </g>
      <g filter={u("relevo")}>
        <Faces faces={HEX.fora} />
      </g>
      <Faces faces={HEX.dentro} />
      <path d={caminho(hexagono(253, -90))} fill="none" stroke="var(--m-luz)" strokeWidth="2.5" opacity="0.6" />
      <path d={HEX.campo} fill={u("campo")} />
      <path d="M320 320V121L492 220V320z" fill="var(--m-fundo-3)" opacity="0.32" />
      <path d="M320 320V519L148 420V320z" fill="var(--m-fundo-3)" opacity="0.2" />
      <path d={HEX.campo} fill={u("clarao")} />
      <path d={HEX.campo} fill="none" stroke="var(--m-sombra)" strokeWidth="9" opacity="0.35" />
    </>
  ),
  "sem-errar": (u) => (
    <>
      <g filter={u("queda")}>
        <Chapa d={ENGRENAGEM} u={u} />
      </g>
      <Aro fora={208} dentro={180} u={u} />
    </>
  ),
  "prova-completa": (u) => (
    <>
      <Ramos ramo={RAMO_DE_FORA} u={u} gorda={0.24} fora />
      <g filter={u("queda")}>
        <path d={PLACA} fill={u("chapa")} />
        {PLACA_FACES.map((f) => (
          <path key={f.d} d={f.d} fill={tom(f.t)} />
        ))}
        <path d={PLACA} fill="none" stroke="var(--m-borda)" strokeWidth="3" strokeLinejoin="round" />
      </g>
      <Aro fora={203} dentro={177} u={u} />
    </>
  ),
  "na-nota": (u) => (
    <>
      <Ramos ramo={RAMO_DE_FORA} u={u} gorda={0.24} fora />
      <g filter={u("queda")}>
        <path d={inteiro(ESCUDO.fora)} fill={u("escudo")} stroke="var(--m-borda)" strokeWidth="3" strokeLinejoin="round" />
      </g>
      {/* a moldura: o alto claro de um lado, a queda e a base mais escuras */}
      <path d="M117 143C192 138 268 106 320 65V101C270 138 206 163 145 169z" fill={tom(0.97)} />
      <path d="M523 143C448 138 372 106 320 65V101C370 138 434 163 495 169z" fill={tom(0.62)} />
      <path d="M117 143L145 169C140 272 150 356 204 434C238 484 276 518 320 541V574C268 550 218 508 180 450C120 362 110 262 117 143z" fill={u("ladoE")} />
      <path d="M523 143L495 169C500 272 490 356 436 434C402 484 364 518 320 541V574C372 550 422 508 460 450C520 362 530 262 523 143z" fill={u("ladoD")} />
      <path d={inteiro(ESCUDO.quina)} fill="var(--m-escuro)" stroke="var(--m-luz)" strokeWidth="4" strokeLinejoin="round" />
      <path d={inteiro(ESCUDO.campo)} fill={u("campo")} />
      <path d="M320 117C366 150 424 176 482 182C486 276 476 350 425 424C392 470 358 502 320 522z" fill="var(--m-fundo-3)" opacity="0.3" />
      <path d={inteiro(ESCUDO.campo)} fill={u("clarao")} />
      <path d={inteiro(ESCUDO.campo)} fill="none" stroke="var(--m-sombra)" strokeWidth="8" opacity="0.3" />
    </>
  ),
  "peca-dominada": (u) => <Ondulada d={ONDA} u={u} />,
  "assuntos-na-mao": (u) => (
    <>
      <g filter={u("queda")}>
        <circle cx={C} cy={C} r="236" fill={u("tubo")} />
        <circle cx={C} cy={C} r="219" fill={u("aroAvesso")} />
        <circle cx={C} cy={C} r="214" fill={u("chapa")} />
        <circle cx={C} cy={C} r="234.5" fill="none" stroke="var(--m-luz)" strokeWidth="3" opacity="0.5" />
      </g>
      <g filter={u("relevo")}>
        <Faces faces={VENTOS} />
      </g>
      <Aro fora={194} dentro={169} u={u} />
    </>
  ),
  "peca-forte": (u) => (
    <>
      <g filter={u("queda")}>
        <Chapa d={ONDA_FINA} u={u} />
        {/* o friso no meio de cada ponta da linha do horizonte e da base */}
        <path d="M58 320H120V352L66 340z M582 320H520V352L574 340z M320 582V520H288L306 575z" fill="var(--m-escuro)" opacity="0.35" />
      </g>
      <Aro fora={207} dentro={189} u={u} />
    </>
  ),
  "pontos-num-treino": (u) => (
    <>
      <g filter={u("queda")}>
        <Chapa d={ESTRELA_16.d} u={u} />
      </g>
      <Aro fora={211} dentro={193} u={u} />
    </>
  ),
  "leitor-da-lei": (u) => <Ondulada d={ONDA} u={u} />,
  "nos-jogos": (u) => <Ondulada d={ONDA} u={u} />,
};
/** A placa atrás da "Prova completa": três bicos em cima, uma ponta embaixo. */
const PLACA_ESQ = "M320 65C298 90 250 108 189 106C186 126 178 142 168 154C154 164 138 169 120 172C122 230 124 330 134 400C170 480 240 545 320 578";
const PLACA = inteiro(PLACA_ESQ);
const PLACA_FACES: Face[] = [
  { d: "M320 65C298 90 250 108 189 106L225 160L320 118z", t: 0.95 },
  { d: "M189 106L225 160L184 184L168 154C178 142 186 126 189 106z", t: 0.72 },
  { d: "M168 154C154 164 138 169 120 172L160 214L190 182z", t: 0.86 },
  { d: "M120 172L160 214L128 300C124 256 121 210 120 172z", t: 0.6 },
  { d: "M320 65C342 90 390 108 451 106L415 160L320 118z", t: 0.55 },
  { d: "M451 106L415 160L456 184L472 154C462 142 454 126 451 106z", t: 0.4 },
  { d: "M472 154C486 164 502 169 520 172L480 214L450 182z", t: 0.6 },
  { d: "M520 172L480 214L512 300C516 256 519 210 520 172z", t: 0.36 },
  { d: "M160 432C200 500 258 552 320 578V500z", t: 0.5 },
  { d: "M480 432C440 500 382 552 320 578V500z", t: 0.12 },
];

function Estrela12({ u }: { u: Url }) {
  return (
    <>
      <g filter={u("queda")}>
        <path d={ESTRELA_12.d} fill="var(--m-medio)" stroke="var(--m-medio)" strokeWidth="5" strokeLinejoin="round" />
        <Faces faces={ESTRELA_12.faces} />
        <path d={ESTRELA_12.d} fill={u("penumbra")} stroke="var(--m-borda)" strokeWidth="2.5" strokeOpacity="0.7" strokeLinejoin="round" />
      </g>
      <Aro fora={201} dentro={175} u={u} />
    </>
  );
}
function Ondulada({ d, u }: { d: string; u: Url }) {
  return (
    <>
      <g filter={u("queda")}>
        <Chapa d={d} u={u} />
      </g>
      <Aro fora={210} dentro={193} u={u} />
    </>
  );
}

const ROSETA = (() => {
  const ps = Array.from({ length: 120 }, (_, i): Ponto => {
    const a = (i / 120) * 2 * Math.PI;
    const r = 38 + 3.6 * Math.cos(a * 10);
    return [360 + r * Math.sin(a), 377 - r * Math.cos(a)];
  });
  return caminho(ps);
})();
const ESTRELA_5 = estrela(5, 104, 47, [321, 314]);
const ESTRELINHAS = [estrela(5, 28, 12, [321, 470]), estrela(5, 19, 8, [256, 459]), estrela(5, 19, 8, [386, 459])].flat();

const MARCA = { fill: "none", stroke: "var(--m-tinta)", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** O ícone de cada medalha. */
const ICONES: Record<IdBadge, (u: Url) => ReactNode> = {
  "em-dia": (u) => (
    <>
      <Ramos ramo={RAMO_ALTO} u={u} gorda={0.25} />
      <ellipse cx="322" cy="396" rx="104" ry="86" fill={u("brasa")} />
      <path
        filter={u("relevo")}
        d="M335 197C330 224 333 241 343 258C352 272 360 284 365 292C371 286 373 276 371 264C388 282 403 308 403 340C402 376 380 407 336 416C352 407 361 391 361 370C361 356 358 346 353 340C352 348 350 353 347 357C345 330 331 316 319 299C321 320 315 342 301 350C296 348 293 345 291 341C284 349 281 360 281 370C282 390 291 407 307 415C264 412 239 380 239 340C239 311 252 290 267 273C266 286 268 297 275 303C283 305 286 299 285 288C283 248 296 216 335 197z"
        fill={u("chama")}
        stroke="var(--m-chama-borda)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="M336 224C338 262 372 300 376 336C380 366 368 384 356 394C366 366 360 340 350 322C338 300 322 286 322 262C322 244 328 232 336 224zM262 316C254 344 260 372 276 392C262 384 250 364 250 344C250 332 254 322 262 316z" fill="var(--m-chama-3)" opacity="0.4" />
    </>
  ),
  "nota-alta": (u) => (
    <>
      <Ramos ramo={RAMO_ALTO} u={u} gorda={0.25} />
      <g filter={u("relevo")}>
        <Faces faces={ESTRELA_5} />
      </g>
    </>
  ),
  "mao-na-massa": (u) => (
    <>
      <ellipse cx="345" cy="428" rx="92" ry="17" fill={u("brasa")} opacity="0.55" />
      <path d="M246 427Q335 418 430 427Q335 436 246 427z" fill={u("risco")} />
      <g filter={u("relevo")}>
        <path d="M304 266L353 217Q364 206 379 219" fill="none" stroke="var(--m-luz)" strokeWidth="11" strokeLinejoin="round" />
        <path d="M300 291L379 217C388 207 402 204 412 210C424 217 427 231 420 247C405 281 378 312 348 336z" fill={u("cilindro")} stroke="var(--m-luz)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M296 302L335 340C321 356 311 376 306 394C277 398 250 410 226 428L217 418C227 390 236 364 240 336C262 328 282 317 296 302z" fill={u("pena")} stroke="var(--m-luz)" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      <path d="M273 365L221 424" stroke="var(--m-tinta)" strokeWidth="7" />
      <circle cx="274" cy="363" r="11.5" fill="var(--m-tinta)" />
    </>
  ),
  "sem-errar": (u) => (
    <>
      <g filter={u("relevo")} fill="none" stroke={u("icone")}>
        <path d={arco(112, -28, 299)} strokeWidth="25" />
        <path d={arco(64, -27, 299)} strokeWidth="22" />
        <path d={arco(18, -2, 292)} strokeWidth="16" />
      </g>
      <g filter={u("relevo")}>
        <path d="M321 319L392 250" stroke="var(--m-claro)" strokeWidth="14" strokeLinecap="round" />
        <path d="M384 246V223L419 188L423 222L396 249z" fill={tom(0.98)} />
        <path d="M396 257H420L455 222H423L384 246L388 253z" fill={tom(0.66)} />
      </g>
    </>
  ),
  "prova-completa": (u) => (
    <>
      <path filter={u("relevo")} d="M242 203H360L413 254V429Q413 439 403 439H242Q232 439 232 429V213Q232 203 242 203z" fill={u("papel")} stroke="var(--m-luz)" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M357 203V246Q357 257 368 257H413L413 252L362 203z" fill="var(--m-tinta)" opacity="0.8" />
      <path d="M363 203L413 251H372Q363 251 363 242z" fill={tom(0.93)} />
      <path d="M260 291L271 302L294 279M260 336.5L271 347.5L294 324.5M260 381.5L271 392.5L294 369.5M313 291H383M313 336.5H383M313 381.5H383" {...MARCA} strokeWidth="8" />
    </>
  ),
  "na-nota": (u) => (
    <>
      <g filter={u("relevo")}>
        <path d={inteiro(ESCUDO.menor)} fill={u("icone")} stroke="var(--m-luz)" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      <path d={inteiro(ESCUDO.menorDentro)} fill={u("campo")} />
      <path d="M320 199C346 222 378 235 408 238C408 300 405 344 378 384C361 408 342 424 320 432z" fill="var(--m-fundo-3)" opacity="0.38" />
      <path d={inteiro(ESCUDO.menorDentro)} fill="none" stroke="var(--m-sombra)" strokeWidth="5" opacity="0.3" />
      <path filter={u("relevo")} d="M273 310L310 346L380 274" fill="none" stroke={tom(0.94)} strokeWidth="21" strokeLinejoin="round" />
    </>
  ),
  "peca-dominada": (u) => (
    <>
      <g filter={u("relevo")} stroke="var(--m-luz)" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M418 241V222A17.5 17.5 0 1 1 435 241z" fill={u("icone")} />
        <path d="M230 399C233 360 232 300 232 219Q232 203 249 203H427C413 209 411 222 411 238V418Q411 441 393 441H385V399z" fill={u("papel")} />
        <path d="M219 406H333V444H219A19 19 0 0 1 219 406z" fill={u("rolo")} />
      </g>
      <circle cx="435" cy="223" r="10" fill="var(--m-escuro)" opacity="0.75" />
      <path d="M284 243H357M259 268H382M259 292H382M259 315.5H337" {...MARCA} strokeWidth="6.5" />
      <path d="M254 381C258 362 263 344 272 344C281 346 271 364 273 375C280 368 283 360 288 361C292 362 287 372 292 373C298 373 300 367 308 367" {...MARCA} strokeWidth="5.5" />
      <path d="M342 404V462L360 447L378 462V404z" fill={u("icone")} stroke="var(--m-tinta)" strokeWidth="13" strokeLinejoin="miter" paintOrder="stroke" />
      <path d={ROSETA} fill={u("icone")} stroke="var(--m-tinta)" strokeWidth="6" />
      <circle cx="360" cy="377" r="21" fill="none" stroke="var(--m-tinta)" strokeWidth="6" />
    </>
  ),
  "assuntos-na-mao": (u) => (
    <>
      <g filter={u("relevo")}>
        <path d="M206 243L284 214V404L206 433z" fill={u("papel")} />
        <path d="M284 214L361 244V434L284 404z" fill={u("dobra")} />
        <path d="M361 244L438 214V404L361 434z" fill={u("icone")} />
        <path d="M206 243L284 214L361 244L438 214V404L361 434L284 404L206 433z" fill="none" stroke="var(--m-luz)" strokeWidth="3" strokeLinejoin="round" />
        <path d="M361 244V434M284 214V404" stroke="var(--m-luz)" strokeWidth="2" opacity="0.7" />
      </g>
      <path d="M241 350V334C242 304 260 291 283 291C308 292 318 318 328 341C340 368 366 372 384 361C396 352 400 338 400 322" {...MARCA} strokeLinecap="butt" strokeWidth="7" strokeDasharray="17 9" />
      <circle cx="241" cy="374" r="11" {...MARCA} strokeWidth="6.5" />
      <path fillRule="evenodd" d="M399 320C391 303 378 294 378 279A21 21 0 0 1 420 279C420 294 407 303 399 320zM389 279A10 10 0 1 0 409 279A10 10 0 1 0 389 279z" fill="var(--m-tinta)" />
    </>
  ),
  "peca-forte": (u) => (
    <>
      <Ramos ramo={RAMO_BAIXO} u={u} gorda={0.25} />
      <g filter={u("relevo")}>
        <path d="M320 174C324 182 331 188 331 197C331 204 326 208 320 210C314 208 309 204 309 197C309 188 316 182 320 174z" fill={u("icone")} />
        {[undefined, espelho].map((t) => (
          <g key={t ?? "e"} transform={t}>
            <path d="M236 240L202 328M236 240L272 328" stroke={u("icone")} strokeWidth="6" strokeLinecap="round" />
            <path d="M231 230C262 243 282 221 320 221" fill="none" stroke={tom(0.86)} strokeWidth="12" strokeLinecap="round" />
            <circle cx="228" cy="229" r="9" fill={tom(0.92)} />
            <path d="M195 327H279C277 346 259 360 237 360C215 360 197 346 195 327z" fill={u("rolo")} />
            <path d="M196 328H278" stroke="var(--m-luz)" strokeWidth="3" />
          </g>
        ))}
        <path d="M312 238H328L331 386H309z" fill={u("coluna")} />
        <circle cx="320" cy="223" r="17" fill={u("bola")} />
        <path d="M291 385H349Q357 387 359 400H281Q283 387 291 385z" fill={u("rolo")} />
        <path d="M268 402H372L382 418H258z" fill={u("rolo")} />
      </g>
    </>
  ),
  "pontos-num-treino": (u) => (
    <>
      <Ramos ramo={RAMO_CURTO} u={u} gorda={0.25} />
      <g filter={u("relevo")}>
        {[undefined, espelho].map((t) => (
          <path key={t ?? "e"} transform={t} d="M252 225H208C207 274 232 306 272 316" fill="none" stroke={u("alca")} strokeWidth="13" />
        ))}
        <path d="M306 345H336C333 365 338 382 352 388Q360 392 361 400H281Q282 392 290 388C304 382 309 365 306 345z" fill={u("taca")} />
        <path d="M246 210H396C397 268 390 326 340 347C328 352 314 352 302 347C252 326 245 268 246 210z" fill={u("taca")} />
        <path d="M250 209H393V217H250z" fill="var(--m-sombra)" opacity="0.35" />
        <rect x="241" y="193" width="161" height="16" rx="5" fill={u("taca")} stroke="var(--m-luz)" strokeWidth="1.5" />
        <rect x="267" y="402" width="107" height="19" rx="4" fill={u("taca")} />
      </g>
      <g filter={u("relevo")}>
        <Faces faces={ESTRELINHAS} />
      </g>
    </>
  ),
  "leitor-da-lei": (u) => (
    <g filter={u("relevo")} fill={u("icone")} stroke="var(--m-claro)" strokeWidth="2.5" strokeLinejoin="round">
      <path d="M196 255Q196 250 201 249L210 247V392H245C280 392 300 402 312 412Q322 420 332 412C345 402 365 392 400 392H436V247L444 249Q449 250 449 255V413H355C343 413 336 427 322 427C308 427 302 413 290 413H196z" opacity="0.8" />
      <path d="M222 224H245C275 224 303 240 317 256V402C295 386 270 377 240 377H222z" />
      <path d="M424 224H400C370 224 343 240 328 256V402C350 386 375 377 405 377H424z" />
    </g>
  ),
  "nos-jogos": (u) => (
    <>
      <path
        filter={u("relevo")}
        d="M258 234C274 234 284 241 292 244Q296 246 302 246H344Q350 246 356 243C366 237 374 234 388 234C430 234 446 275 454 320C460 350 461 365 461 378C461 400 447 414 428 414C405 414 395 392 380 375Q370 361 360 361H288Q278 361 268 375C252 394 240 414 219 414C199 414 186 398 186 376C186 350 192 325 199 300C208 262 225 234 258 234z"
        fill={u("icone")}
        stroke="var(--m-claro)"
        strokeWidth="3"
      />
      <path d="M254 270H264Q269 270 269 275V292H286Q291 292 291 297V309Q291 314 286 314H269V331Q269 336 264 336H254Q249 336 249 331V314H232Q227 314 227 309V297Q227 292 232 292H249V275Q249 270 254 270z" fill="var(--m-tinta)" />
      {[[386, 279], [362, 303], [411, 303], [386, 328]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="12" fill="var(--m-tinta)" />
      ))}
    </>
  ),
};
/** Um arco do alvo, no sentido do relógio, de um ângulo a outro. */
function arco(r: number, de: number, ate: number) {
  const [a, b] = [polar(r, de), polar(r, ate)];
  return `M${n1(a[0])} ${n1(a[1])}A${r} ${r} 0 1 1 ${n1(b[0])} ${n1(b[1])}`;
}

/** Os degradês. Cada parada é [posição, cor]; o eixo vai do alto para baixo, ou como `eixo` disser. */
const DEGRADES: { id: string; eixo?: [number, number, number, number]; paradas: [number, string, number?][] }[] = [
  { id: "chapa", eixo: [0.3, 0, 0.7, 1], paradas: [[0, "var(--m-chapa-1)"], [0.5, "var(--m-chapa-2)"], [1, "var(--m-chapa-3)"]] },
  { id: "quina", eixo: [0.3, 0, 0.7, 1], paradas: [[0, "var(--m-borda)"], [0.5, "var(--m-borda)", 0.75], [1, "var(--m-medio)", 0.8]] },
  { id: "tubo", eixo: [0.3, 0, 0.7, 1], paradas: [[0, "var(--m-claro)"], [0.5, "var(--m-medio)"], [1, "var(--m-escuro)"]] },
  { id: "aro", eixo: [0.3, 0, 0.7, 1], paradas: [[0, "var(--m-luz)"], [0.4, "var(--m-claro)"], [0.75, "var(--m-medio)"], [1, "var(--m-claro)"]] },
  { id: "aroAvesso", eixo: [0.3, 0, 0.7, 1], paradas: [[0, "var(--m-escuro)"], [0.5, "var(--m-escuro)"], [0.85, "var(--m-medio)"], [1, "var(--m-claro)"]] },
  { id: "penumbra", paradas: [[0.5, "var(--m-sombra)", 0], [1, "var(--m-sombra)", 0.32]] },
  { id: "campo", eixo: [0.3, 0, 0.6, 1], paradas: [[0, "var(--m-fundo-1)"], [0.5, "var(--m-fundo-2)"], [1, "var(--m-fundo-3)"]] },
  { id: "icone", eixo: [0.3, 0, 0.7, 1], paradas: [[0, "var(--m-luz)"], [0.45, "var(--m-claro)"], [1, "var(--m-medio)"]] },
  { id: "papel", eixo: [0.3, 0, 0.6, 1], paradas: [[0, "var(--m-luz)"], [0.5, "var(--m-claro)"], [1, "var(--m-medio)"]] },
  { id: "folha", eixo: [0, 0, 0.2, 1], paradas: [[0, "var(--m-luz)"], [0.5, "var(--m-claro)"], [1, "var(--m-medio)"]] },
  { id: "rolo", paradas: [[0, "var(--m-luz)"], [0.4, "var(--m-claro)"], [0.8, "var(--m-medio)"], [1, "var(--m-claro)"]] },
  { id: "dobra", eixo: [0, 0, 0.3, 1], paradas: [[0, "var(--m-claro)"], [1, "var(--m-medio)"]] },
  { id: "coluna", eixo: [0, 0, 1, 0], paradas: [[0, "var(--m-claro)"], [0.35, "var(--m-luz)"], [1, "var(--m-medio)"]] },
  { id: "taca", eixo: [0, 0, 1, 0], paradas: [[0, "var(--m-medio)"], [0.12, "var(--m-claro)"], [0.28, "var(--m-luz)"], [0.5, "var(--m-claro)"], [0.82, "var(--m-medio)"], [0.94, "var(--m-escuro)"], [1, "var(--m-claro)"]] },
  { id: "alca", paradas: [[0, "var(--m-luz)"], [1, "var(--m-medio)"]] },
  { id: "escudo", paradas: [[0, "var(--m-claro)"], [1, "var(--m-escuro)"]] },
  { id: "ladoE", paradas: [[0, "var(--m-claro)"], [0.6, "var(--m-medio)"], [1, "var(--m-escuro)"]] },
  { id: "ladoD", paradas: [[0, "var(--m-luz)"], [0.45, "var(--m-claro)"], [0.8, "var(--m-medio)"], [1, "var(--m-escuro)"]] },
  { id: "cilindro", eixo: [0.28, 0.3, 0.72, 0.74], paradas: [[0, "var(--m-claro)"], [0.28, "var(--m-luz)"], [0.62, "var(--m-medio)"], [0.85, "var(--m-claro)"], [1, "var(--m-luz)"]] },
  { id: "pena", eixo: [0.2, 0.1, 0.75, 0.8], paradas: [[0, "var(--m-luz)"], [0.45, "var(--m-luz)"], [0.62, "var(--m-medio)"], [1, "var(--m-claro)"]] },
  { id: "chama", paradas: [[0, "var(--m-chama-1)"], [0.45, "var(--m-chama-2)"], [1, "var(--m-chama-3)"]] },
  { id: "risco", eixo: [0, 0, 1, 0], paradas: [[0, "var(--m-chama-3)", 0], [0.35, "var(--m-chama-1)", 1], [0.6, "var(--m-chama-1)", 0.9], [1, "var(--m-chama-3)", 0]] },
];

export function Medalha({ id, nivel, pequena }: { id: IdBadge; nivel: NivelBadge; pequena?: boolean }) {
  const chave = useId().replace(/\W/g, "");
  // na pequena, sem sombra projetada: são cinco lado a lado, e ela não aparece
  const u: Url = (nome) => (pequena && (nome === "queda" || nome === "relevo") ? "none" : `url(#${chave}${nome})`);
  return (
    <svg className={styles.medalha} data-nivel={nivel} data-pequena={pequena || undefined} viewBox="0 0 640 640" aria-hidden>
      <defs>
        {DEGRADES.map((g) => {
          const [x1, y1, x2, y2] = g.eixo ?? [0, 0, 0, 1];
          return (
            <linearGradient key={g.id} id={chave + g.id} x1={x1} y1={y1} x2={x2} y2={y2}>
              {g.paradas.map(([onde, cor, op]) => (
                <stop key={onde} offset={onde} stopColor={cor} stopOpacity={op} />
              ))}
            </linearGradient>
          );
        })}
        <radialGradient id={`${chave}clarao`} cx="0.3" cy="0.16" r="0.62">
          <stop offset="0" stopColor="var(--m-luz)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--m-luz)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${chave}fundura`} cx="0.5" cy="0.53" r="0.53">
          <stop offset="0.86" stopColor="var(--m-sombra)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--m-sombra)" stopOpacity="0.46" />
        </radialGradient>
        <radialGradient id={`${chave}bola`} cx="0.36" cy="0.3" r="0.75">
          <stop offset="0" stopColor="var(--m-luz)" />
          <stop offset="0.5" stopColor="var(--m-claro)" />
          <stop offset="1" stopColor="var(--m-medio)" />
        </radialGradient>
        <radialGradient id={`${chave}brasa`}>
          <stop offset="0" stopColor="var(--m-brasa)" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="var(--m-brasa)" stopOpacity="0.6" />
          <stop offset="1" stopColor="var(--m-brasa)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${chave}halo`}>
          <stop offset="0.7" stopColor="var(--m-halo)" stopOpacity="0.55" />
          <stop offset="0.82" stopColor="var(--m-halo)" stopOpacity="0.24" />
          <stop offset="1" stopColor="var(--m-halo)" stopOpacity="0" />
        </radialGradient>
        {!pequena && (
          <>
            <filter id={`${chave}queda`} x="-0.1" y="-0.1" width="1.2" height="1.25">
              <feDropShadow dx="0" dy="12" stdDeviation="9" floodColor="var(--m-queda)" floodOpacity="0.55" />
            </filter>
            <filter id={`${chave}relevo`} x="-0.15" y="-0.15" width="1.3" height="1.4">
              <feDropShadow dx="0" dy="6" stdDeviation="4.5" floodColor="var(--m-sombra)" floodOpacity="0.75" />
            </filter>
          </>
        )}
      </defs>
      {!pequena && nivel > 0 && <circle cx={C} cy={C} r="352" fill={u("halo")} className={styles.halo} />}
      {FORMAS[id](u)}
      {ICONES[id](u)}
    </svg>
  );
}
