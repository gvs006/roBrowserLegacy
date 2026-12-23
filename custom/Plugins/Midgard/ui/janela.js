import GUIComponent from 'UI/GUIComponent.js';
import UIManager from 'UI/UIManager.js';
import 'UI/Elements/Elements.js';
import css from './janela.css?raw';

export function elemento(pai, tag, texto, classe) {
	const el = document.createElement(tag);
	if (texto != null) el.textContent = texto;
	if (classe) el.className = classe;
	pai.append(el);
	return el;
}
export function botao(pai, texto, acao) {
	const el = elemento(pai, 'button', texto, 'ui-btn');
	el.type = 'button';
	el.onclick = acao;
	return el;
}

export function criarJanela(canal, nome, titulo, estilo = '') {
	const gui = UIManager.addComponent(new GUIComponent(nome, css + estilo));
	gui.needFocus = true;
	gui.hasScrollbars = false;
	gui.render = () => `<section tabindex="-1" role="dialog" aria-labelledby="titulo">
<header><i><ui-image src="basic_interface/titlebar_left.bmp"></ui-image></i>
<i><ui-image src="basic_interface/titlebar_mid.bmp"></ui-image></i>
<i><ui-image src="basic_interface/titlebar_right.bmp"></ui-image></i>
<b id="titulo"></b><button class="close" aria-label="Fechar"><ui-button bg="basic_interface/sys_close_off.bmp" hover="basic_interface/sys_close_on.bmp"></ui-button></button></header>
<div class="corpo"><main></main><div role="status"><span></span><span></span></div><footer><div class="acoes"></div></footer></div></section>`;
	let painel, arrasto, observador;
	const janela = {
		abrir: () => gui.append(),
		remover: () => gui.remove(),
		ajustar,
		status(texto) {
			janela.linha.lastElementChild.textContent = texto;
		},
		esperar(sim) {
			for (const b of [
				...janela.conteudo.querySelectorAll('button'),
				...janela.rodape.querySelectorAll('button')
			]) {
				if (!b.hasAttribute('data-local')) b.disabled = sim;
			}
			janela.linha.firstElementChild.textContent = sim ? 'enviando... ' : '';
		}
	};
	const viewport = window.visualViewport;
	function ajustar(x, y) {
		const w = viewport?.width ?? window.innerWidth,
			h = viewport?.height ?? window.innerHeight;
		const esquerda = viewport?.pageLeft ?? window.scrollX,
			topo = viewport?.pageTop ?? window.scrollY;
		const host = gui.getRoot().host;
		host.style.maxWidth = w + 'px';
		painel.style.maxHeight = h + 'px';
		const dx = Math.max(0, w - host.offsetWidth),
			dy = Math.max(0, h - host.offsetHeight);
		const limitar = (valor, min, delta) => Math.max(min, Math.min(min + delta, valor));
		host.style.left = limitar(x ?? host.offsetLeft, esquerda, dx) + 'px';
		host.style.top = limitar(y ?? host.offsetTop, topo, dy) + 'px';
		if (x == null) {
			const foco = gui.getRoot().activeElement;
			if (foco?.matches('input,textarea')) foco.scrollIntoView?.({ block: 'nearest' });
		}
	}
	const reposicionar = () => ajustar();
	gui.init = () => {
		const buscar = s => gui.getRoot().querySelector(s);
		painel = buscar('section');
		buscar('#titulo').textContent = titulo;
		janela.conteudo = buscar('main');
		janela.rodape = buscar('.acoes');
		janela.linha = buscar('[role=status]');
		buscar('.close').onclick = () => canal.fecharTela();
		botao(buscar('footer'), 'Fechar', () => canal.fecharTela());
		const barra = buscar('header');
		barra.onpointerdown = e => {
			if (e.button !== 0 || e.target.closest('button')) return;
			const host = gui.getRoot().host;
			arrasto = { x: e.pageX - host.offsetLeft, y: e.pageY - host.offsetTop };
			barra.setPointerCapture(e.pointerId);
		};
		barra.onpointermove = e => {
			if (arrasto) ajustar(e.pageX - arrasto.x, e.pageY - arrasto.y);
		};
		barra.onlostpointercapture = () => {
			arrasto = null;
		};
		painel.onpointerdown = () => gui.focus();
		for (const tipo of ['mousedown', 'mouseup', 'click', 'wheel', 'keydown', 'keyup', 'keypress']) {
			painel.addEventListener(tipo, e => e.stopPropagation());
		}
	};
	gui.captureKeyEvents = true;
	gui.onKeyDown = e => {
		if (e.key === 'Escape' && (document.activeElement === document.body || gui.getRoot().activeElement)) {
			e.stopImmediatePropagation();
			canal.fecharTela();
			return false;
		}
	};
	gui.onAppend = () => {
		painel.focus({ preventScroll: true });
		window.addEventListener('resize', reposicionar);
		viewport?.addEventListener('resize', reposicionar);
		viewport?.addEventListener('scroll', reposicionar);
		if (window.ResizeObserver) {
			observador = new ResizeObserver(reposicionar);
			observador.observe(painel);
		}
	};
	gui.onRemove = () => {
		observador?.disconnect();
		window.removeEventListener('resize', reposicionar);
		viewport?.removeEventListener('resize', reposicionar);
		viewport?.removeEventListener('scroll', reposicionar);
		arrasto = null;
		janela.conteudo.replaceChildren();
		janela.rodape.replaceChildren();
		janela.status('');
	};
	janela.centralizar = () => {
		ajustar();
		const host = gui.getRoot().host;
		ajustar(
			(viewport?.pageLeft ?? window.scrollX) + ((viewport?.width ?? window.innerWidth) - host.offsetWidth) / 2,
			(viewport?.pageTop ?? window.scrollY) + ((viewport?.height ?? window.innerHeight) - host.offsetHeight) / 2
		);
	};
	return janela;
}
