import * as codec from './codec.js';

const { OP } = codec;
const indisponivel = 'Esta janela ainda não está disponível na versão web. Use o cliente do launcher para abri-la.';

export function criarCanal({
	enviar,
	avisar,
	visivel = () => true,
	agora = Date.now,
	agendar = setTimeout,
	cancelar = clearTimeout
}) {
	const telas = new Map();
	const ouvintes = new Set();
	const controle = [];
	const fila = [];
	let bits = 0,
		staff = false,
		anunciado = false,
		pronto = false;
	let tela, pendente, timerEnvio, timerHello, timerEspera, timerRenovar;
	let ultimo = -Infinity;

	function mudarEstado(novoPronto, novoStaff) {
		if (pronto === novoPronto && staff === novoStaff) return;
		pronto = novoPronto;
		staff = novoStaff;
		for (const ouvir of ouvintes) ouvir({ pronto, staff });
	}

	function encerrarEspera() {
		cancelar(timerEspera);
		pendente = null;
	}

	function removerTela() {
		const anterior = tela;
		tela = null;
		fila.length = 0;
		encerrarEspera();
		cancelar(timerRenovar);
		anterior?.api.fechar?.();
	}

	function fimSessao() {
		anunciado = false;
		mudarEstado(false, false);
		cancelar(timerEnvio);
		cancelar(timerHello);
		controle.length = 0;
		ultimo = -Infinity;
		removerTela();
	}

	function falha(texto) {
		fila.length = 0;
		encerrarEspera();
		tela?.api.aoEspera?.(false);
		tela?.api.aoResposta?.({ status: 1, texto, local: true });
		return { erro: texto };
	}

	function esperar(item) {
		pendente = { ...item, envio: agora() };
		timerEspera = agendar(
			() => {
				if (tela.api.renova && !visivel() && agora() - tela.inicio >= 270000) {
					encerrarEspera();
					return;
				}
				if (item.renovar) tela.vencida = true;
				falha(
					item.renovar ? 'A tela venceu e não reabriu. Feche e abra de novo.' : 'Sem resposta do servidor.'
				);
			},
			item.renovar ? 5000 : 3000
		);
	}

	// Um só relógio para todos os envios. Controle pode passar à frente de uma ação em espera.
	function processar() {
		cancelar(timerEnvio);
		tela?.api.aoEspera?.(!!pendente || fila.length > 0);
		const item = controle[0] ?? (pronto && !pendente && fila[0]);
		if (!item) return;
		const atraso = Math.max(ultimo + 300, item.aPartir ?? -Infinity) - agora();
		if (atraso > 0) {
			timerEnvio = agendar(processar, atraso);
			return;
		}

		let pacote = item.pacote;
		if (controle.length) {
			controle.shift();
			if (pacote[5] === OP.HELLO) {
				cancelar(timerHello);
				timerHello = agendar(anunciar, 2000);
			}
		} else {
			fila.shift();
			if (item.renovar) {
				pacote = codec.pedir(tela.nome);
			} else {
				pacote = codec.acao(tela.seq + 1, tela.token, item.id, item.inteiros, item.textos);
				if (pacote.erro) return falha('Não enviado: ' + pacote.erro);
				tela.seq++;
			}
			esperar(item);
		}
		ultimo = agora();
		enviar(pacote.buffer);
		processar();
	}

	function enviarControle(pacote) {
		if (pacote.erro) return pacote;
		controle.push({ pacote });
		processar();
		return true;
	}

	function anunciar() {
		if (!anunciado) return;
		cancelar(timerHello);
		enviarControle(codec.hello());
	}

	function cutin({ imageName }) {
		if (!imageName.startsWith('midgard:')) return false;
		if (imageName === 'midgard:canal') {
			mudarEstado(false, false);
			anunciado = true;
			anunciar();
		}
		if (imageName === 'midgard:staff') mudarEstado(pronto, true);
		return true;
	}

	function renovar() {
		if (!visivel() || !tela?.api.renova || tela.vencida || pendente?.renovar || fila.some(i => i.renovar)) return;
		fila.unshift({ renovar: true });
		processar();
	}

	function abrir(p) {
		const api = telas.get(p.nome);
		const mesma = tela?.nome === p.nome;
		if (!mesma) removerTela();
		if (!api) {
			enviarControle(codec.fechar(0, p.token));
			avisar(indisponivel);
			return;
		}
		encerrarEspera();
		cancelar(timerRenovar);
		if (fila[0]?.renovar) fila.shift();
		tela = { nome: p.nome, token: p.token, api, seq: 0, inicio: agora() };
		if (api.renova) timerRenovar = agendar(renovar, 270000);
		if (!mesma) api.abrir?.(p);
		processar();
	}

	function receber(p) {
		if (!anunciado || p.erro) return;
		if (p.op === OP.HELLO) {
			cancelar(timerHello);
			mudarEstado(true, staff);
			enviarControle(codec.capacidades(bits));
			return;
		}
		if (!pronto) return;
		if (p.op === OP.ABRIR) return abrir(p);
		if (!tela || p.token !== tela.token) return;
		const metodo = { [OP.RESPOSTA]: 'aoResposta', [OP.LISTA]: 'aoLista', [OP.VALORES]: 'aoValores' }[p.op];
		if (!metodo) return;
		if (p.op === OP.LISTA && tela.api.aceitaLista && !tela.api.aceitaLista(p)) return;
		const item = pendente;
		// Cada tela pode restringir quais atualizações liberam a espera.
		if (!item?.renovar && (!item || !tela.api.liberaEspera || tela.api.liberaEspera(p, item.id))) {
			encerrarEspera();
			if (p.status === 1) {
				if (p.texto === 'ritmo' && item?.leitura && !item.repetida && p.seq === tela.seq) {
					fila.unshift({ ...item, repetida: true, aPartir: agora() + 350 });
					processar();
					return;
				}
				fila.length = 0;
			}
		}
		tela.api[metodo]?.(item?.id ? { ...p, acao: item.id } : p);
		processar();
	}

	function enviarAcao(id, inteiros = [], textos = []) {
		if (!pronto) return { erro: 'Canal fechado: sem resposta do servidor ao HELLO.' };
		if (!tela) return { erro: 'Nenhuma tela aberta.' };
		if (tela.vencida) return { erro: 'A tela venceu e não reabriu. Feche e abra de novo.' };
		const teste = codec.acao(tela.seq + 1, tela.token, id, inteiros, textos);
		if (teste.erro) return { erro: 'Não enviado: ' + teste.erro };
		const leitura = new Set(tela.api.acoesDeLeitura).has(id);
		// Uma promoção pode disparar MEUS enquanto o Atualizar já tem essa leitura na fila.
		if (
			leitura &&
			fila.some(
				i =>
					i.id === id &&
					i.textos.length === textos.length &&
					textos.every((t, j) => t === i.textos[j]) &&
					i.inteiros.length === inteiros.length &&
					inteiros.every((n, indice) => n === i.inteiros[indice])
			)
		)
			return true;
		fila.push({ id, inteiros: [...inteiros], textos: [...textos], leitura });
		if (tela.api.renova && agora() - tela.inicio >= 270000) renovar();
		processar();
		return true;
	}

	return {
		cutin,
		receber,
		fimSessao,
		enviarAcao,
		mapaCarregado: anunciar,
		aoVoltar() {
			if (!tela?.api.renova || agora() - tela.inicio < 270000) return;
			// O navegador pode ter congelado inclusive o timeout de uma ação.
			// Nunca recoloque essa ação na fila, pois ela pode ter sido efetivada.
			if (
				agora() - tela.inicio >= 300000 &&
				pendente &&
				agora() - pendente.envio >= (pendente.renovar ? 5000 : 3000)
			)
				encerrarEspera();
			renovar();
		},
		lerPacote: dados => codec.lerPacote(dados, tela?.api.leitoresDeLista),
		registrarTela(nome, api) {
			telas.set(nome, api);
		},
		registrarCapacidade(bit) {
			if (bit !== 1 && bit !== 2) return { erro: 'Capacidade desconhecida.' };
			bits |= bit;
			return true;
		},
		ehStaff: () => staff,
		aoMudarEstado(fn) {
			ouvintes.add(fn);
			return () => ouvintes.delete(fn);
		},
		pedir: nome =>
			pronto ? enviarControle(codec.pedir(nome)) : { erro: 'Canal fechado: sem resposta do servidor ao HELLO.' },
		fecharTela() {
			if (!tela) return;
			const pacote = codec.fechar(tela.seq, tela.token);
			removerTela();
			enviarControle(pacote);
		}
	};
}

