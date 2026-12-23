import css from './atalhos.css?raw';

const chave = 'midgard.atalhos.posicao';
const telas = [
	['Doação', 'doacao'],
	['Leilão', 'leilao'],
	['Mercado RMT', 'mercado_rmt'],
	['Painel', 'painel']
];

function restaurar() {
	try {
		const p = JSON.parse(localStorage.getItem(chave));
		if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) return p;
	} catch {
		// Armazenamento bloqueado ou posição inválida.
	}
}

export function instalarAtalhos(canal) {
	const host = document.createElement('div');
	host.id = 'MidgardAtalhos';
	const raiz = host.attachShadow({ mode: 'open' });
	function criar(pai, tag, texto = '') {
		const el = document.createElement(tag);
		el.textContent = texto;
		if (tag === 'button') {
			el.type = 'button';
			el.tabIndex = -1;
		}
		pai.append(el);
		return el;
	}
	criar(raiz, 'style', css);
	const botao = criar(raiz, 'button', 'Midgard');
	const lista = criar(raiz, 'div');
	const aviso = criar(raiz, 'output');
	const viewport = window.visualViewport;
	let mapa, posicao, atualBotao, arrasto, timer;
	let moveu = false;
	const emDialogo = () => document.querySelector('#NpcBox, #NpcMenu, #InputBox');

	function ajustar() {
		if (!mapa) return;
		const largura = viewport?.width ?? window.innerWidth;
		const altura = viewport?.height ?? window.innerHeight;
		const limiteX = largura - botao.offsetWidth;
		const limiteY = altura - botao.offsetHeight;
		// Reserva espaço à direita para as colunas de efeitos do personagem.
		const x = Math.max(0, Math.min(limiteX, posicao?.x ?? limiteX - 104));
		const y = Math.max(0, Math.min(limiteY, posicao?.y ?? mapa.getBoundingClientRect().bottom + 8));
		atualBotao = { x, y };
		host.style.left = x + (viewport?.offsetLeft ?? 0) + 'px';
		host.style.top = y + (viewport?.offsetTop ?? 0) + 'px';
		const painel = lista.hidden ? aviso : lista;
		const abaixo = limiteY - y;
		painel.style.maxWidth = largura + 'px';
		painel.style.maxHeight = Math.max(0, Math.max(y, abaixo) - 4) + 'px';
		painel.style.left = Math.min(0, Math.max(-x, largura - x - painel.offsetWidth)) + 'px';
		painel.style.top = (painel.offsetHeight + 4 <= abaixo || abaixo >= y
			? botao.offsetHeight + 4 : -painel.offsetHeight - 4) + 'px';
	}

	function mostrar(aberta) {
		clearTimeout(timer);
		aviso.textContent = '';
		lista.hidden = !aberta;
		botao.setAttribute('aria-expanded', String(aberta));
		ajustar();
	}

	let painelStaff;
	for (const [rotulo, nome] of telas) {
		const item = criar(lista, 'button', rotulo);
		if (nome === 'painel') painelStaff = item;
		item.onclick = () => {
			mostrar(false);
			if (emDialogo() || (nome === 'painel' && !canal.ehStaff())) return;
			const resultado = canal.pedir(nome);
			if (resultado?.erro) {
				aviso.textContent = resultado.erro;
				ajustar();
				timer = setTimeout(() => (aviso.textContent = ''), 3500);
			}
		};
	}

	// O clique após soltar um arrasto não deve alternar a lista.
	botao.onpointerdown = e => {
		if (e.button !== 0 || arrasto) return;
		moveu = false;
		arrasto = { id: e.pointerId, x: e.clientX, y: e.clientY, inicio: atualBotao };
		botao.setPointerCapture(e.pointerId);
	};
	botao.onpointermove = e => {
		if (!arrasto || arrasto.id !== e.pointerId) return;
		const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
		if (!moveu && Math.hypot(dx, dy) < 5) return;
		if (!moveu) mostrar(false);
		moveu = true;
		posicao = { x: arrasto.inicio.x + dx, y: arrasto.inicio.y + dy };
		ajustar();
	};
	botao.onpointerup = e => {
		if (!arrasto || arrasto.id !== e.pointerId) return;
		arrasto = null;
		if (!moveu) return;
		posicao = atualBotao;
		try {
			localStorage.setItem(chave, JSON.stringify(posicao));
		} catch {
			// Mantém a posição em memória nesta sessão.
		}
	};
	botao.onlostpointercapture = () => { arrasto = null; };
	botao.onclick = () => {
		if (!moveu) mostrar(lista.hidden && !emDialogo());
		moveu = false;
	};
	// Preserva o foco do chat e impede que o gesto também mova o personagem.
	host.onmousedown = e => {
		e.preventDefault();
		e.stopPropagation();
	};
	for (const evento of ['pointerdown', 'pointerup', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel']) {
		host.addEventListener(evento, e => e.stopPropagation());
	}
	function fora(e) {
		if (!lista.hidden && !e.composedPath().includes(host)) mostrar(false);
	}

	// O MapEngine anexa o minimapa ao montar a interface do personagem.
	const tamanho = typeof ResizeObserver === 'function' ? new ResizeObserver(ajustar) : null;
	function sincronizar() {
		const atual = document.querySelector('#MiniMapV2, #MiniMap');
		if (atual !== mapa) {
			remover();
			if (!atual) return;
			mapa = atual;
			posicao = restaurar();
			document.body.append(host);
			tamanho?.observe(mapa);
			tamanho?.observe(botao);
			window.addEventListener('resize', ajustar);
			viewport?.addEventListener('resize', ajustar);
			viewport?.addEventListener('scroll', ajustar);
			document.addEventListener('pointerdown', fora, true);
			mostrar(false);
		}
		if (!lista.hidden && emDialogo()) mostrar(false);
	}
	function remover() {
		mapa = arrasto = null;
		moveu = false;
		clearTimeout(timer);
		tamanho?.disconnect();
		window.removeEventListener('resize', ajustar);
		viewport?.removeEventListener('resize', ajustar);
		viewport?.removeEventListener('scroll', ajustar);
		document.removeEventListener('pointerdown', fora, true);
		host.remove();
	}
	const interfaceJogo = new MutationObserver(sincronizar);
	canal.aoMudarEstado(({ pronto, staff }) => {
		if (!pronto) {
			interfaceJogo.disconnect();
			remover();
			return;
		}
		if (staff) lista.append(painelStaff);
		else painelStaff.remove();
		interfaceJogo.observe(document.body, { childList: true });
		sincronizar();
		ajustar();
	});
}
