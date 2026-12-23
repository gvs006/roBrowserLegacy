import { expect, it } from 'vitest';
import * as c from '../../custom/Plugins/Midgard/codec.js';

const token = [50, 121, 6, 0];
const ascii = s => Array.from(s, ch => ch.charCodeAt(0));
const texto = s => [s.length, 0, ...ascii(s)];
const ler = (op, corpo, seq = 4, t = token) => {
	const tam = corpo.length + 12;
	return c.lerPacote(Uint8Array.of(240, 12, tam & 255, tam >> 8, 1, op, seq, 0, ...t, ...corpo));
};

it('converte cp1252 nos dois sentidos sem substituição silenciosa', () => {
	const s = 'Poção€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
	const b = Uint8Array.of(80, 111, 231, 227, 111, ...Array.from({ length: 32 }, (_, i) => 128 + i));
	expect(c.codificar(s)).toEqual(b);
	expect(c.decodificar(b)).toBe(s);
	expect(c.codificar('😀').erro).toMatch(/cp1252/);
});

it('monta os vetores de saída byte a byte', () => {
	expect([...c.hello()]).toEqual([241,12,12,0,1,1,0,0,0,0,0,0]);
	expect([...c.fechar(3,0x12345678)]).toEqual([241,12,12,0,1,3,3,0,120,86,52,18]);
	expect([...c.pedir('mercenarios')]).toEqual([241,12,24,0,1,4,0,0,0,0,0,0,11,...ascii('mercenarios')]);
	expect([...c.capacidades(1)]).toEqual([241,12,16,0,1,6,0,0,0,0,0,0,1,0,0,0]);
	expect([...c.acao(1,777,5,[10,-2,2147483647],['Poção','abc'])]).toEqual([
		241,12,38,0,1,16,1,0,9,3,0,0,5,0,3,10,0,0,0,254,255,255,255,255,255,255,127,2,5,80,111,231,227,111,3,97,98,99
	]);
	expect(c.acao(2,777,9)).toHaveLength(16);
	expect(c.acao(3,1,1,Array(8).fill(-2147483648),Array(2).fill('x'.repeat(64)))).toHaveLength(178);
	expect(c.pedir('A_-'.padEnd(31,'9'))).toHaveLength(44);
});

it('recusa nomes, números, contagens e textos inválidos', () => {
	for (const nome of ['', 'a'.repeat(32), 'tela com espaco', 'ç', '../']) expect(c.pedir(nome).erro).toBeTruthy();
	for (const p of [c.capacidades(-1),c.capacidades(2**32),c.fechar(65536,0),c.acao(0,1,65536),
		c.acao(1,1,1,Array(9).fill(0)),c.acao(1,1,1,[],['','','']),
		...[1.2,NaN,-2147483649,2147483648].map(i => c.acao(1,1,1,[i])),
		...['x'.repeat(65),'a\nb','a\x7f','\0','漢'].map(s => c.acao(1,1,1,[],[s]))]) {
		expect(p.erro).toBeTruthy();
	}
});

it('lê ABRIR, RESPOSTA, LISTA e VALORES e rejeita corpos incompletos ou com sobra', () => {
	const abrir = [...texto('componentes'), ...token];
	const resposta = [1,...texto('ritmo')];
	const textos = [7,0,1,0,3,0,2,0,5,...ascii('Bragi'),0];
	const nums = [8,0,0,0,1,0,2,0,245,1,0,0,255,255,255,255];
	const valores = [2,0,1,0,160,15,0,0,2,0,251,255,255,255];
	expect(ler(2,abrir,0)).toMatchObject({ nome:'componentes', token:424242 });
	expect(ler(17,resposta)).toMatchObject({ seq:4, status:1, texto:'ritmo' });
	const lista = ler(32,textos);
	expect(lista).toMatchObject({ lista:7,pagina:1,paginas:3 });
	expect(c.registrosTexto(lista)).toEqual(['Bragi','']);
	expect(c.registrosInteiros(lista).erro).toBeTruthy();
	expect(c.registrosInteiros(ler(32,nums))).toEqual([501,-1]);
	expect(ler(33,valores).valores).toEqual([[1,4000],[2,-5]]);
	for (const [op,b] of [[2,abrir],[17,resposta],[32,nums],[33,valores]]) {
		expect(ler(op,b.slice(0,-1),0).erro).toBeTruthy();
		expect(ler(op,[...b,0],0).erro).toBeTruthy();
	}
	expect(ler(2,[...texto('x'),1,0,0,0],0).erro).toBeTruthy();
});

it('confere o cabeçalho, o teto do servidor e o desafio descartável', () => {
	const h = c.hello();
	h[0] = 240;
	for (const i of [0,2,4]) {
		const b = h.slice();
		b[i]++;
		expect(c.lerPacote(b).erro).toBeTruthy();
	}
	for (let i = 0; i < 12; i++) expect(c.lerPacote(h.slice(0,i)).erro).toBeTruthy();
	expect(ler(17,[0,...texto('a'.repeat(4082))]).erro).toBeTruthy();
	for (const b of [[1], Array(29).fill(2), Array(30).fill(1)]) expect(ler(1,b,0,[0,0,0,0]).erro).toBeTruthy();
	expect(ler(1,Array(29).fill(1),0,[0,0,0,0])).toEqual({id:3312,tam:41,op:1,seq:0,token:0,versao:1});
});

it('valida versão, identificadores, duração e textos do BANNER', () => {
	const corpo = (img='noel_triste',som='natal_hohoho',ms=5000,t='Invasão de Natal!',s='A Fábrica') =>
		[1,img.length,...ascii(img),som.length,...ascii(som),ms&255,ms>>8,...texto(t),...texto(s)];
	const b = corpo();
	expect(ler(48,b)).toMatchObject({imagem:'noel_triste',som:'natal_hohoho',duracaoMs:5000,titulo:'Invasão de Natal!',subtitulo:'A Fábrica'});
	expect(ler(48,corpo('noel_feliz','',4000,'Feliz Natal','')).som).toBe('');
	for (const dados of [b.slice(0,-1),[...b,0],[2,...b.slice(1)],corpo('../x'),corpo(''),corpo('x'.repeat(32)),corpo('x','X'),corpo('x','x'.repeat(32)),
		corpo('x','',1499),corpo('x','',15001),corpo('x','',1500,''),corpo('x','',1500,'a\nb'),corpo('x','',1500,'x'.repeat(101)),
		corpo('x','',1500,'x','a'.repeat(161)),corpo('x','',1500,'x','\x7f')]) expect(ler(48,dados).erro).toBeTruthy();
});
