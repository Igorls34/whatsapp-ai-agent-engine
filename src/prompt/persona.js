import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PATH = path.join(__dirname, 'persona.default.json');
const PERSONA_PATH = process.env.PERSONA_PATH || path.join(process.cwd(), 'data', 'persona.json');

const FALLBACK = {
  assistente: 'Assistente Virtual',
  negocio: 'o negócio',
  responsavel: 'o responsável',
  descricao: '',
  tom: 'Calma, acolhedora e amigável. Transmita confiança e paciência, nunca seja seco nem técnico demais.',
  emojis: true,
  saudacao: '',
  sempre: '',
  nunca: '',
  extra: '',
};

function lerJson(caminho) {
  try {
    const dados = JSON.parse(fs.readFileSync(caminho, 'utf8'));
    return dados && typeof dados === 'object' ? dados : null;
  } catch { return null; }
}

export function personaPadrao() { return { ...FALLBACK, ...(lerJson(DEFAULT_PATH) || {}) }; }

export function carregarPersona() {
  const base = personaPadrao();
  const override = lerJson(PERSONA_PATH);
  return override ? { ...base, ...override } : base;
}

export function comoLista(texto) {
  return String(texto || '')
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*]\s*/, ''))
    .filter(Boolean)
    .map((l) => `- ${l}`);
}