export function instalarRede(canal, rede, tamanhos, packet) {
	const tamanho = tamanhos.getPacketLength;
	tamanhos.getPacketLength = id => (id === codec.ID ? -1 : tamanho(id));
	function Mensagem(fp) {
		const v = fp.view;
		this.dados = canal.lerPacote(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
	}
	Mensagem.size = -1;
	rede.registerPacket(codec.ID, Mensagem);
	rede.hookPacket(Mensagem, msg => canal.receber(msg.dados));

	// O MapEngine registra os callbacks depois dos plugins, na primeira conexão ao mapa.
	const hook = rede.hookPacket;
	rede.hookPacket = (tipo, callback) => {
		if (tipo === packet.ZC.SHOW_IMAGE2 || tipo === packet.ZC.SHOW_IMAGE) {
			return hook(tipo, function (p) {
				if (!canal.cutin(p)) return callback.call(this, p);
			});
		}
		if (tipo === packet.ZC.RESTART_ACK) {
			return hook(tipo, function (p) {
				if (p.type) canal.fimSessao();
				return callback.call(this, p);
			});
		}
		return hook(tipo, callback);
	};

	const { sendPacket, connect, close, expectClose } = rede;
	rede.expectClose = () => {
		canal.fimSessao();
		return expectClose();
	};
	rede.sendPacket = p => {
		sendPacket(p);
		if (p instanceof packet.CZ.NOTIFY_ACTORINIT) canal.mapaCarregado();
	};

	// onDisconnect é substituído pelo login e pode ser nulo. Observe o próprio socket.
	let atual;
	rede.close = () => {
		atual = null;
		canal.fimSessao();
		return close();
	};
	rede.connect = (host, porta, callback, zona) => {
		canal.fimSessao();
		return connect(
			host,
			porta,
			function (ok) {
				if (ok) {
					atual = this;
					const anterior = this.onClose;
					this.onClose = function () {
						if (this === atual) canal.fimSessao();
						return anterior.call(this);
					};
				}
				return callback.call(this, ok);
			},
			zona
		);
	};
}
