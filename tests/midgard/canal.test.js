import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarCanal } from '../../custom/Plugins/Midgard/canal.js';
import { lerPacote } from '../../custom/Plugins/Midgard/codec.js';

let canal, saida, api, avisar, visivel;
const avancar = ms => vi.advanceTimersByTime(ms);
const cutin = nome => canal.cutin({ imageName: 'midgard:' + nome, type: 255 });
const ok = (corpo = []) => canal.receber(lerPacote(Uint8Array.of(240,12,12+corpo.length,0,1,1,0,0,0,0,0,0,...corpo)));
const abrir = (token = 42, nome = 'teste') => canal.receber({ op:2, nome, token });
const resposta = (seq, texto = '') => canal.receber({ op:17, token:42, seq, status:texto ? 1 : 0, texto });
const ops = () => saida.map(b => b[5]);
function iniciar() {
	cutin('canal');
	ok();
	avancar(600);
	abrir();
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(0);
	saida = [];
	avisar = vi.fn();
	visivel = true;
	canal = criarCanal({ enviar: b => saida.push(new Uint8Array(b)), avisar, visivel: () => visivel, agora: Date.now, agendar:setTimeout, cancelar:clearTimeout });
	api = { abrir:vi.fn(), fechar:vi.fn(), aoResposta:vi.fn(), aoLista:vi.fn(), aoValores:vi.fn(), acoesDeLeitura:[1], renova:true };
	canal.registrarTela('teste',api);
});
afterEach(() => {
	canal.fimSessao();
	vi.useRealTimers();
	expect(ops()).not.toContain(5);
});

it('aguarda o anúncio, repete HELLO e recalcula os bits após cada confirmação', () => {
	canal.mapaCarregado();
	expect(canal.pedir('teste').erro).toBeTruthy();
	expect(ops()).toEqual([]);
	cutin('canal');
	avancar(1999);
	expect(ops()).toEqual([1]);
	avancar(2001);
	ok(Array(29).fill(1));
	avancar(299);
	expect(ops()).toEqual([1,1,1]);
	avancar(5000);
	expect(ops()).toEqual([1,1,1,6]);
	expect(saida.at(-1)[12]).toBe(0);
	canal.registrarCapacidade(1);
	canal.registrarCapacidade(2);
	canal.mapaCarregado();
	ok();
	avancar(300);
	expect(ops()).toEqual([1,1,1,6,1,6]);
	expect(saida.at(-1)[12]).toBe(3);
});

it('serializa ações e libera com resposta, lista ou valores da tela', () => {
	iniciar();
	expect(canal.enviarAcao(1,[],['😀']).erro).toBeTruthy();
	for (const id of [1,2,3,4]) canal.enviarAcao(id);
	canal.receber({op:32,token:10,seq:1});
	avancar(700);
	expect(ops()).toEqual([1,6,16]);
	canal.receber({op:32,token:42,seq:1});
	canal.receber({op:33,token:42,seq:2});
	avancar(299);
	expect(ops()).toEqual([1,6,16,16]);
	avancar(1);
	resposta(3);
	avancar(300);
	expect(saida.slice(2).map(b => b[6])).toEqual([1,2,3,4]);
	expect(api.aoLista).toHaveBeenCalledTimes(1);
	expect(api.aoValores).toHaveBeenCalledTimes(1);
});

it('para no limite de espera e libera uma nova ação manual', () => {
	iniciar();
	canal.enviarAcao(1);
	canal.enviarAcao(2);
	avancar(2999);
	expect(api.aoResposta).not.toHaveBeenCalled();
	avancar(1);
	expect(api.aoResposta).toHaveBeenCalledWith(expect.objectContaining({ texto:'Sem resposta do servidor.' }));
	expect(ops()).toEqual([1,6,16]);
	canal.enviarAcao(3);
	expect(saida.at(-1)[12]).toBe(3);
});

