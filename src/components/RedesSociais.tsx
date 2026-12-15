// Os perfis do Grifo nas redes sociais: um selo na cor de cada rede, com o ícone em branco. Os ícones são os do painel
// de publicação (~/Projetos/Publicação/publico/js/util.js), para o site e o painel falarem a mesma língua visual.
import { REDES_SOCIAIS, type RedeSocial } from "@/config/site";
import styles from "./RedesSociais.module.css";

const ICONES: Record<RedeSocial, React.ReactNode> = {
  youtube: (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M10 15.5v-7l6 3.5z" />
    </svg>
  ),
  instagram: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.4V21z" />
    </svg>
  ),
  threads: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M17.6 8.3C16.7 5.6 14.7 4 12 4 7.6 4 5 7.2 5 12s2.6 8 7 8c3.3 0 5.6-1.8 6-4.6.4-3-2-4.7-5.4-4.7-2 0-3.3 1-3.3 2.4s1.2 2.4 2.8 2.3c2.2-.1 3.4-1.9 3.2-5.3" />
    </svg>
  ),
  bluesky: (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M6.3 4.6C8.6 6.3 11.1 9.9 12 11.8c.9-1.9 3.4-5.5 5.7-7.2 1.7-1.2 4.3-2.2 4.3.8 0 .6-.3 5-.5 5.7-.7 2.5-3.2 3.1-5.5 2.7 4 .7 5 3 2.8 5.2-4.2 4.3-6-1.1-6.5-2.5L12 16l-.3.5c-.5 1.4-2.3 6.8-6.5 2.5-2.2-2.2-1.2-4.5 2.8-5.2-2.3.4-4.8-.2-5.5-2.7-.2-.7-.5-5.1-.5-5.7 0-3 2.6-2 4.3-.8z" />
    </svg>
  ),
  tiktok: (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.2v12.4a2.6 2.6 0 1 1-1.8-2.5V9.6a5.8 5.8 0 1 0 5 5.8V9.1a7.4 7.4 0 0 0 4.3 1.4V7.3a4.3 4.3 0 0 1-3.2-1.5z" />
    </svg>
  ),
};

export function RedesSociais({ className }: { className?: string }) {
  return (
    <ul className={`${styles.redes} ${className ?? ""}`} aria-label="O Grifo nas redes sociais">
      {REDES_SOCIAIS.map((r) => (
        <li key={r.rede}>
          <a
            href={r.url}
            className={`${styles.selo} ${styles[r.rede]}`}
            target="_blank"
            rel="me noopener noreferrer"
            aria-label={`Grifo no ${r.nome}`}
            title={r.nome}
          >
            <span aria-hidden>{ICONES[r.rede]}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
