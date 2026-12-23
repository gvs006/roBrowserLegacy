export function lerItens({ lista, pagina, paginas, n }, r) {
	const mochila = lista === 3;
	if (
		!paginas ||
		n > (mochila ? 60 : 40) ||
		pagina > (mochila ? 99 : 9999) ||
		(lista === 2 && (pagina || paginas !== 1))
	)
		throw Error('Página inválida');
	const itens = Array.from({ length: n }, () => {
		const chave = mochila ? { indice: r.u16() } : { id: r.u32() };
		const ITID = r.u32(),
			count = r.u16(),
			RefiningLevel = r.u8(),
			IsIdentified = r.u8(),
			IsDamaged = r.u8(),
			equip = r.u8();
		if (!ITID || !count || equip > 1 || IsIdentified > 1 || IsDamaged > 1) throw Error('Item inválido');
		const slot = { card1: r.u32(), card2: r.u32(), card3: r.u32(), card4: r.u32() };
		// A janela ItemInfo percorre as posições de 1 a 5.
		const Options = [null, ...Array.from({ length: 5 }, () => ({ index: r.u16(), value: r.i16(), param: r.u8() }))];
		const item = { ...chave, ITID, count, RefiningLevel, IsIdentified, IsDamaged, equip, slot, Options };
		if (mochila) return item;
		const moeda = r.u8(),
			preco = r.u32(),
			segundos = r.u32(),
			status = r.u8(),
			tam = r.u8();
		if (!item.id || !preco || moeda > 2 || tam > 23) throw Error('Anúncio inválido');
		const vendedor = r.texto(tam);
		if (/[^ -~]/.test(vendedor)) throw Error('Vendedor inválido');
		return { ...item, moeda, preco, segundos, status, vendedor };
	});
	return { itens };
}
export const numero = n => n.toLocaleString('pt-BR');
export const dinheiro = (n, m) => numero(n) + ' ' + ['zeny', 'cash', 'moedas RMT'][m];
export function prazo(s) {
	if (s >= 86400) return Math.floor(s / 86400) + 'd ' + Math.floor((s % 86400) / 3600) + 'h';
	if (s >= 3600) return Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'min';
	return Math.ceil(s / 60) + 'min';
}
export function calcular(v, m, q, u) {
	const min = Math.ceil((m === 2 ? v[20] : 1) / q),
		max = Math.floor(v[[12, 13, 21][m]] / q);
	if (max < min) return { erro: 'Quantidade grande demais para o preço máximo: diminua a quantidade.' };
	const faixa = 'Preço por unidade entre ' + numero(min) + ' e ' + dinheiro(max, m) + '.';
	if (!Number.isInteger(u) || u < min || u > max) return { erro: faixa };
	const total = u * q;
	const base = total * (m === 1 ? v[10] : 1);
	const taxa = m === 2 ? 0 : Math.min(v[7], Math.max(v[6], Math.floor((base * v[5]) / 1000)));
	const venda = m === 2 ? 0 : Math.floor((total * v[8]) / 100);
	return {
		total,
		taxa,
		faixa,
		resumo:
			'Total ' +
			dinheiro(total, m) +
			' · Taxa do anúncio ' +
			dinheiro(taxa, 0) +
			' · Taxa de venda ' +
			dinheiro(venda, m) +
			' · Recebe ' +
			dinheiro(total - venda, m)
	};
}
