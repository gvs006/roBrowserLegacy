// @vitest-environment jsdom
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import Client from 'Core/Client.js';
import DB from 'DB/DBManager.js';
import Inventory from 'UI/Components/Inventory/Inventory.js';
import ItemInfo from 'UI/Components/ItemInfo/ItemInfo.js';
import { criarCanal } from '../../custom/Plugins/Midgard/canal.js';
import fonte from '../../custom/Plugins/Midgard/codec.js?raw';
import { registrarLeiloes } from '../../custom/Plugins/Midgard/telas/leilao/leilao.js';
import { calcular } from '../../custom/Plugins/Midgard/telas/leilao/dados.js';
import { mensagem } from '../../custom/Plugins/Midgard/telas/leilao/mensagem.js';
vi.mock('UI/Components/Inventory/Inventory.js', () => ({ default: { getItemByIndex: vi.fn() } }));
vi.mock('UI/Components/ItemInfo/ItemInfo.js', () => ({ default: { append: vi.fn(), setItem: vi.fn() } }));
const curto = n => [n & 255, (n >>> 8) & 255];
const longo = n => [...curto(n), ...curto(n >>> 16)];
const letras = s => Array.from(s, c => c.charCodeAt(0));
const item = [
	...longo(501),
	...curto(3),
	7,
	1,
	0,
	1,
	...[4001, 0, 0, 70000].flatMap(longo),
	...curto(12),
	...curto(-7),
	9,
	...Array(15).fill(0),
	...curto(512),
	...curto(20),
	2
];
const mochila = [...curto(6), ...item];
const anuncio = (m = 0, status = 1) => [
	...longo(123),
	...item,
	m,
	...longo(11),
	...longo(90000),
	status,
	5,
	...letras('<img>')
];
let canal, saida, raiz, rmt;
const tempo = (n = 300) => vi.advanceTimersByTime(n);
const texto = () => raiz.querySelector('section').textContent;
function clicar(t) {
	const el =
		t === 'item'
			? raiz.querySelector('.lote')
			: [...raiz.querySelectorAll('button')].filter(b => b.textContent === t).at(-1);
	expect(el, t).toBeTruthy();
	el.click();
}
function digitar(k, t) {
	const el = raiz.querySelectorAll('input')[k];
	el.value = t;
	el.dispatchEvent(new Event('input'));
}
function escolher(k, n) {
	const el = raiz.querySelectorAll('select')[k];
	el.selectedIndex = n;
	el.dispatchEvent(new Event('change'));
}
function lista(id, d, p = 0, total = 1, n = 1) {
	return canal.lerPacote(
		Uint8Array.of(
			240,
			12,
			...curto(20 + d.length),
			1,
			32,
			0,
			0,
			42,
			0,
			0,
			0,
			...curto(id),
			...curto(p),
			...curto(total),
			...curto(n),
			...d
		)
	);
}
const receber = (...args) => canal.receber(lista(...args));
const resposta = (status, texto) => canal.receber({ op: 17, token: 42, seq: saida.at(-1)[6], status, texto });
const valores = (trocas = {}) =>
	canal.receber({
		op: 33,
		token: 42,
		valores: [
			1000000, 500, 1, 3, 5, 50000, 15000000, 5, 10080, 2500, 1, 1000000000, 100000000, 40, 10, 5, 2, 1, 11, 5,
			20000, 0, 3, 2
		]
			.slice(0, rmt ? 24 : 14)
			.map((v, k) => [k + 1, trocas[k + 1] ?? v])
	});
