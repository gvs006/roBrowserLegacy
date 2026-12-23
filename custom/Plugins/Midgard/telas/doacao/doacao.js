import { criarJanela, elemento, botao } from '../../ui/janela.js';
import { lerPedidos, mensagem, numero, linkPermitido, desenharQR } from './pix.js';
import css from './doacao.css?raw';

const ESTADO = 1,
	CRIAR = 2,
	PEDIDO = 3,
	MEUS = 4,
	CANCELAR = 5;
const situacoes = [
	'Gerando o Pix',
	'Aguardando pagamento',
	'Pago',
	'Expirado',
	'Cancelado',
	'Não gerado',
	'Estornado',
	'Em contestação',
	'Arrependido (devolvido)'
];
const reais = n => 'R$ ' + numero(n) + ',00';
const credito = (tipo, n) => numero(n) + (tipo ? ' moedas RMT' : ' cash');
const dois = n => String(n).padStart(2, '0');
function data(segundos) {
	const d = new Date(segundos * 1000);
	return dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + ' ' + dois(d.getHours()) + ':' + dois(d.getMinutes());
}
function situacao(pai, p, curta = false) {
	const abreviado = ['Gerando', 'Aguardando'][p.status] ?? (p.status === 8 ? 'Arrependido' : null);
	const texto = (curta && abreviado) || situacoes[p.status] || situacoes[5];
	elemento(pai, 'strong', texto).style.color = ['#6e6e6e', '#0055ff', '#008c28'][p.status] ?? '#c81e1e';
}

