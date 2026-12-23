// Midgard Eternal: acabamento da build PWA do roBrowserLegacy.
//   npm run build:pwa && node midgard/pos-build.mjs   (na raiz do repositorio)
// O index.html de dist/Web e GERADO pelo builder do upstream e nao usa o applications/pwa/index.html,
// entao o que e nosso (titulo, ajuste de celular, manifest, configuracao local) entra aqui, sem
// mexer no builder. Cada troca exige achar o trecho exatamente uma vez: se o upstream mudar o
// modelo, este script para em vez de gerar uma pagina pela metade.
import fs from 'node:fs';
import path from 'node:path';

const AQUI = import.meta.dirname;
const DIST = path.resolve(AQUI, '../dist/Web');

function trocar(texto, de, para, nome) {
	const n = typeof de === 'string' ? texto.split(de).length - 1 : (texto.match(new RegExp(de.source, 'g')) || []).length;
	if (n !== 1) throw new Error(`pos-build: esperava 1 ocorrencia de ${nome}, achei ${n}`);
	return texto.replace(de, para);
}

// Celular: a interface do RO e desenhada em pixels fixos e pede ~640 de altura. Um celular deitado
// tem ~400: as janelas ficavam enormes e o botao de jogar caia fora da tela (medido em 28/out/2026).
// Em tela de toque, a pagina e montada com essa altura e o navegador reduz para caber.
const VIEWPORT = `<script>
(function () {
	if (!window.matchMedia || !matchMedia('(pointer: coarse)').matches) return;
	var ALTURA = 640;
	var meta = document.querySelector('meta[name="viewport"]');
	function ajusta() {
		var curto = Math.min(screen.width, screen.height);
		var longo = Math.max(screen.width, screen.height);
		if (curto >= ALTURA) return;
		var deitado = matchMedia('(orientation: landscape)').matches;
		var largura = deitado ? Math.round((ALTURA * longo) / curto) : ALTURA;
		meta.content = 'width=' + largura + ', user-scalable=no';
	}
	ajusta();
	window.addEventListener('orientationchange', function () { setTimeout(ajusta, 200); });
})();
</script>`;

let html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
// Rodado duas vezes sobre a mesma build, so a configuracao e copiada de novo.
if (html.includes('ALTURA = 640')) {
	fs.copyFileSync(path.join(AQUI, 'Config.local.js'), path.join(DIST, 'Config.local.js'));
	console.log('pos-build: a build ja estava acabada; so o Config.local.js foi copiado de novo.');
	process.exit(0);
}
html = trocar(html, /<title>[^<]*<\/title>/, '<title>Midgard Eternal</title>', 'title');
html = trocar(html, /(<meta name="viewport"[^>]*>)/, '$1\n' + VIEWPORT, 'meta viewport');
html = trocar(html, '<meta name="apple-mobile-web-app-title" content="roBrowser">', '<meta name="apple-mobile-web-app-title" content="Midgard Eternal">', 'apple title');
html = trocar(html, '<meta name="description" content="roBrowser">', '<meta name="description" content="Midgard Eternal: Ragnarok Online pre-renewal no navegador">', 'description');
html = trocar(html, /<meta name="theme-color" content="[^"]*">/, '<meta name="theme-color" content="#0b1020">', 'theme-color');
fs.writeFileSync(path.join(DIST, 'index.html'), html);

const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
Object.assign(manifest, {
	name: 'Midgard Eternal', short_name: 'Midgard', description: 'Midgard Eternal no navegador.',
	display: 'fullscreen', orientation: 'landscape', theme_color: '#0b1020', background_color: '#000000'
});
delete manifest.protocol_handlers;
delete manifest.display_override;
for (const s of manifest.screenshots || []) s.description = 'Midgard Eternal';
fs.writeFileSync(path.join(DIST, 'manifest.webmanifest'), JSON.stringify(manifest, null, '\t'));

fs.copyFileSync(path.join(AQUI, 'Config.local.js'), path.join(DIST, 'Config.local.js'));
console.log('pos-build: index.html, manifest e Config.local.js prontos em', DIST);