it('repete a leitura uma vez com nova seq e interrompe a fila na segunda recusa', () => {
	iniciar();
	canal.enviarAcao(1,[7]);
	canal.enviarAcao(2);
	resposta(1,'ritmo');
	avancar(349);
	expect(ops()).toEqual([1,6,16]);
	expect(api.aoResposta).not.toHaveBeenCalled();
	avancar(1);
	expect(saida.at(-1)[6]).toBe(2);
	expect(saida.at(-1)[15]).toBe(7);
	resposta(2,'ritmo');
	avancar(5000);
	expect(api.aoResposta).toHaveBeenCalledTimes(1);
	expect(ops()).toEqual([1,6,16,16]);
});

it.each([[2,'ritmo'],[1,'prazo']])('não repete ação %i recusada por %s', (id,motivo) => {
	iniciar();
	canal.enviarAcao(id);
	canal.enviarAcao(1);
	resposta(1,motivo);
	avancar(5000);
	expect(ops()).toEqual([1,6,16]);
	expect(api.aoResposta).toHaveBeenCalledWith(expect.objectContaining({texto:motivo}));
});

it('avisa e fecha tela desconhecida com o token recebido', () => {
	iniciar();
	abrir(0x12345678,'outra');
	expect(avisar).toHaveBeenCalledWith('Esta janela ainda não está disponível na versão web. Use o cliente do launcher para abri-la.');
	expect([...saida.at(-1)]).toEqual([241,12,12,0,1,3,0,0,120,86,52,18]);
});

it('aguarda cinco segundos pela renovação e descarta a ação guardada se vencer', () => {
	iniciar();
	avancar(270000);
	canal.enviarAcao(2);
	avancar(4999);
	expect(api.aoResposta).not.toHaveBeenCalled();
	avancar(1);
	expect(api.aoResposta).toHaveBeenCalledWith(expect.objectContaining({
		texto:'A tela venceu e não reabriu. Feche e abra de novo.'
	}));
	expect(canal.enviarAcao(5).erro).toBeTruthy();
	abrir(43);
	avancar(600);
	expect(ops()).toEqual([1,6,4]);
});

it('renova sem reconstruir a tela e usa a nova seq e token', () => {
	iniciar();
	canal.enviarAcao(1);
	resposta(1);
	avancar(269999);
	expect(ops()).toEqual([1,6,16]);
	avancar(1);
	expect(ops().at(-1)).toBe(4);
	canal.enviarAcao(2);
	abrir(43);
	avancar(300);
	expect(api.abrir).toHaveBeenCalledTimes(1);
	expect([...saida.at(-1).slice(5,9)]).toEqual([16,1,0,43]);
	canal.fecharTela();
	avancar(300);
	expect([...saida.at(-1).slice(5,9)]).toEqual([3,1,0,43]);
});

it.each([true,false])('volta do segundo plano com renova=%s', renova => {
	api.renova = renova;
	iniciar();
	vi.setSystemTime(301000);
	canal.aoVoltar();
	expect(ops()).toEqual(renova ? [1,6,4] : [1,6]);
});

it('adia a renovação em segundo plano e descarta a espera vencida sem repetir a compra', () => {
	iniciar();
	avancar(269000);
	canal.enviarAcao(2);
	visivel = false;
	avancar(32000);
	expect(ops()).toEqual([1,6,16]);
	visivel = true;
	canal.aoVoltar();
	abrir(43);
	avancar(4000);
	expect(ops()).toEqual([1,6,16,4]);
	expect(api.aoResposta).not.toHaveBeenCalled();
});

it('aplica o mesmo intervalo a PEDIR e FECHAR', () => {
	iniciar();
	canal.pedir('outra');
	canal.fecharTela();
	avancar(299);
	expect(ops()).toEqual([1,6,4]);
	avancar(1);
	expect(ops()).toEqual([1,6,4,3]);
});

it('descarta timers, fila, tela e staff sem FECHAR', () => {
	iniciar();
	cutin('staff');
	canal.enviarAcao(1);
	canal.enviarAcao(2);
	canal.mapaCarregado();
	canal.fimSessao();
	expect(vi.getTimerCount()).toBe(0);
	expect(canal.ehStaff()).toBe(false);
	expect(api.fechar).toHaveBeenCalledTimes(1);
	canal.mapaCarregado();
	ok();
	avancar(400000);
	expect(ops()).toEqual([1,6,16]);
});
