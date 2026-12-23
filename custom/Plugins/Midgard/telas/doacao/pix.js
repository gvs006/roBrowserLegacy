import qrcode from '../../vendor/qrcode-generator.js';

export function linkPermitido(url) {
	return (
		typeof url === 'string' &&
		url.length <= 512 &&
		/^https:\/\/www\.mercadopago\.com\.br(?:[/?#]|$)/.test(url) &&
		!/[^\x21-\x7e]|["'<>\\\x60{}|^]/.test(url)
	);
}
const valido = t => /^[\x20-\x7e]{1,1024}$/.test(t);
export function lerPedidos({ lista, n, pagina, paginas }, r) {
	const detalhe = lista === 4;
	if (pagina !== 0 || paginas !== 1 || (detalhe ? n !== 1 : n > 20)) throw Error('lista de pedidos inválida');
	function campo(max) {
		const tam = r.u16();
		if (tam > max) throw Error('campo Pix longo');
		return r.texto(tam);
	}
	return Array.from({ length: n }, () => {
		const p = {
			id: r.u32(),
			codigo: r.texto(8).replace(/[^0-9A-Z]/g, ''),
			tipo: r.u8(),
			valor: r.u32(),
			recebe: r.u32()
		};
		if (!detalhe) return { ...p, status: r.u8(), criado: r.u32() };
		const bonus = r.u32(),
			segundos = r.u32(),
			status = r.u8(),
			qr = campo(1024),
			url = campo(512);
		return {
			...p,
			bonus,
			segundos,
			status,
			qr: status === 1 && valido(qr) ? qr : '',
			url: status === 1 && linkPermitido(url) ? url : ''
		};
	});
}
export function desenharQR(canvas, texto) {
	if (!valido(texto)) return false;
	try {
		const matriz = qrcode(0, 'M');
		matriz.addData(texto, 'Byte');
		matriz.make();
		const lado = matriz.getModuleCount(),
			passo = Math.floor(196 / (lado + 8)),
			margem = Math.floor((196 - lado * passo) / 2);
		canvas.width = canvas.height = 196;
		const ctx = canvas.getContext('2d');
		ctx.fillStyle = 'white';
		ctx.fillRect(0, 0, 196, 196);
		ctx.fillStyle = 'black';
		for (let y = 0; y < lado; y++)
			for (let x = 0; x < lado; x++) {
				if (matriz.isDark(y, x)) ctx.fillRect(margem + x * passo, margem + y * passo, passo, passo);
			}
		return true;
	} catch {
		return false;
	}
}
export const numero = n => n.toLocaleString('pt-BR');
export function mensagem({ status, texto = '', local }) {
	if (local) return texto;
	if (status === 1)
		return ['prazo', 'token'].includes(texto) ? 'A tela venceu. Feche e abra de novo.' : 'Recusado: ' + texto;
	if ([0, 31, 32].includes(status)) {
		const resumo = /^Pedido [A-Z0-9]+ criado: \d+ reais = (\d+) cash (\(.+\+\d+%\))\. Gerando o Pix\.\.\.$/.exec(
			texto
		);
		if (resumo) texto = 'Pedido criado: ' + numero(Number(resumo[1])) + ' cash ' + resumo[2] + '.';
		return texto
			.replaceAll('Voce ja', 'Você já')
			.replaceAll('voce ja', 'você já')
			.replaceAll('Nao ', 'Não ')
			.replaceAll(' nao ', ' não ')
			.replaceAll('Promocao', 'Promoção')
			.replaceAll('doacao', 'doação')
			.replaceAll(' ate ', ' até ');
	}
	return (
		{
			30: texto.includes('RMT')
				? 'A compra de moeda RMT está fechada no momento.'
				: 'As doações pelo Pix estão fechadas no momento.',
			33: 'Muitos pedidos seguidos. Espere um pouco e tente de novo.',
			34: 'Código de streamer inválido.',
			35: 'Você não pode usar o próprio código de streamer.',
			36: 'Pedido não encontrado.',
			37: 'Esse pedido já não está em aberto.',
			38: 'Não deu para fazer isso agora; nada foi feito.',
			39: 'Ação fora da lista.',
			40: 'O Pix ainda está sendo gerado. Aguarde.',
			41: texto.includes('RMT') ? texto : 'Pagamento confirmado! O cash entra em segundos.',
			42: 'O Pix expirou sem pagamento.',
			43: 'Pedido cancelado.',
			44: 'Não deu para gerar o Pix. Nada foi cobrado; tente de novo mais tarde.',
			45: 'Esta conta está impedida de doar até a revisão da equipe.'
		}[status] ?? texto
	);
}
