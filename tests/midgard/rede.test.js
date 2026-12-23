import { expect, it, vi } from 'vitest';
import Network from 'Network/NetworkManager.js';
import PacketLength from 'Network/PacketLength.js';
import PACKET from 'Network/PacketStructure.js';
import versao from 'Network/PacketVerManager.js';
import { criarCanal, instalarRede } from '../../custom/Plugins/Midgard/canal.js';
import { instalarLoja } from '../../custom/Plugins/Midgard/loja.js';

it('separa o fluxo real, preserva cutins e acompanha carga, seleção e desconexão', () => {
	vi.useFakeTimers();
	versao.value = 20250416;
	const enviados = [];
	const socket = { send: b => enviados.push([...new Uint8Array(b)]), close: vi.fn() };
	Network.setSocketFactory(() => socket);
	const canal = criarCanal({ enviar: Network.send });
	instalarRede(canal, Network, PacketLength, PACKET);
	Network.connect('local', 1, () => {}, true);
	socket.onComplete(true);
	const imagens = [];
	const reinicios = [];
	Network.hookPacket(PACKET.ZC.SHOW_IMAGE2, p => imagens.push(p.imageName));
	Network.hookPacket(PACKET.ZC.RESTART_ACK, p => reinicios.push(p.type));
	const cutin = nome => [179, 1, ...Array.from({ length: 64 }, (_, i) => nome.charCodeAt(i) || 0), 255];
	const receber = (...b) => socket.onMessage(Uint8Array.from(b.flat()));
	const mapa = () => Network.sendPacket(new PACKET.CZ.NOTIFY_ACTORINIT());
	mapa();
	expect(enviados).toEqual([[125, 0]]);
	receber(cutin('midgard:canal'));
	expect(enviados[1]).toEqual([241, 12, 12, 0, 1, 1, 0, 0, 0, 0, 0, 0]);
	receber(cutin('antes.bmp'), [240, 12, 12, 0, 1, 1, 0, 0, 0, 0, 0, 0], cutin('depois.bmp'));
	expect(imagens).toEqual(['antes.bmp', 'depois.bmp']);
	vi.advanceTimersByTime(300);
	expect(enviados[2][5]).toBe(6);
	mapa();
	vi.advanceTimersByTime(300);
	expect(enviados[4][5]).toBe(1);
	receber(cutin('midgard:staff'), cutin('midgard:x'), [179, 0, 0]);
	expect(canal.ehStaff()).toBe(true);
	receber([179, 0, 1]);
	expect(reinicios).toEqual([0, 1]);
	expect(canal.ehStaff()).toBe(false);
	receber(cutin('midgard:canal'), cutin('midgard:staff'));
	socket.closeExpected = true;
	socket.onClose();
	expect(canal.ehStaff()).toBe(false);
	vi.advanceTimersByTime(5000);
	expect(enviados.slice(1).filter(b => b[0] === 241).map(b => b[5])).toEqual([1, 6, 1, 1]);
	expect(imagens).toHaveLength(2);
	Network.close();
	vi.useRealTimers();
});

it('preserva o hook da loja com itens de 8 e 14 bytes', () => {
	versao.value = 20250416;
	const socket = { close: vi.fn() };
	Network.setSocketFactory(() => socket);
	Network.connect('local', 1, () => {});
	socket.onComplete(true);
	for (const ligada of [false, true]) {
		instalarLoja(Network, ligada);
		let lista;
		Network.hookPacket(PACKET.ZC.ACK_SCHEDULER_CASHITEM, p => { lista = p; });
		const extra = ligada ? [1, 0, 2, 0, 3, 1] : [];
		const itens = [1, 2].flatMap(i => [i, 0, 1, 0, 100, 0, 0, 0, ...extra]);
		socket.onMessage(Uint8Array.of(202, 8, 8 + itens.length, 0, 2, 0, 4, 0, ...itens));
		expect(lista).toMatchObject({ count: 2, tabNum: 4 });
		expect(lista.items).toEqual([65537, 65538].map(itemId => ({
			itemId, price: 100, ...(ligada ? { location: 131073, viewSprite: 259 } : {})
		})));
	}
	Network.close();
});
