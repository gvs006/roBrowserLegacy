// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarCanal } from '../../custom/Plugins/Midgard/canal.js';
import { instalarAtalhos } from '../../custom/Plugins/Midgard/ui/atalhos.js';

let canal, saida, mapa;
const host = () => document.getElementById('MidgardAtalhos');
const raiz = () => host().shadowRoot;
const botao = () => raiz().querySelector('button');
const lista = () => raiz().querySelector('div');
const cutin = nome => canal.cutin({ imageName: 'midgard:' + nome });
const confirmar = () => canal.receber({ op: 1 });
function iniciar() {
	cutin('canal');
	confirmar();
}

beforeEach(() => {
	vi.useFakeTimers();
	saida = [];
	canal = criarCanal({ enviar: b => saida.push([...new Uint8Array(b)]) });
	instalarAtalhos(canal);
	mapa = document.createElement('div');
	mapa.id = 'MiniMapV2';
	document.body.append(mapa);
});
afterEach(() => {
	canal.fimSessao();
	document.body.replaceChildren();
	localStorage.removeItem('midgard.atalhos.posicao');
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

it('notifica apenas as transições de prontidão e equipe', () => {
	const estados = [];
	canal.aoMudarEstado(e => estados.push(e));
	iniciar();
	confirmar();
	cutin('staff');
	cutin('staff');
	canal.fimSessao();
	canal.fimSessao();
	expect(estados).toEqual([
		{ pronto: true, staff: false },
		{ pronto: true, staff: true },
		{ pronto: false, staff: false }
	]);
});

it('exige mapa e HELLO_OK e remove o botão ao sair', async () => {
	cutin('canal');
	expect(host()).toBeNull();
	mapa.remove();
	confirmar();
	expect(host()).toBeNull();
	mapa.id = 'MiniMap';
	document.body.append(mapa);
	await Promise.resolve();
	expect(botao().textContent).toBe('Midgard');
	expect(lista().hidden).toBe(true);
	mapa.remove();
	await Promise.resolve();
	expect(host()).toBeNull();
	document.body.append(mapa);
	await Promise.resolve();
	expect(host()).toBeTruthy();
	canal.fimSessao();
	expect(host()).toBeNull();
});

it('atualiza a lista aberta com a marca de equipe e limpa na próxima sessão', () => {
	iniciar();
	botao().click();
	const nomes = () => Array.from(lista().children, b => b.textContent);
	expect(nomes()).toEqual(['Doação', 'Leilão', 'Mercado RMT']);
	cutin('staff');
	expect(lista().hidden).toBe(false);
	expect(nomes().at(-1)).toBe('Painel');
	canal.fimSessao();
	iniciar();
	expect(nomes()).not.toContain('Painel');
});

it.each([
	['Doação', 'doacao'],
	['Leilão', 'leilao'],
	['Mercado RMT', 'mercado_rmt'],
	['Painel', 'painel']
])('envia o PEDIR completo de %s e recolhe a lista', (rotulo, nome) => {
	cutin('canal');
	cutin('staff');
	confirmar();
	botao().click();
	Array.from(lista().children).find(b => b.textContent === rotulo).click();
	expect(lista().hidden).toBe(true);
	vi.advanceTimersByTime(600);
	expect(saida[2]).toEqual([
		0xf1, 0x0c, 13 + nome.length, 0, 1, 4, 0, 0, 0, 0, 0, 0, nome.length,
		...Array.from(nome, c => c.charCodeAt(0))
	]);
});

it('preserva o foco e bloqueia o diálogo iniciado antes ou depois de abrir', () => {
	iniciar();
	const chat = document.createElement('input');
	document.body.append(chat);
	chat.focus();
	const evento = new MouseEvent('mousedown', { bubbles: true, composed: true, cancelable: true });
	botao().dispatchEvent(evento);
	expect(evento.defaultPrevented).toBe(true);
	botao().click();
	expect(document.activeElement).toBe(chat);
	const npc = document.createElement('div');
	npc.id = 'NpcBox';
	document.body.append(npc);
	lista().firstElementChild.click();
	botao().click();
	expect(lista().hidden).toBe(true);
	vi.advanceTimersByTime(900);
	expect(saida.map(p => p[5])).toEqual([1, 6]);
});

it('exibe o erro temporariamente como texto', () => {
	iniciar();
	canal.pedir = () => ({ erro: '<b>indisponível</b>' });
	botao().click();
	lista().firstElementChild.click();
	const aviso = raiz().querySelector('output');
	expect(aviso.textContent).toBe('<b>indisponível</b>');
	expect(aviso.children).toHaveLength(0);
	vi.advanceTimersByTime(4000);
	expect(aviso.textContent).toBe('');
});

it('arrasta sem abrir, restaura e limita a posição ao tamanho da tela', () => {
	vi.stubGlobal('innerWidth', 800);
	vi.stubGlobal('innerHeight', 600);
	mapa.getBoundingClientRect = () => ({ bottom: 152 });
	iniciar();
	const medir = () => {
		Object.defineProperties(botao(), { offsetWidth: { value: 80 }, offsetHeight: { value: 44 } });
		window.dispatchEvent(new Event('resize'));
	};
	medir();
	expect(host().style.top).toBe('160px');
	botao().setPointerCapture = vi.fn();
	const gesto = (tipo, x, y) => botao().dispatchEvent(new PointerEvent(tipo, { clientX: x, clientY: y }));
	gesto('pointerdown', 620, 170);
	gesto('pointermove', 404, 310);
	gesto('pointerup', 404, 310);
	botao().click();
	expect(lista().hidden).toBe(true);
	canal.fimSessao();
	iniciar();
	medir();
	expect(host().style.left).toBe('400px');
	expect(host().style.top).toBe('300px');
	vi.stubGlobal('innerWidth', 320);
	vi.stubGlobal('innerHeight', 240);
	window.dispatchEvent(new Event('resize'));
	expect(host().style.left).toBe('240px');
	expect(host().style.top).toBe('196px');
});
