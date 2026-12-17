import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_PERSONA_PATH = path.resolve(process.cwd(), 'src/prompt/persona.default.json');

export function carregarPersona() {
  try {
    const raw = fs.readFileSync(DEFAULT_PERSONA_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {
      nome: 'Igor',
      sobrenome: 'Laurindo',
      nomeCompleto: 'Igor Laurindo',
      nomeProfissional: 'Igor Dev',
      genero: 'masculino',
      area: 'Desenvolvimento de Software',
      atuacao: 'desenvolvedor de software',
      especialidades: ['desenvolvimento de software', 'sistemas', 'automações'],
      responsavel: 'o Igor',
      tom: 'profissional, acolhedor e objetivo',
      bio: ''
    };
  }
}
