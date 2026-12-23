import Client from 'Core/Client.js';
import DB from 'DB/DBManager.js';
import ItemType from 'DB/Items/ItemType.js';
import Inventory from 'UI/Components/Inventory/Inventory.js';
import ItemInfo from 'UI/Components/ItemInfo/ItemInfo.js';
import { elemento } from '../../ui/janela.js';

function local(i) {
	return Inventory.getItemByIndex(i.indice + 2);
}
export function confere(i, q) {
	const atual = local(i);
	return (
		atual?.ITID === i.ITID &&
		(atual.count || 1) >= q &&
		(atual.RefiningLevel ?? 0) === i.RefiningLevel &&
		Object.keys(i.slot).every(k => (atual.slot?.[k] ?? 0) === i.slot[k]) &&
		i.Options.every(
			(o, k) =>
				!o ||
				((atual.Options?.[k]?.index & 0xffff) === o.index &&
					(!o.index || (atual.Options[k].value === o.value && (atual.Options[k].param & 255) === o.param)))
		)
	);
}
function detalhes(i) {
	const linhas = [];
	if (![254, 255].includes(i.slot.card1))
		for (const id of Object.values(i.slot)) if (id) linhas.push(DB.getItemInfo(id).identifiedDisplayName);
	for (const o of i.Options)
		if (o?.index) linhas.push('opção ' + o.index + ': ' + (o.value >= 0 ? '+' : '') + o.value);
	return linhas.join(' · ') || 'nameid ' + i.ITID;
}
export function mostrarItem(pai, i, aviso) {
	const atual = i.indice == null ? null : local(i);
	const dados = atual?.ITID === i.ITID ? atual : { type: i.equip ? ItemType.ARMOR : ItemType.ETC };
	const item = { ...dados, ...i };
	const info = DB.getItemInfo(i.ITID);
	const conhecido = info.identifiedDisplayName !== 'Unknown Item';
	const icone = elemento(pai, 'span', i.count > 1 ? i.count : '', 'icone');
	if (conhecido) {
		const recurso = i.IsIdentified ? info.identifiedResourceName : info.unidentifiedResourceName;
		Client.loadFile(DB.INTERFACE_PATH + 'item/' + recurso + '.bmp', url => {
			icone.style.backgroundImage = 'url("' + url + '")';
		});
	}
	const nome = conhecido ? DB.getItemName(item).replace(/<\/?font[^>]*>/gi, '') : 'nameid ' + i.ITID;
	const texto = elemento(pai, 'span', null, 'nome');
	elemento(texto, 'strong', nome);
	pai.title = 'Clique direito ou toque longo para ver a descrição';
	let timer,
		abriu = false;
	function parar() {
		clearTimeout(timer);
	}
	function abrir() {
		parar();
		if (abriu || !pai.isConnected) return;
		abriu = true;
		try {
			ItemInfo.append();
			ItemInfo.uid = i.ITID;
			ItemInfo.setItem(item);
		} catch {
			aviso(detalhes(i));
		}
	}
	pai.oncontextmenu = e => {
		e.preventDefault();
		abrir();
	};
	pai.onpointerdown = e => {
		abriu = false;
		if (e.pointerType === 'touch') timer = setTimeout(abrir, 500);
	};
	pai.onpointerup = pai.onpointercancel = pai.onpointerleave = parar;
	pai.addEventListener(
		'click',
		e => {
			if (abriu) e.stopImmediatePropagation();
		},
		true
	);
	return texto;
}
