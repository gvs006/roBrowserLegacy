import Configs from 'Core/Configs.js';
import Network from 'Network/NetworkManager.js';
import PacketLength from 'Network/PacketLength.js';
import PACKET from 'Network/PacketStructure.js';
import UIManager from 'UI/UIManager.js';
import { criarCanal, instalarRede } from './canal.js';
import { instalarLoja } from './loja.js';
import { instalarAtalhos } from './ui/atalhos.js';
import { registrarLeiloes } from './telas/leilao/leilao.js';
import { registrarDoacao } from './telas/doacao/doacao.js';

export const canal = criarCanal({
	enviar: buffer => Network.send(buffer),
	visivel: () => !document.hidden,
	avisar: texto => UIManager.showMessageBox(texto, 'OK', null, true)
});

export default function Midgard() {
	registrarDoacao(canal);
	registrarLeiloes(canal);
	instalarAtalhos(canal);
	instalarRede(canal, Network, PacketLength, PACKET);
	instalarLoja(Network, Configs.get('cashShopPreviewPatch', false));
	document.addEventListener('visibilitychange', () => {
		if (!document.hidden) canal.aoVoltar();
	});
	return true;
}