function acao(id, ...ints) {
	tempo();
	expect(saida.at(-1).slice(12, 15 + 4 * ints.length)).toEqual([id, 0, ints.length, ...ints.flatMap(longo)]);
}
function abrir(mercado = false) {
	rmt = mercado;
	canal.receber({ op: 2, token: 42, nome: rmt ? 'mercado_rmt' : 'leilao' });
	raiz = document.getElementById(rmt ? 'MidgardRMT' : 'MidgardLeilao').shadowRoot;
}
function iniciar(mercado = false) {
	abrir(mercado);
	acao(7);
	valores();
	acao(1, 0, rmt ? 2 : -1, 0);
	receber(1, anuncio(rmt ? 2 : 0), 0, 2);
}
// O jsdom não usa o cursor nem o renderizador WebGL carregados pela GUI.
vi.mock('UI/GUI/GUIDeps.js', async importar => ({
	...(await importar()),
	ensureDeps: async () => {}
}))
beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(Client, 'loadFile').mockImplementation(() => {});
	vi.spyOn(DB, 'getItemInfo').mockReturnValue({
		identifiedDisplayName: 'Espada',
		identifiedResourceName: 'espada',
		slotCount: 2,
		prefixName: 'Forte'
	});
	saida = [];
	canal = criarCanal({ enviar: b => saida.push([...new Uint8Array(b)]) });
	registrarLeiloes(canal);
	canal.cutin({ imageName: 'midgard:canal' });
	canal.receber({ op: 1 });
	tempo(600);
});
afterEach(() => {
	canal.fimSessao();
	vi.restoreAllMocks();
	vi.useRealTimers();
});
it.each([1, 2, 3])('decodifica LISTA %i e rejeita registros tortos', id => {
	abrir();
	expect(fonte).not.toContain('telas/');
	const d = id === 3 ? mochila : anuncio();
	expect(d.length).toBe(id === 3 ? 53 : 71);
	const i = lista(id, d).itens[0];
	expect(i.slot.card4).toBe(70000);
	expect(i.Options[1]).toEqual({ index: 12, value: -7, param: 9 });
	expect(i.Options[5].index).toBe(512);
	for (const b of [d.slice(1), d.slice(0, -1), [...d, 0]]) expect(lista(id, b).erro).toBeTruthy();
	expect(lista(id, d, 0, 1, 2).erro).toBeTruthy();
	if (id !== 3) expect(lista(id, [...d.slice(0, 65), 24, ...Array(24).fill(65)]).erro).toBeTruthy();
});
it('busca em cp1252, ordena e pagina com o filtro enviado', () => {
	iniciar();
	digitar(0, 'Pão');
	escolher(0, 2);
	acao(1, 0, 1, 0);
	expect(saida.at(-1).slice(-5)).toEqual([1, 3, 80, 227, 111]);
	receber(1, anuncio(1));
	escolher(1, 3);
	acao(1, 0, 1, 3);
	receber(1, anuncio(1), 0, 2);
	digitar(0, 'outro');
	clicar('>');
	acao(1, 1, 1, 3);
	expect(saida.at(-1).slice(-3)).toEqual([80, 227, 111]);
	receber(1, anuncio(1), 1, 2);
	expect(texto()).toContain('Página 2 de 2');
});
it('mostra nome, prazo, preço aproximado e descrição por clique direito e toque longo', () => {
	iniciar();
	expect(texto()).toContain('+7');
	expect(texto()).toContain('Espada [2]');
	expect(texto()).toContain('<img> · termina em 1d 1h');
	expect(raiz.querySelector('.lote img')).toBeNull();
	expect(texto()).toContain('≈ 4 zeny');
	const el = raiz.querySelector('.lote');
	el.dispatchEvent(new Event('contextmenu'));
	expect(ItemInfo.setItem).toHaveBeenCalledWith(
		expect.objectContaining({ ITID: 501, RefiningLevel: 7, slot: expect.objectContaining({ card1: 4001 }) })
	);
	el.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }));
	tempo(500);
	expect(ItemInfo.setItem).toHaveBeenCalledTimes(2);
});
it.each([0, 18, 19, 20, 21, 24, 1])('compra só após confirmar, status %i', s => {
	iniciar();
	clicar('item');
	clicar('Comprar');
	expect(saida.at(-1)[12]).toBe(1);
	clicar('Confirmar compra');
	acao(5, 123, 11, 0);
	receber(2, anuncio());
	expect(texto()).toContain('enviando...');
	resposta(s, s === 1 ? 'ritmo' : '<b>teste</b>');
	tempo(400);
	expect(saida.at(-1)[12]).toBe([0, 18, 19].includes(s) ? 1 : 5);
	expect(saida.filter(b => b[12] === 5)).toHaveLength(1);
	if (s !== 1) expect(texto()).toContain('<b>teste</b>');
});
it('confere saldos e arredonda a taxa RMT para cima', () => {
	iniciar(true);
	expect(texto()).toContain('3 PENDENTE');
	expect(raiz.querySelectorAll('select')).toHaveLength(1);
	clicar('item');
	valores({ 15: -1 });
	clicar('Comprar');
	expect(texto()).toContain('negativo');
	valores({ 15: 7 });
	clicar('Comprar');
	expect(texto()).toContain('Você não tem moedas RMT suficientes (preço + taxa).');
	valores();
	clicar('Comprar');
	expect(texto()).toContain('Sai do saldo 13 moedas RMT');
	clicar('Confirmar compra');
	acao(5, 123, 11, 2);
	resposta(20, 'Esse anuncio e de uma conta ligada a sua');
	expect(texto()).toContain('Recusado: Esse anuncio e de uma conta ligada a sua');
});
function vender(r = false) {
	iniciar(r);
	clicar('Vender');
	acao(3, 0);
	Inventory.getItemByIndex.mockReturnValue(lista(3, mochila).itens[0]);
	receber(3, mochila);
	clicar('item');
	expect(Inventory.getItemByIndex).toHaveBeenCalledWith(8);
}
it.each([0, 1, 2])('anuncia na moeda %i com o total e o índice do servidor', m => {
	vender(m === 2);
	if (m === 1) escolher(0, 1);
	digitar(0, '2');
	digitar(1, m === 2 ? '3' : '10000');
	clicar('Anunciar');
	expect(texto()).toContain('7 dias');
	expect(texto()).toContain('Taxa do anúncio ' + ['50.000', '250.000', '0'][m] + ' zeny');
	expect(texto()).toContain(m === 2 ? 'Recebe 6' : 'Recebe 19.000');
	clicar('Confirmar anúncio');
	acao(4, 6, 501, 2, m, m === 2 ? 6 : 20000);
	resposta(0, 'Anuncio #2 enviado.');
	valores();
	receber(2, anuncio(m, 0));
	acao(3, 0);
});
it('impede quantidade, preço, taxa e limite inválidos e reconfere a mochila', () => {
	vender();
	for (const [q, u, t] of [
		['4', '1', 'quantidade'],
		['2', '500000001', '500.000.000'],
		['1', '1.2', 'Preço por unidade']
	]) {
		digitar(0, q);
		digitar(1, u);
		clicar('Anunciar');
		expect(texto()).toContain(t);
	}
	digitar(1, '1');
	valores({ 3: 3 });
	clicar('Anunciar');
	expect(texto()).toContain('máximo de anúncios');
	valores({ 1: 10 });
	clicar('Anunciar');
	expect(texto()).toContain('não cobre');
	valores();
	clicar('Anunciar');
	Inventory.getItemByIndex.mockReturnValue(null);
	clicar('Confirmar anúncio');
	expect(texto()).toContain('não confere');
	expect(saida.at(-1)[12]).toBe(3);
	expect(calcular({ 20: 5, 21: 6 }, 2, 7, 1).erro).toContain('Quantidade grande');
	expect(calcular({ 20: 5, 21: 20 }, 2, 3, 1).erro).toContain('entre 2 e 6');
});
it('cancela apenas ativo e recebe devolução espontânea', () => {
	iniciar();
	clicar('Meus anúncios');
	acao(2);
	receber(2, anuncio(0, 0));
	clicar('item');
	clicar('Cancelar anúncio');
	expect(texto()).toContain('Só dá');
	receber(2, anuncio());
	clicar('item');
	clicar('Cancelar anúncio');
	expect(texto()).toContain('A taxa não volta');
	clicar('Confirmar cancelamento');
	acao(6, 123);
	resposta(0, 'Anuncio #123 cancelado.');
	valores();
	receber(2, anuncio(0, 4));
	expect(texto()).toContain('devolução em curso');
	receber(2, anuncio(0, 5));
	expect(texto()).toContain('devolvido');
});
it.each([13, 14, 15, 16, 17, 23, 1])('não reenvia o anúncio recusado com status %i', s => {
	vender();
	clicar('Anunciar');
	clicar('Confirmar anúncio');
	acao(4, 6, 501, 3, 0, 300000);
	resposta(s, s === 1 ? 'ritmo' : '<b>recusa</b>');
	tempo(500);
	expect(saida.filter(b => b[12] === 4)).toHaveLength(1);
	if (s !== 1) expect(texto()).toContain('Recusado: <b>recusa</b>');
});
it('recupera a busca inicial perdida no timeout do ESTADO', () => {
	abrir();
	tempo(5000);
	expect(saida.at(-1)[12]).toBe(7);
	valores();
	acao(1, 0, -1, 0);
	receber(1, anuncio());
	expect(texto()).not.toContain('Sem resposta');
});
it('encerra as tentativas de ESTADO sem resposta', () => {
	abrir();
	tempo(20000);
	expect(texto()).toContain('Sem resposta do servidor. Feche e abra de novo.');
	expect(saida.filter(b => b[12] === 7)).toHaveLength(4);
});
it.each([false, true])('renova com PEDIR e mantém seleção, RMT %s', r => {
	iniciar(r);
	clicar('item');
	tempo(270000);
	expect(saida.at(-1)[5]).toBe(4);
	canal.receber({ op: 2, nome: r ? 'mercado_rmt' : 'leilao', token: 43 });
	clicar('Comprar');
	clicar('Confirmar compra');
	acao(5, 123, 11, r ? 2 : 0);
	expect(saida.at(-1).slice(6, 9)).toEqual([1, 0, 43]);
});
it.each([
	[10, 'O leilao esta fechado.', 'leilão está'],
	[11, 'Nao deu para buscar agora.', 'Não deu'],
	[12, 'acao fora da lista', 'Ação'],
	[13, 'Item nao confere com a sua mochila.', 'O item não'],
	[14, 'Este item nao pode ir a leilao.', 'não pode'],
	[15, 'O preco tem de ficar entre 1 e 5', 'preço'],
	[16, 'Voce ja tem 3 anuncios.', '3 anúncios'],
	[17, 'A taxa de anuncio e 10 zeny.', 'do anúncio é de'],
	[18, 'Esse anuncio nao esta mais a venda.', 'à venda'],
	[19, 'O preco desse anuncio nao confere. Busque de novo.', 'mudou'],
	[20, 'Voce nao pode comprar o proprio anuncio.', 'próprio'],
	[21, 'Voce nao tem moedas RMT suficientes: o anuncio custa 5', 'o anúncio custa'],
	[22, 'So da para cancelar um anuncio seu que esteja a venda.', 'Só dá'],
	[23, 'Erro ao anunciar; nada foi cobrado.', 'Erro ao anunciar'],
	[24, 'Sua conta tem uma pendencia de doacao; fale com a equipe no Discord.', 'pendência de doação'],
	[25, 'Seu saldo RMT esta negativo. Fale com a equipe.', 'está negativo']
])('traduz recusa %i', (status, texto, t) => {
	expect(mensagem({ status, texto })).toContain(t);
});
