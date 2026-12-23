import { criarJanela, elemento, botao } from '../../ui/janela.js';
import { lerItens, numero, dinheiro, prazo, calcular } from './dados.js';
import { mostrarItem, confere } from './item.js';
import { mensagem } from './mensagem.js';
import css from './leilao.css?raw';

const BUSCAR = 1,
	MEUS = 2,
	MOCHILA = 3,
	ANUNCIAR = 4,
	COMPRAR = 5,
	CANCELAR = 6,
	ESTADO = 7;
const situacoes = [
	'aguardando confirmação',
	'à venda',
	'vendido (entrega em curso)',
	'vencido (devolução em curso)',
	'cancelado (devolução em curso)',
	'devolvido',
	'entregue'
];
const negativo = 'Seu saldo RMT está negativo: fale com a equipe no Discord.';
const linha = p => elemento(p, 'div', null, 'linha');
function escolha(p, titulo, nomes, valor, mudar) {
	const s = elemento(p, 'select');
	s.setAttribute('aria-label', titulo);
	nomes.forEach(t => elemento(s, 'option', t));
	s.selectedIndex = valor;
	s.onchange = () => mudar(s.selectedIndex);
}
function campo(p, titulo, valor, mudar) {
	const el = elemento(elemento(p, 'label', titulo + ' '), 'input');
	el.value = valor;
	el.oninput = () => mudar(el.value);
	return el;
}
export function registrarLeiloes(canal) {
	registrar(canal, 'leilao', false);
	registrar(canal, 'mercado_rmt', true);
}
function registrar(canal, nome, rmt) {
	const j = criarJanela(canal, rmt ? 'MidgardRMT' : 'MidgardLeilao', rmt ? 'Mercado RMT' : 'Leilão', css);
	let v, aba, paginas, selecao, confirmando, filtro, rascunho, moeda, qtd, unidade, ocupado, timer, tentativas;
	const uso = () => v[rmt ? 22 : 3],
		limite = () => v[rmt ? 23 : 4];
	const devedor = () => v[15] < 0 || v[16] < 0;
	const pagina = id => paginas[id]?.pagina ?? 0;
	const taxaCompra = i => Math.ceil((i.preco * v[19]) / 100);
	const duracao = () => (v[9] % 1440 ? v[9] + ' min' : v[9] / 1440 + ' dias');
	function espera(sim) {
		ocupado = sim;
		j.esperar(sim);
		for (const el of j.conteudo.querySelectorAll('select,input')) el.disabled = sim;
	}
	function enviar(id, ints = [], textos = []) {
		const resultado = canal.enviarAcao(id, ints, textos);
		if (resultado?.erro) {
			j.status(resultado.erro);
			return false;
		}
		return true;
	}
	function buscar(p = pagina(BUSCAR), f = filtro) {
		if (enviar(BUSCAR, [p, f.moeda, f.ordem], f.texto ? [f.texto] : [])) filtro = { ...f };
	}
	function atualizar() {
		if (aba === BUSCAR) buscar();
		else if (aba === MOCHILA) enviar(MOCHILA, [pagina(aba)]);
		else enviar(MEUS);
	}
	function repetir() {
		clearTimeout(timer);
		if (v) return;
		if (tentativas >= 3) {
			j.status('Sem resposta do servidor. Feche e abra de novo.');
			return;
		}
		timer = setTimeout(() => {
			if (ocupado) return repetir();
			tentativas++;
			j.status('');
			// Um timeout limpa a fila do canal, inclusive a primeira busca.
			if (enviar(ESTADO) && !paginas[BUSCAR]) buscar();
		}, 2000);
	}
	function abrir() {
		v = selecao = null;
		aba = BUSCAR;
		paginas = {};
		confirmando = ocupado = false;
		tentativas = 0;
		filtro = { moeda: rmt ? 2 : -1, ordem: 0, texto: '' };
		rascunho = { ...filtro };
		moeda = rmt ? 2 : 0;
		unidade = rmt ? '50' : '100000';
		qtd = '1';
		j.abrir();
		j.status('');
		render();
		j.centralizar();
		if (enviar(ESTADO)) buscar();
	}
	canal.registrarTela(nome, {
		abrir,
		renova: true,
		acoesDeLeitura: [BUSCAR, MEUS, MOCHILA, ESTADO],
		leitoresDeLista: { 1: lerItens, 2: lerItens, 3: lerItens },
		aceitaLista: p => Array.isArray(p.itens) && p.itens.every(i => p.lista === MOCHILA || (i.moeda === 2) === rmt),
		// A atualização espontânea dos anúncios não responde a uma compra.
		liberaEspera: (p, id) => p.status !== undefined || (p.valores ? id === ESTADO : p.lista === id),
		aoEspera: espera,
		fechar() {
			clearTimeout(timer);
			j.remover();
		},
		aoValores({ valores }) {
			const novos = Object.fromEntries(valores);
			if (!Array.from({ length: rmt ? 24 : 14 }, (_, k) => k + 1).every(k => Object.hasOwn(novos, k))) {
				j.status('Dados incompletos.');
				repetir();
				return;
			}
			clearTimeout(timer);
			v = novos;
			render();
		},
		aoLista(p) {
			paginas[p.lista] = p;
			if (p.lista === aba) {
				selecao = null;
				confirmando = false;
				render();
			}
			if (!v) repetir();
		},
		aoResposta(p) {
			j.status(mensagem(p));
			confirmando = false;
			if (p.status === 1 && !p.local) clearTimeout(timer);
			if (!v && p.local && p.texto === 'Sem resposta do servidor.') repetir();
			if (p.status === 18 || p.status === 19 || (!p.status && p.acao === COMPRAR)) {
				selecao = null;
				paginas[BUSCAR] = { pagina: pagina(BUSCAR), paginas: paginas[BUSCAR]?.paginas ?? 1 };
				buscar();
			}
			if (!p.status && p.acao === ANUNCIAR) {
				selecao = null;
				paginas[MOCHILA] = { pagina: pagina(MOCHILA), paginas: paginas[MOCHILA]?.paginas ?? 1 };
				enviar(MOCHILA, [pagina(MOCHILA)]);
			}
			if (!p.status && p.acao === CANCELAR) {
				selecao = null;
				delete paginas[MEUS];
			}
			render();
		}
	});

	function carteira(m) {
		const c = elemento(m, 'div', null, 'carteira');
		const anuncios = ' · Anúncios ' + uso() + ' de ' + limite();
		if (!rmt) {
			elemento(c, 'b', dinheiro(v[1], 0) + ' · ' + dinheiro(v[2], 1) + anuncios);
			return;
		}
		const pendente = devedor() ? 0 : v[16] - v[17];
		if (devedor()) c.classList.add('negativo');
		elemento(c, 'b', dinheiro(v[15] + v[16] - pendente, 2) + ' (' + numero(pendente) + ' PENDENTE)' + anuncios);
		elemento(
			c,
			'div',
			numero(v[15]) + ' compradas · ' + numero(v[16]) + ' ganhas · ' + numero(v[17]) + ' sacáveis'
		);
		elemento(
			c,
			'div',
			'O comprador paga ' + v[19] + '% de taxa. O vendedor recebe o total e pode sacar após ' + v[24] + ' dias.'
		);
		if (devedor()) elemento(c, 'strong', negativo);
	}
	function pesquisa(m) {
		const a = linha(m);
		function nova() {
			if (ocupado) return;
			j.status('');
			buscar(0, rascunho);
		}
		const el = campo(a, 'Nome ou ID', rascunho.texto, t => (rascunho.texto = t.slice(0, 47)));
		el.maxLength = 47;
		el.onkeydown = e => {
			if (e.key === 'Enter' && !e.isComposing) nova();
		};
		if (!rmt)
			escolha(a, 'Moeda', ['Todas', 'Zeny', 'Cash'], rascunho.moeda + 1, k => {
				rascunho.moeda = k - 1;
				nova();
			});
		escolha(a, 'Ordem', ['Mais recentes', 'Menor preço', 'Maior preço', 'Termina antes'], rascunho.ordem, k => {
			rascunho.ordem = k;
			nova();
		});
		botao(a, 'Buscar', nova);
	}
	function lote(p, i, selecionavel) {
		const b = elemento(p, selecionavel ? 'button' : 'div', null, 'lote');
		const titulo = mostrarItem(b, i, j.status);
		if (selecionavel) {
			b.setAttribute('aria-pressed', String(i === selecao));
			b.onclick = () => {
				selecao = i;
				j.status('');
				if (aba === MOCHILA) qtd = String(i.count);
				const y = p.scrollTop;
				render();
				j.conteudo.querySelector('.lotes').scrollTop = y;
			};
		}
		if (aba === MOCHILA) {
			elemento(titulo, 'span', 'Disponível: ' + numero(i.count));
			return;
		}
		const fim = 'termina em ' + prazo(i.segundos);
		elemento(
			titulo,
			'span',
			aba === BUSCAR
				? i.vendedor + ' · ' + fim
				: '#' + i.id + ' · ' + (situacoes[i.status] ?? '?') + (i.status === 1 ? ', ' + fim : '')
		);
		const preco = elemento(b, 'span', null, rmt ? 'preco rmt' : 'preco');
		elemento(
			preco,
			'strong',
			(i.preco % i.count ? '≈ ' : '') + dinheiro(Math.round(i.preco / i.count), i.moeda) + ' / un.'
		);
		elemento(
			preco,
			'span',
			i.count === 1 ? '1 unidade' : numero(i.count) + ' un. · total ' + dinheiro(i.preco, i.moeda)
		);
	}
	function lista(m) {
		const p = paginas[aba];
		const caixa = elemento(m, 'div', null, 'lotes');
		if (!p?.itens) elemento(caixa, 'div', 'Aguardando lista…');
		else if (!p.itens.length) elemento(caixa, 'div', aba === MOCHILA ? 'Nenhum item vendável.' : 'Nenhum anúncio.');
		else for (const i of p.itens) lote(caixa, i, true);
		if (!p || aba === MEUS) return;
		const a = linha(m);
		function ir(n) {
			j.status('');
			if (aba === BUSCAR) {
				rascunho = { ...filtro };
				buscar(n);
			} else enviar(MOCHILA, [n]);
		}
		if (p.pagina > 0) botao(a, '<', () => ir(p.pagina - 1));
		elemento(a, 'span', 'Página ' + (p.pagina + 1) + ' de ' + p.paginas);
		if (p.pagina + 1 < p.paginas && p.pagina < (aba === BUSCAR ? 9999 : 99)) botao(a, '>', () => ir(p.pagina + 1));
	}
	function venda() {
		if (!/^\d+$/.test(qtd) || +qtd < 1 || +qtd > selecao.count)
			return { erro: 'Informe uma quantidade entre 1 e ' + selecao.count + '.' };
		return calcular(v, moeda, +qtd, /^\d+$/.test(unidade) ? +unidade : NaN);
	}
	function formulario(m) {
		elemento(m, 'div', 'Duração: ' + duracao() + (rmt ? ' · Sem taxa de anúncio ou venda.' : ' · A taxa do anúncio é cobrada em zeny e não volta.'));
		if (!selecao) return;
		const a = linha(m),
			previa = elemento(m, 'div');
		function atualizarPreco() {
			const c = venda();
			previa.textContent = c.erro ?? c.faixa + ' ' + c.resumo;
		}
		campo(a, 'Quantidade', qtd, t => {
			qtd = t;
			atualizarPreco();
		}).inputMode = 'numeric';
		if (!rmt)
			escolha(a, 'Moeda', ['Zeny', 'Cash'], moeda, k => {
				moeda = k;
				atualizarPreco();
			});
		campo(a, 'Preço por unidade', unidade, t => {
			unidade = t;
			atualizarPreco();
		}).inputMode = 'numeric';
		atualizarPreco();
	}
	function operar() {
		if (ocupado) return;
		const i = selecao;
		let acao, ints;
		if (aba === BUSCAR) {
			if (!i) return j.status('Escolha um anúncio.');
			if (rmt && devedor()) return j.status(negativo);
			if (rmt && v[15] + v[16] < i.preco + taxaCompra(i))
				return j.status('Você não tem moedas RMT suficientes (preço + taxa).');
			acao = COMPRAR;
			ints = [i.id, i.preco, i.moeda];
		} else if (aba === MEUS) {
			if (!i) return j.status('Escolha um anúncio seu.');
			if (i.status !== 1) return j.status('Só dá para cancelar um anúncio à venda.');
			acao = CANCELAR;
			ints = [i.id];
		} else {
			if (!i) return j.status('Escolha um item.');
			const c = venda();
			if (c.erro) return j.status(c.erro);
			if (limite() > 0 && uso() >= limite()) return j.status('Você já tem o máximo de anúncios.');
			if (c.taxa > v[1]) return j.status('Seu zeny não cobre a taxa do anúncio.');
			if (!confere(i, +qtd)) return j.status('O item não confere com a sua mochila.');
			acao = ANUNCIAR;
			ints = [i.indice, i.ITID, +qtd, moeda, c.total];
		}
		j.status('');
		if (confirmando) enviar(acao, ints);
		else {
			confirmando = true;
			render();
		}
	}
	function confirmar(m, f) {
		const i = selecao;
		elemento(m, 'b', ['', 'Comprar o lote inteiro?', 'Cancelar anúncio?', 'Anunciar este lote?'][aba]);
		lote(m, i, false);
		if (aba === MOCHILA) {
			elemento(m, 'b', numero(+qtd) + ' × ' + dinheiro(+unidade, moeda) + ' · Duração: ' + duracao());
			elemento(m, 'div', venda().resumo);
			elemento(
				m,
				'div',
				[
					'O zeny chega pelo correio após a entrega.',
					'O cash entra na conta em até um minuto.',
					'O total entra no saldo ganho.'
				][moeda]
			);
		} else if (aba === MEUS)
			elemento(m, 'div', 'O item volta pelo correio do personagem que anunciou. A taxa não volta.');
		else if (rmt)
			elemento(
				m,
				'b',
				'Taxa ' + dinheiro(taxaCompra(i), 2) + ' · Sai do saldo ' + dinheiro(i.preco + taxaCompra(i), 2)
			);
		botao(f, 'Voltar', () => {
			confirmando = false;
			render();
		});
		botao(f, ['', 'Confirmar compra', 'Confirmar cancelamento', 'Confirmar anúncio'][aba], operar);
	}
	function render() {
		const m = j.conteudo,
			f = j.rodape;
		m.replaceChildren();
		f.replaceChildren();
		if (!v) elemento(m, 'div', 'Carregando...');
		else {
			carteira(m);
			if (confirmando) confirmar(m, f);
			else {
				const nav = elemento(m, 'nav', null, 'linha');
				for (const [id, t] of [
					[BUSCAR, 'Comprar'],
					[MOCHILA, 'Vender'],
					[MEUS, 'Meus anúncios']
				]) {
					botao(nav, t, () => {
						if (aba === id) return;
						aba = id;
						selecao = null;
						j.status('');
						render();
						atualizar();
					}).setAttribute('aria-pressed', String(aba === id));
				}
				if (aba === BUSCAR) pesquisa(m);
				lista(m);
				if (aba === MOCHILA) formulario(m);
				botao(f, 'Atualizar', () => {
					j.status('');
					if (enviar(ESTADO)) atualizar();
				});
				botao(f, ['', 'Comprar', 'Cancelar anúncio', 'Anunciar'][aba], operar);
			}
			elemento(m, 'div', 'Itens e zeny são entregues pelo correio (RODEX).');
		}
		espera(ocupado);
		j.ajustar();
	}
}
