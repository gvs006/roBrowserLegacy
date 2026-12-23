export const ID = 0x0cf0;
export const OP = {
	HELLO: 1,
	ABRIR: 2,
	FECHAR: 3,
	PEDIR: 4,
	CAPACIDADES: 6,
	ACAO: 16,
	RESPOSTA: 17,
	LISTA: 32,
	VALORES: 33,
	BANNER: 48
};

// Nas cinco posições sem glifo, preservamos o controle correspondente como no Windows.
const faixa = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const tabela = Array.from({ length: 256 }, (_, i) => faixa[i - 128] ?? String.fromCodePoint(i));
const codigos = new Map(tabela.map((c, i) => [c, i]));

function conferir(condicao, motivo) {
	if (!condicao) throw new Error(motivo);
}

function tentar(fn) {
	try {
		return fn();
	} catch (e) {
		return { erro: e instanceof RangeError ? 'corpo curto' : e.message };
	}
}

function bytes(texto) {
	conferir(typeof texto === 'string', 'texto inválido');
	return Uint8Array.from(texto, c => {
		conferir(codigos.has(c), 'caractere fora de cp1252');
		return codigos.get(c);
	});
}

export const codificar = texto => tentar(() => bytes(texto));
export const decodificar = dados => Array.from(dados, b => tabela[b]).join('');

function nomeValido(nome) {
	conferir(typeof nome === 'string' && /^[A-Za-z0-9_-]{1,31}$/.test(nome), 'nome de tela inválido');
}

function semControle(texto) {
	conferir(!/[\x00-\x1f\x7f]/.test(texto), 'texto com caractere de controle');
}

function numero(n, max, campo, min = 0) {
	conferir(Number.isInteger(n) && n >= min && n <= max, campo + ' fora da faixa');
	return n;
}

function curto(n, campo) {
	numero(n, 65535, campo);
	return [n & 255, n >>> 8];
}

function longo(n, campo) {
	return [...curto(numero(n, 0xffffffff, campo) & 65535), ...curto(n >>> 16)];
}

function pacote(op, seq, token, corpo = []) {
	const tam = 12 + corpo.length;
	conferir(tam <= 256, 'pacote acima de 256 bytes');
	return Uint8Array.of(0xf1, 12, ...curto(tam), 1, op, ...curto(seq, 'seq'), ...longo(token, 'token'), ...corpo);
}

export const hello = () => pacote(OP.HELLO, 0, 0);
export const fechar = (seq, token) => tentar(() => pacote(OP.FECHAR, seq, token));
export const capacidades = bits => tentar(() => pacote(OP.CAPACIDADES, 0, 0, longo(bits, 'bits')));
export const pedir = nome =>
	tentar(() => {
		nomeValido(nome);
		return pacote(OP.PEDIR, 0, 0, [nome.length, ...bytes(nome)]);
	});

export function acao(seq, token, id, inteiros = [], textos = []) {
	return tentar(() => {
		conferir(Array.isArray(inteiros) && inteiros.length <= 8, 'esperados até 8 inteiros');
		conferir(Array.isArray(textos) && textos.length <= 2, 'esperados até 2 textos');
		const corpo = [...curto(id, 'ação'), inteiros.length];
		for (const n of inteiros) corpo.push(...longo(numero(n, 2147483647, 'inteiro', -2147483648) >>> 0));
		corpo.push(textos.length);
		for (const texto of textos) {
			conferir(typeof texto === 'string' && texto.length <= 64, 'esperado texto de até 64 bytes');
			semControle(texto);
			const b = bytes(texto);
			corpo.push(b.length, ...b);
		}
		return pacote(OP.ACAO, seq, token, corpo);
	});
}

function ler(dados, fn) {
	return tentar(() => {
		const b = dados instanceof ArrayBuffer ? new Uint8Array(dados) : dados;
		const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
		let pos = 0;
		function avancar(n) {
			const inicio = pos;
			pos += n;
			return inicio;
		}
		const leitor = {
			u8: () => v.getUint8(pos++),
			i16: () => v.getInt16(avancar(2), true),
			u16: () => v.getUint16(avancar(2), true),
			u32: () => v.getUint32(avancar(4), true),
			i32: () => v.getInt32(avancar(4), true),
			texto(n) {
				conferir(pos + n <= b.length, 'texto curto');
				const s = decodificar(b.subarray(pos, pos + n));
				pos += n;
				return s;
			},
			resto() {
				const resto = b.slice(pos);
				pos = b.length;
				return resto;
			}
		};
		const resultado = fn(leitor);
		conferir(pos === b.length, 'sobram bytes');
		return resultado;
	});
}

export function lerCabecalho(dados) {
	return ler(dados, r => {
		const id = r.u16(),
			tam = r.u16(),
			versao = r.u8(),
			op = r.u8(),
			seq = r.u16(),
			token = r.u32();
		conferir(id === ID && versao === 1 && tam === dados.byteLength && tam <= 4096, 'cabeçalho inválido');
		return { id, tam, versao, op, seq, token, corpo: r.resto() };
	});
}

export const registrosInteiros = p => ler(p.registros, r => Array.from({ length: p.n }, r.i32));
export const registrosTexto = p => ler(p.registros, r => Array.from({ length: p.n }, () => r.texto(r.u8())));

function banner(r) {
	conferir(r.u8() === 1, 'versão do banner');
	const imagem = r.texto(r.u8()),
		som = r.texto(r.u8()),
		duracaoMs = r.u16();
	const titulo = r.texto(r.u16()),
		subtitulo = r.texto(r.u16());
	conferir(/^[a-z0-9_]{1,31}$/.test(imagem) && /^[a-z0-9_]{0,31}$/.test(som), 'identificador do banner');
	numero(duracaoMs, 15000, 'duração', 1500);
	numero(titulo.length, 100, 'título', 1);
	numero(subtitulo.length, 160, 'subtítulo');
	semControle(titulo);
	semControle(subtitulo);
	return { imagem, som, duracaoMs, titulo, subtitulo };
}

export function lerPacote(dados, leitores = {}) {
	const cab = lerCabecalho(dados);
	if (cab.erro) return cab;
	const { corpo, ...p } = cab;
	return ler(corpo, r => {
		switch (p.op) {
			case OP.HELLO:
				conferir(
					!p.seq && !p.token && (!corpo.length || (corpo.length === 29 && corpo[0] === 1)),
					'HELLO_OK inválido'
				);
				if (corpo.length) r.resto();
				return p;
			case OP.ABRIR:
				p.nome = r.texto(r.u16());
				nomeValido(p.nome);
				conferir(!p.seq && p.token && r.u32() === p.token, 'ABRIR inválido');
				return p;
			case OP.RESPOSTA:
				return { ...p, status: r.u8(), texto: r.texto(r.u16()) };
			case OP.LISTA: {
				const lista = {
					...p,
					lista: r.u16(),
					pagina: r.u16(),
					paginas: r.u16(),
					n: r.u16(),
					registros: r.resto()
				};
				const lerLista = leitores[lista.lista];
				if (lerLista) {
					const campos = ler(lista.registros, leitor => lerLista(lista, leitor));
					conferir(!campos.erro, campos.erro);
					return { ...lista, ...campos };
				}
				conferir(!registrosInteiros(lista).erro || !registrosTexto(lista).erro, 'contagem da lista');
				return lista;
			}
			case OP.VALORES:
				return { ...p, valores: Array.from({ length: r.u16() }, () => [r.u16(), r.i32()]) };
			case OP.BANNER:
				return { ...p, ...banner(r) };
			default:
				throw new Error('op desconhecida');
		}
	});
}
