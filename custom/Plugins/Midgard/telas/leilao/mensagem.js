const frases = [
	'O leilão está fechado.',
	'O leilão está indisponível.',
	'O Mercado RMT está fechado.',
	'O Mercado RMT está indisponível.',
	'Servidor ocupado; tente de novo em instantes. Nada foi feito.',
	'Não deu para ler os seus anúncios agora.',
	'Não deu para buscar agora.',
	'Não deu para anunciar agora; nada foi cobrado.',
	'Não deu para comprar agora; nada foi cobrado.',
	'Espere os seus anúncios anteriores serem confirmados.',
	'Busca inválida.',
	'Página inválida.',
	'Moeda inválida.',
	'Compra inválida.',
	'Anúncio inválido.',
	'Esse espaço da mochila está vazio.',
	'Tire o item do corpo antes de anunciar.',
	'Item vinculado não vai a leilão.',
	'Item com prazo não vai a leilão.',
	'Identifique o item antes de anunciar.',
	'Conserte o item antes de anunciar.',
	'Ovo de mascote não vai a leilão.',
	'Este item não pode ser negociado.',
	'Este item não pode ir a leilão.',
	'Este item não pode ir pelo correio.',
	'Esse anúncio não está mais à venda.',
	'Esse anúncio acabou de sair de venda.',
	'Você não pode comprar o próprio anúncio.',
	'Só dá para cancelar um anúncio seu que esteja à venda.',
	'Erro ao anunciar; nada foi cobrado.',
	'Sua conta tem uma pendência de doação; fale com a equipe no Discord.',
	'Seu saldo RMT está negativo. Fale com a equipe.'
];
const traducoes = new Map(frases.map(t => [t.normalize('NFD').replace(/\p{M}/gu, ''), t]));
traducoes.set('acao fora da lista', 'Ação fora da lista.');
traducoes.set('Item nao confere com a sua mochila.', 'O item não confere com a sua mochila.');
traducoes.set('O preco desse anuncio nao confere. Busque de novo.', 'O preço desse anúncio mudou. Busque de novo.');
const prefixos = [
	['Anuncio #', 'Anúncio #', 'A taxa nao volta.', 'A taxa não volta.'],
	['O preco tem de ficar entre ', 'O preço tem de ficar entre '],
	['Voce ja tem ', 'Você já tem ', ' anuncios.', ' anúncios.'],
	['A taxa de anuncio e ', 'A taxa do anúncio é de '],
	['Voce nao tem ', 'Você não tem ', ': o anuncio custa ', ': o anúncio custa ']
];
export function mensagem({ status, texto = '', local }) {
	if (local) return texto;
	if (!status || (status >= 10 && status <= 25)) {
		if (traducoes.has(texto)) return traducoes.get(texto);
		for (const [inicio, novo, de, para] of prefixos)
			if (texto.startsWith(inicio)) {
				const resto = texto.slice(inicio.length);
				return novo + (de ? resto.replace(de, para) : resto);
			}
	}
	return (status ? 'Recusado: ' : '') + texto;
}
