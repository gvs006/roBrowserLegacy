// Midgard Eternal: teste LOCAL do roBrowser (etapa 1, 23/dez/2026).
// Copiado para roBrowserLegacy/dist/Web/ pelo pos-build.mjs.
// Os enderecos saem da propria pagina: serve igual em http://127.0.0.1:3338 e num https da tailnet.
(function () {
	var http = location.origin;
	var ws = http.replace(/^http/, 'ws');
	window.ROConfigLocal = {
		development: false,
		remoteClient: http + '/',
		servers: [
			{
				display: 'Midgard Eternal (teste local)',
				desc: 'servidor descartavel rb_srv',
				address: '127.0.0.1',
				port: 26900,
				version: 55,
				langtype: 1,
				packetver: 20250416,
				renewal: false,
				worldMapSettings: { episode: 12 },
				packetKeys: false,
				socketProxy: ws + '/ws/',
				forceUseAddress: true,
				adminList: [2300001, 2300003]
			}
		],
		skipServerList: true,
		packetDump: false,
		loadLua: true,
		usingEnglishProject: true,
		customItemInfo: ['SystemEN/itemInfo.lua'],
		enableCashShop: true,
		cashShopPreviewPatch: true,
		// Andar pelas setas (plugin KeyToMove, embutido pela pasta custom/). W/A/S/D fica de fora por
		// enquanto: essas letras sao atalhos das fileiras 2 e 3 da barra de skills, e o chat as pega
		// antes do plugin (medido em 23/dez/2026). Ligar pede decisao do dono.
		plugins: { Midgard: 'Midgard/Midgard', KeyToMove: { path: 'KeyToMove/KeyToMove', pars: { keys: 'arrows' } } }
	};
})();
