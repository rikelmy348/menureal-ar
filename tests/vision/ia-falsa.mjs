/* Servidor que imita a OpenAI e a Anthropic. Só existe nos testes: o site nunca usa isto.
   O comportamento muda pelo campo `modo`; `pedidos` guarda o que o sistema mandou. */
import http from 'node:http';

export function analiseDeExemplo(extra = {}) {
  return {
    foto: { analisavel: true, qualidade: 'boa', problemas: [], dica: '' },
    elementos: [
      { nome: 'Garrafas de suco', detalhe: 'Fileira na frente', quantidade: 6, confianca: 'alta', caixa: { x1: 80, y1: 120, x2: 400, y2: 480 } },
      { nome: 'Latas', detalhe: 'Ao fundo, parcialmente encobertas', quantidade: 4, confianca: 'media', caixa: { x1: 420, y1: 130, x2: 700, y2: 470 } }
    ],
    caracteristicas: [
      { rotulo: 'Níveis visíveis', valor: '3', fonte: 'visivel', confianca: 'alta' },
      { rotulo: 'Material', valor: 'parece metal', fonte: 'estimativa', confianca: 'media' }
    ],
    observacoes: [
      { tipo: 'exposicao', titulo: 'Rótulos de frente', visto: 'Os rótulos estão virados para a frente.', significado: '', prioridade: 'baixa', confianca: 'alta', caixa: { x1: 0, y1: 0, x2: 0, y2: 0 } },
      { tipo: 'espaco_vazio', titulo: 'Vão no segundo nível', visto: 'Há um trecho sem produto no segundo nível.', significado: 'Pode faltar reposição.', prioridade: 'alta', confianca: 'alta', caixa: { x1: 400, y1: 300, x2: 640, y2: 450 } }
    ],
    perguntas: [{ pergunta: 'Este vão é proposital?', motivo: 'Muda a lista de reposição.' }],
    limites: ['Não dá para saber o estoque atrás da primeira fileira.'],
    acoes: [{ acao: 'Conferir o segundo nível', motivo: 'Há um possível espaço vazio.', prioridade: 'alta' }],
    prateleira: { ocupacao: 'quase_cheia', niveis: [{ nivel: 'De cima', situacao: 'Cheio' }], reposicao: [{ item: 'Suco', motivo: 'Vão visível' }] },
    comercial: { nome_sugerido: 'Suco', categoria: 'Bebidas', descricao_curta: 'Suco em garrafa.', descricao_completa: 'Suco em garrafa.', pontos_fortes: ['Rótulo legível'], palavras_chave: ['suco'] },
    inspecao: { equipamento: 'Bomba', estado_aparente: 'atencao', partes_visiveis: ['Corpo'], partes_nao_visiveis: ['Base'], pontos_para_inspecao: [{ ponto: 'Vedação', conferir: 'Umidade', quem: 'Mecânico' }] },
    ambiente: { tipo_de_ambiente: 'Cozinha', organizacao: 'parcial', sugestoes: [{ sugestao: 'Guardar caixas', beneficio: 'Libera a passagem', esforco: 'baixo' }] },
    titulo: 'Prateleira de bebidas', resumo: 'Prateleira quase cheia, com um possível vão no segundo nível.',
    ...extra
  };
}

export async function iniciarIAFalsa() {
  const estado = { modo: 'normal', pedidos: [], analise: analiseDeExemplo(), escolha: 'stock', atraso: 0, falhas: 0 };
  const servidor = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', (c) => { corpo += c; });
    req.on('end', async () => {
      const d = JSON.parse(corpo || '{}');
      const anthropic = req.url === '/v1/messages';
      const esquema = anthropic ? d.output_config.format.schema : d.text.format.schema;
      estado.pedidos.push({ url: req.url, cabecalhos: req.headers, corpo: d, provedor: anthropic ? 'anthropic' : 'openai' });
      if (estado.atraso) await new Promise((r) => setTimeout(r, estado.atraso));
      const responder = (status, x) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)); };
      const erro = (status, tipo, mensagem) => responder(status, anthropic ? { type: 'error', error: { type: tipo, message: mensagem } } : { error: { code: tipo, message: mensagem } });
      let modo = estado.modo;
      if (modo === 'falha_uma_vez') { if (estado.falhas++ > 0) modo = 'normal'; else modo = 'fora_do_ar'; }
      if (modo === 'so_anthropic_fora' && !anthropic) modo = 'normal';
      if (modo === 'so_anthropic_fora' || modo === 'fora_do_ar') return erro(anthropic ? 529 : 503, 'overloaded_error', 'Overloaded');
      if (modo === 'chave_invalida') return erro(401, 'authentication_error', 'invalid x-api-key');
      if (modo === 'sem_permissao') return erro(403, 'permission_error', 'Your API key does not have permission');
      if (modo === 'sem_saldo') return anthropic ? erro(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.') : erro(429, 'insufficient_quota', 'You exceeded your current quota');
      if (modo === 'modelo_inexistente') return erro(404, 'not_found_error', 'model: xyz');
      if (modo === 'sem_effort' && d.output_config && d.output_config.effort) return erro(400, 'invalid_request_error', 'output_config.effort: not supported on this model');
      if (modo === 'recusa') return responder(200, anthropic ? { stop_reason: 'refusal', content: [], usage: { input_tokens: 900, output_tokens: 5 } }
        : { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'não' }] }], usage: { input_tokens: 900, output_tokens: 5 } });
      let saida;
      if (esquema.properties.modulo) saida = { modulo: estado.escolha, motivo: 'Vários produtos numa prateleira' };
      else if (esquema.properties.forma) saida = { forma: 'circulo', cor: 'vermelho' };
      else saida = Object.fromEntries(Object.keys(esquema.properties).filter((k) => estado.analise[k] !== undefined).map((k) => [k, estado.analise[k]]));
      let t = JSON.stringify(saida);
      if (modo === 'json_quebrado' && !esquema.properties.modulo) t = t.slice(0, 200);
      if (modo === 'cortada') return responder(200, anthropic ? { stop_reason: 'max_tokens', content: [{ type: 'text', text: t.slice(0, 99) }], usage: { input_tokens: 1000, output_tokens: 16000 } }
        : { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [], usage: { input_tokens: 1000, output_tokens: 16000 } });
      responder(200, anthropic
        ? { model: d.model, stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: t }], usage: { input_tokens: 3000, output_tokens: 1200 } }
        : { model: d.model, status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: t }] }], usage: { input_tokens: 3000, output_tokens: 1200 } });
    });
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  return { estado, url: 'http://127.0.0.1:' + servidor.address().port, parar: () => new Promise((r) => { servidor.closeAllConnections(); servidor.close(r); }) };
}
