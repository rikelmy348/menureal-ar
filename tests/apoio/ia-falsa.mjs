/* Servidor que imita a OpenAI e a Anthropic. Só existe nos testes: o site nunca usa isto.
   O comportamento muda pelo campo `modo`; `pedidos` guarda o que o sistema mandou. */
import http from 'node:http';

const p = (foto, x1, y1, x2, y2, titulo, texto, extra = {}) => ({ foto, x1, y1, x2, y2, alvo_x: Math.round((x1 + x2) / 2), alvo_y: Math.round((y1 + y2) / 2), titulo, texto, categoria: 'detalhe', texto_lido_na_foto: '', certeza: 'alta', ...extra });
export function leituraDeExemplo(extra = {}) {
  return {
    produto: 'Cadeira de madeira', mesmo_produto: true, caixas_do_produto: [{ foto: 1, x1: 80, y1: 60, x2: 800, y2: 780 }],
    pontos: [
      p(1, 100, 100, 300, 260, 'Encosto ripado', 'Ripas verticais que deixam as costas ventiladas.', { categoria: 'estrutura' }),
      p(1, 600, 500, 760, 760, 'Pés inclinados', 'Os pés abrem para fora e firmam a base.', { categoria: 'estrutura' }),
      p(1, 380, 380, 640, 460, 'Assento', 'Superfície lisa com aparência de madeira.', { categoria: 'material', certeza: 'media' })
    ],
    categoria_da_loja: 'Cadeiras', descricao: 'Cadeira com encosto ripado e pés inclinados. Suporta 150 kg.',
    destaques: ['Encosto ripado', 'Pés inclinados', 'Garantia de 5 anos'],
    caracteristicas_visiveis: [{ nome: 'Cor', valor: 'Natural' }, { nome: 'Altura', valor: '90 cm' }],
    materiais_aparentes: [{ nome: 'Estrutura', valor: 'Aparência de madeira clara' }],
    preencher: [{ campo: 'medidas', nome: 'Altura do assento' }, { campo: 'materiais', nome: 'Tipo de madeira' }, { campo: 'specs', nome: 'Peso suportado' }],
    avisos: [], ...extra
  };
}

export async function iniciarIAFalsa() {
  const estado = { modo: 'normal', pedidos: [], leitura: leituraDeExemplo(), ponto: { titulo: 'Costura dupla', texto: 'Duas linhas de costura na borda.', categoria: 'acabamento', texto_lido_na_foto: '', da_para_ver: true }, atraso: 0, falhas: 0 };
  const servidor = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', (c) => { corpo += c; });
    req.on('end', async () => {
      const d = JSON.parse(corpo || '{}'), anthropic = req.url === '/v1/messages', esquema = anthropic ? d.output_config.format.schema : d.text.format.schema;
      estado.pedidos.push({ url: req.url, cabecalhos: req.headers, corpo: d, provedor: anthropic ? 'anthropic' : 'openai' });
      if (estado.atraso) await new Promise((r) => setTimeout(r, estado.atraso));
      const responder = (status, x) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)); };
      const erro = (status, tipo, mensagem) => responder(status, anthropic ? { type: 'error', error: { type: tipo, message: mensagem } } : { error: { code: tipo, message: mensagem } });
      let modo = estado.modo;
      if (modo === 'falha_uma_vez') modo = estado.falhas++ > 0 ? 'normal' : 'fora_do_ar';
      if (modo === 'so_openai_fora') modo = anthropic ? 'normal' : 'fora_do_ar';
      if (modo === 'fora_do_ar') return erro(anthropic ? 529 : 503, 'overloaded_error', 'Overloaded');
      if (modo === 'chave_invalida') return erro(401, 'authentication_error', 'invalid x-api-key');
      if (modo === 'chave_sem_workspace' && !req.headers['anthropic-workspace-id']) return erro(400, 'invalid_request_error', 'This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header with the ID of the workspace to use.');
      if (modo === 'workspace_errado' && req.headers['anthropic-workspace-id']) return erro(400, 'invalid_request_error', 'The anthropic-workspace-id header does not match the workspace of this API key.');
      if (modo === 'sem_saldo') return anthropic ? erro(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.') : erro(429, 'insufficient_quota', 'You exceeded your current quota');
      if (modo === 'recusa') return responder(200, anthropic ? { stop_reason: 'refusal', content: [], usage: { input_tokens: 900, output_tokens: 5 } } : { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'não' }] }], usage: { input_tokens: 900, output_tokens: 5 } });
      const q = esquema.properties;
      let t = JSON.stringify(q.pontos ? estado.leitura : q.forma ? { forma: 'circulo', cor: 'vermelho' } : q.destaques ? { descricao: 'Cadeira com encosto ripado.', destaques: ['Encosto ripado'], texto_lido_na_foto: '' } : estado.ponto);
      if (modo === 'json_quebrado') t = t.slice(0, 60);
      responder(200, anthropic
        ? { model: d.model, stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: t }], usage: { input_tokens: 3000, output_tokens: 1200 } }
        : { model: d.model, status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: t }] }], usage: { input_tokens: 3000, output_tokens: 1200 } });
    });
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  return { estado, url: 'http://127.0.0.1:' + servidor.address().port, parar: () => new Promise((r) => { servidor.closeAllConnections(); servidor.close(r); }) };
}