export function registrarDoacao(canal) {
	const janela = criarJanela(canal, 'MidgardDoacao', 'Doação', css);
	let v,
		pedido,
		anteriores,
		historico,
		confirmar,
		cancelar,
		tipo,
		valor,
		codigo,
		ultimo,
		ocupado,
		tentativas,
		timer,
		contador,
		copia;
	const disponivel = k => v[k] === 1 || (v[k] === 2 && canal.ehStaff());
	const minimo = () => Math.max(1, v[2]);
	const maximo = () => Math.max(minimo(), v[tipo ? 14 : 3]);
	const promocao = () => Math.min(100, Math.max(0, v[15]));
	const inicial = () => String(Math.min(maximo(), Math.max(10, minimo())));
	function espera(sim) {
		ocupado = sim;
		janela.esperar(sim);
	}
	function enviar(id, ints = [], textos = []) {
		espera(true);
		const resultado = canal.enviarAcao(id, ints, textos);
		if (resultado?.erro) {
			espera(false);
			janela.status(resultado.erro);
			return false;
		}
		return true;
	}
	function repetirEstado() {
		clearTimeout(timer);
		if (v) return;
		if (tentativas >= 3) {
			janela.status('Sem resposta do servidor. Feche e abra de novo.');
			return;
		}
		timer = setTimeout(() => {
			if (ocupado) return repetirEstado();
			tentativas++;
			enviar(ESTADO);
		}, 2000);
	}
	function limpar() {
		clearTimeout(timer);
		clearTimeout(copia);
		clearInterval(contador);
	}
	function abrir() {
		limpar();
		v = pedido = anteriores = cancelar = ultimo = valor = null;
		historico = confirmar = ocupado = false;
		tipo = tentativas = 0;
		codigo = '';
		janela.abrir();
		janela.status('');
		render();
		janela.centralizar();
		enviar(ESTADO);
	}
	function aoValores({ valores }) {
		espera(false);
		const novos = Object.fromEntries(valores);
		if (!Array.from({ length: 16 }, (_, i) => i + 1).every(k => Object.hasOwn(novos, k))) {
			janela.status('Dados incompletos.');
			repetirEstado();
			return;
		}
		clearTimeout(timer);
		v = novos;
		if (tipo && !disponivel(11)) {
			tipo = 0;
			confirmar = false;
		}
		valor ??= inicial();
		render();
	}
	function aoResposta(p) {
		espera(false);
		janela.status(mensagem(p));
		if (p.status === 1) clearTimeout(timer);
		if (!v && (p.status === 0 || (p.local && p.texto === 'Sem resposta do servidor.'))) repetirEstado();
		if (p.status === 0 || (p.status >= 41 && p.status <= 44)) {
			if (p.status === 0) {
				confirmar = false;
				cancelar = null;
				render();
			}
			enviar(MEUS);
		}
	}
	function aoLista({ lista, pedidos, registros }) {
		espera(false);
		if (lista === 4) {
			if (ultimo && ultimo.length === registros.length && ultimo.every((b, i) => b === registros[i])) return;
			ultimo = registros.slice();
			if (pedidos[0].status !== pedido?.status || pedidos[0].qr !== pedido?.qr) janela.status('');
			pedido = { ...pedidos[0], fim: Date.now() + pedidos[0].segundos * 1000 };
			cancelar = null;
			historico = confirmar = false;
			render();
		} else if (lista === 5) {
			anteriores = pedidos;
			if (historico) render();
		}
		if (!v) repetirEstado();
	}
	const lerLista = (p, r) => ({ pedidos: lerPedidos(p, r) });
	canal.registrarTela('doacao', {
		leitoresDeLista: { 4: lerLista, 5: lerLista },
		renova: true,
		acoesDeLeitura: [ESTADO, PEDIDO, MEUS],
		abrir,
		fechar() {
			limpar();
			janela.remover();
		},
		aoEspera: espera,
		aceitaLista: p => Array.isArray(p.pedidos),
		aoValores,
		aoResposta,
		aoLista
	});

	function render() {
		clearInterval(contador);
		const m = janela.conteudo,
			f = janela.rodape;
		m.replaceChildren();
		f.replaceChildren();
		if (!v) elemento(m, 'div', 'Carregando...');
		else if (!disponivel(10)) elemento(m, 'b', 'Doações fechadas');
		else {
			elemento(m, 'b', 'Seu cash: ' + numero(v[6]) + ' · Pedidos em aberto: ' + v[4] + ' de ' + v[5]);
			if (disponivel(11))
				elemento(
					m,
					'div',
					'Moedas RMT: ' +
						numero(v[7]) +
						' compradas · ' +
						numero(v[8]) +
						' ganhas · ' +
						numero(v[9]) +
						' para saque',
					v[7] < 0 || v[8] < 0 ? 'negativo' : ''
				);
			const abas = elemento(m, 'nav', null, 'linha');
			for (const [i, nome] of ['Doar', 'Meus pedidos'].entries()) {
				botao(abas, nome, () => {
					historico = !!i;
					cancelar = null;
					confirmar = false;
					janela.status('');
					render();
					if (i) enviar(MEUS);
				}).setAttribute('aria-pressed', String(historico === !!i));
			}
			if (cancelar) {
				elemento(m, 'b', 'Cancelar o pedido ' + cancelar.codigo + '?');
				botao(f, 'Voltar', () => {
					cancelar = null;
					render();
				});
				botao(f, 'Confirmar cancelamento', () => enviar(CANCELAR, [cancelar.id]));
			} else if (historico) meus(m, f);
			else if (pedido) cartao(m, f, pedido);
			else if (v[13]) elemento(m, 'b', 'Doações suspensas');
			else formulario(m, f);
		}
		janela.esperar(ocupado);
		janela.ajustar();
	}

	function erro() {
		if (!/^[0-9]+$/.test(valor) || Number(valor) < minimo() || Number(valor) > maximo())
			return 'Informe um valor inteiro entre ' + minimo() + ' e ' + maximo() + ' reais.';
		if (!tipo && codigo && !/^[A-Za-z0-9]{3,16}$/.test(codigo)) return mensagem({ status: 34 });
		if (v[5] > 0 && v[4] >= v[5]) return 'Você já tem ' + v[4] + ' pedidos em aberto. Pague ou cancele um antes.';
	}
	function previa() {
		if (!/^[0-9]+$/.test(valor) || +valor < minimo() || +valor > maximo()) return '—';
		if (tipo) return credito(tipo, +valor);
		const base = Number(valor) * Math.max(1, v[1]),
			bonus = Math.floor((base * promocao()) / 100);
		return (
			credito(tipo, base + bonus) +
			(promocao() ? ' (' + numero(base) + ' + ' + numero(bonus) + ' da promoção)' : '')
		);
	}
	function formulario(m, f) {
		if (promocao()) {
			const d = new Date((v[16] - 1 - 10800) * 1000);
			const fim = v[16] ? ' até ' + dois(d.getUTCDate()) + '/' + dois(d.getUTCMonth() + 1) : '';
			elemento(
				m,
				'b',
				tipo
					? 'Promoção: os +' + promocao() + '% de cash não valem na moeda RMT.'
					: 'Promoção: +' + promocao() + '% de cash em toda doação' + fim + '.',
				'promo'
			);
		}
		if (confirmar) {
			elemento(m, 'b', 'Confira o pedido');
			elemento(m, 'div', reais(+valor) + ' = ' + previa());
			if (!tipo && codigo) elemento(m, 'div', 'Código de streamer: ' + codigo);
			elemento(m, 'div', 'Validade do Pix: ' + Math.max(1, v[12]) + ' minutos');
			botao(f, 'Voltar', () => {
				confirmar = false;
				render();
			});
			botao(f, 'Gerar Pix', () => {
				if (erro()) return janela.status(erro());
				enviar(CRIAR, [tipo, +valor], !tipo && codigo ? [codigo] : []);
			});
			return;
		}
		const tipos = elemento(m, 'div', 'Comprar: ', 'linha');
		if (disponivel(11)) {
			for (const [i, nome] of ['Cash', 'Moeda RMT'].entries()) {
				botao(tipos, nome, () => {
					tipo = i;
					valor = inicial();
					render();
				}).setAttribute('aria-pressed', String(tipo === i));
			}
		} else elemento(tipos, 'b', 'Cash');
		elemento(
			m,
			'div',
			'R$ 1,00 = ' +
				credito(tipo, tipo ? 1 : Math.max(1, v[1])) +
				' · Mínimo ' +
				reais(minimo()) +
				' · Máximo ' +
				reais(maximo())
		);
		const entrada = elemento(elemento(m, 'label', 'Valor (R$) ', 'linha'), 'input');
		entrada.inputMode = 'numeric';
		entrada.value = valor;
		const opcoes = elemento(m, 'div', null, 'linha');
		for (const n of [10, 25, 50, 100])
			if (n >= minimo() && n <= maximo())
				botao(opcoes, 'R$ ' + n, () => {
					entrada.value = n;
					entrada.oninput();
				});
		const resultado = elemento(m, 'b', 'Você recebe: ' + previa());
		entrada.oninput = () => {
			valor = entrada.value;
			resultado.textContent = 'Você recebe: ' + previa();
		};
		if (!tipo) {
			const campo = elemento(elemento(m, 'label', 'Código de streamer (opcional) ', 'linha'), 'input');
			campo.maxLength = 16;
			campo.value = codigo;
			campo.oninput = () => {
				codigo = campo.value;
			};
		}
		botao(f, 'Continuar', () => {
			if (erro()) return janela.status(erro());
			janela.status('');
			confirmar = true;
			render();
		});
	}

	function pedirCancelamento(p) {
		if (p.status > 1) return janela.status(mensagem({ status: 37 }));
		cancelar = p;
		render();
	}
	function meus(m, f) {
		if (!anteriores) elemento(m, 'div', 'Carregando...');
		else if (!anteriores.length) elemento(m, 'div', 'Nenhum pedido.');
		else {
			const tabela = elemento(elemento(m, 'div', null, 'tabela'), 'table');
			const titulos = elemento(tabela, 'tr');
			for (const titulo of ['Pedido', 'Valor', 'Recebe', 'Situação', 'Data', 'Ações'])
				elemento(titulos, 'th', titulo);
			for (const p of anteriores) {
				const linha = elemento(tabela, 'tr');
				for (const t of [p.codigo, reais(p.valor), credito(p.tipo, p.recebe)]) elemento(linha, 'td', t);
				situacao(elemento(linha, 'td'), p, true);
				elemento(linha, 'td', data(p.criado));
				const acoes = elemento(linha, 'td');
				botao(acoes, 'Ver', () => {
					ultimo = null;
					enviar(PEDIDO, [p.id]);
				});
				botao(acoes, 'Cancelar pedido', () => pedirCancelamento(p));
			}
		}
		botao(f, 'Atualizar', () => {
			if (enviar(ESTADO)) enviar(MEUS);
		});
	}
	function cartao(m, f, p) {
		const cab = elemento(m, 'div', 'Pedido ' + p.codigo + ' · ');
		situacao(cab, p);
		elemento(
			m,
			'b',
			reais(p.valor) + ' = ' + credito(p.tipo, p.recebe) + (p.bonus ? ' + ' + numero(p.bonus) + ' de bônus' : '')
		);
		if (p.status <= 1) {
			if (!p.status) elemento(m, 'div', 'Gerando o Pix no Mercado Pago...');
			else pagamento(m, p);
			botao(f, 'Cancelar pedido', () => pedirCancelamento(p));
		} else {
			if (p.status === 2)
				elemento(
					m,
					'div',
					'Pagamento confirmado! ' +
						credito(p.tipo, p.recebe + p.bonus) +
						(p.tipo ? ' no seu saldo.' : '. O cash entra em segundos.')
				);
			else if (p.status <= 5) elemento(m, 'div', mensagem({ status: { 3: 42, 4: 43, 5: 44 }[p.status] }));
			botao(f, 'Novo pedido', () => {
				pedido = ultimo = v = valor = null;
				codigo = '';
				tipo = tentativas = 0;
				janela.status('');
				render();
				enviar(ESTADO);
			});
		}
	}
	function pagamento(m, p) {
		const prazo = elemento(m, 'b');
		const painel = elemento(m, 'div', null, 'pix');
		const canvas = elemento(painel, 'canvas');
		canvas.setAttribute('aria-label', 'QR Code Pix');
		if (!desenharQR(canvas, p.qr)) {
			canvas.remove();
			elemento(painel, 'div', 'O QR não veio; use o código ao lado.');
		}
		const opcoes = elemento(painel, 'div', null, 'copiar');
		if (p.qr) {
			elemento(opcoes, 'div', 'Escaneie o QR no app do seu banco ou copie o código Pix:');
			const campo = elemento(opcoes, 'input');
			campo.readOnly = true;
			campo.value = p.qr;
			campo.setAttribute('aria-label', 'Pix Copia e Cola');
			const aviso = elemento(opcoes, 'span');
			const copiar = botao(opcoes, 'Copiar código Pix', async () => {
				try {
					await navigator.clipboard.writeText(p.qr);
					if (!aviso.isConnected) return;
					aviso.textContent = 'Código copiado!';
					clearTimeout(copia);
					copia = setTimeout(() => (aviso.textContent = ''), 2500);
				} catch {
					campo.focus();
					campo.select();
					aviso.textContent = 'Código selecionado. Use a opção Copiar do aparelho ou Ctrl+C.';
				}
			});
			copiar.classList.add('principal');
			copiar.dataset.local = '';
		}
		if (linkPermitido(p.url)) {
			const link = botao(opcoes, 'Abrir no Mercado Pago', () => {
				if (linkPermitido(p.url)) window.open(p.url, '_blank', 'noopener,noreferrer');
			});
			link.title = 'Abre o pagamento no navegador (www.mercadopago.com.br).';
			link.dataset.local = '';
		}
		function contar() {
			const s = Math.ceil((p.fim - Date.now()) / 1000);
			prazo.textContent = s > 0 ? 'Expira em ' + Math.floor(s / 60) + ':' + dois(s % 60) : 'O prazo acabou.';
			if (s <= 0) {
				painel.remove();
				clearInterval(contador);
			}
		}
		contador = setInterval(contar, 1000);
		contar();
	}
}
