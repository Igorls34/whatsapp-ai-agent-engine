import { buildSystemPrompt } from './prompt/systemPrompt.js';
import { carregarPersona } from './prompt/persona.js';
import { withToolProtocol, parseToolEnvelope, buildToolResultMessage, TOOL_BEGIN, TOOL_END } from './llm/toolProtocol.js';
import { createSummarizer } from './llm/summarizer.js';

const MAX_ROUNDS = 6;

export function buildServiceCatalog(servicos = [], responsavel = 'o responsável') {
  if (!servicos.length) {
    return '## Catálogo de Serviços\n(catálogo vazio — apresente ' + responsavel + ' sob demanda: desenvolvimento de software, sistemas e automações, mas SEM listar serviços específicos até ' + responsavel + ' preencher.)';
  }
  const linhas = [];
  const grupos = new Map();
  for (const s of servicos) {
    const chave = s.categoria || 'Outros serviços';
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(s);
  }
  for (const [categoria, itens] of grupos) {
    linhas.push(`### ${categoria}`);
    for (const s of itens) linhas.push(`- ${s.nome}${s.descricao ? `: ${s.descricao}` : ''}`);
  }
  return `## Catálogo de Serviços\n${linhas.join('\n')}`;
}

export function buildImageCatalog(imagens = []) {
  if (!imagens.length) return '';
  const linhas = imagens.map((img) => `- ${img.apelido}${img.descricao ? ` — ${img.descricao}` : ''}`).join('\n');
  return `## Imagens disponíveis para enviar ao cliente\n${linhas}`;
}

/**
 * Engine do agente (stateless quanto a DB/WhatsApp).
 * - Se `executor` for fornecido (modo embutido), executa tools localmente.
 * - Se não, retorna marcadores para o backend executar (modo remoto puro), mas
 *   para compatibilidade o endpoint /v1/respond aceita `toolExecutor` via callback HTTP
 *   não implementado aqui: neste serviço o padrão é o BACKEND orquestrar o loop.
 */
export function createAgentEngine({ adapter }) {
  const summarizer = createSummarizer({ adapter });

  async function respond({ telefone, resumo, mensagem, servicos = [], imagens = [], canal = 'whatsapp', persona: personaOverride, history = [] }) {
    const persona = personaOverride || carregarPersona();
    const baseSystem = withToolProtocol(buildSystemPrompt({ canal, persona }));
    const catalogo = buildServiceCatalog(servicos, persona.responsavel);
    const imagensDisponiveis = buildImageCatalog(imagens);
    const extras = [catalogo, imagensDisponiveis].filter(Boolean).join('\n\n');
    const system = resumo
      ? `${baseSystem}\n\n# Contexto persistente do cliente\n${resumo}\n\n${extras}`
      : `${baseSystem}\n\n${extras}`;

    // Um turno simples (sem execução de tool aqui): devolve texto OU tool_call para o backend executar.
    // O backend faz o loop chamando /v1/respond novamente com `toolResult`.
    const turno = typeof mensagem === 'string' ? mensagem : JSON.stringify(mensagem);
    const reply = await adapter.runTurn({ sessionKey: telefone, system, text: turno });
    if (!reply || !reply.trim()) {
      return { type: 'text', text: `Estou sem resposta no momento. Quer que eu chame ${persona.responsavel} pra te atender?` };
    }
    const call = parseToolEnvelope(reply);
    if (!call) {
      if (reply.includes(TOOL_BEGIN) || reply.includes(TOOL_END)) {
        return { type: 'text', text: `Estou com instabilidade agora. Quer que eu chame ${persona.responsavel} pra te atender?` };
      }
      return { type: 'text', text: reply };
    }
    return { type: 'tool_call', name: call.name, arguments: call.arguments || {} };
  }

  async function summarize({ telefone, resumoAnterior, historico }) {
    const resumo = await summarizer.summarize({ telefone, resumoAnterior, historico });
    return resumo;
  }

  return { respond, summarize };
}
