// @vitest-environment jsdom
import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import Client from 'Core/Client.js'
import { registrarDoacao } from '../../custom/Plugins/Midgard/telas/doacao/doacao.js'
import {linkPermitido,desenharQR} from '../../custom/Plugins/Midgard/telas/doacao/pix.js'
import {lerPacote} from '../../custom/Plugins/Midgard/codec.js'
import {criarCanal} from '../../custom/Plugins/Midgard/canal.js'

const host='https://www.mercadopago.com.br'
const qr='00020126360014BR.GOV.BCB.PIX0114pix@ex.invalid520400005303986540510.005802BR5910LOJA TESTE6006CIDADE62070503***6304D52D'
const bytes=s=>Array.from(s,c=>c.charCodeAt(0))
const u16=n=>[n&255,n>>8&255]
const u32=n=>[...u16(n),...u16(n>>>16)]
const campo=s=>[...u16(s.length),...bytes(s)]
const base=[...u32(123),...bytes('TESTE001'),0,...u32(10),...u32(10000)]
function lista(id,n,dados){
return lerPacote(Uint8Array.of(240,12,...u16(20+dados.length),1,32,0,0,42,0,0,0,id,0,0,0,1,0,...u16(n),...dados),api.leitoresDeLista)
}
const detalhe=(status,codigo='',url='')=>lista(4,1,[...base,...u32(500),...u32(61),status,...campo(codigo),...campo(url)])
const valores={valores:[1000,5,50,0,5,1111,-10,0,0,1,1,30,0,100,5,1900000000].map((n,i)=>[i+1,n])}
let api,enviar,fechar,raiz
const texto=()=>raiz.querySelector('section').textContent
const clicar=t=>{
const b=[...raiz.querySelectorAll('button')].find(b=>b.textContent===t)
expect(b,t).toBeTruthy()
b.click()
}
function digitar(valor,i=0){
const campo=raiz.querySelectorAll('input')[i]
campo.value=valor
campo.dispatchEvent(new Event('input'))
}
// O jsdom não usa o cursor nem o renderizador WebGL carregados pela GUI.
vi.mock('UI/GUI/GUIDeps.js', async importar => ({
	...(await importar()),
	ensureDeps: async () => {}
}))
beforeEach(()=>{
// Sem o worker de arquivos do jogo no jsdom.
vi.spyOn(Client,'loadFile').mockImplementation(()=>{})
vi.useFakeTimers()
enviar=vi.fn(()=>true)
fechar=vi.fn(()=>api.fechar())
registrarDoacao({registrarTela:(nome,tela)=>{expect(nome).toBe('doacao');api=tela},enviarAcao:enviar,fecharTela:fechar,ehStaff:()=>false})
api.abrir()
raiz=document.getElementById('MidgardDoacao').shadowRoot
})
afterEach(()=>{
api.fechar()
vi.restoreAllMocks()
vi.useRealTimers()
})

it('gera o pedido, recebe QR espontâneo, copia, abre o link e mostra o crédito',async()=>{
expect(api.acoesDeLeitura).toEqual([1,3,4])
expect(api.renova).toBe(true)
expect(enviar).toHaveBeenCalledWith(1,[],[])
expect(texto()).toContain('Carregando...')
expect(texto()).toContain('enviando...')
api.aoValores(valores)
expect(texto()).toContain('10.500 cash')
digitar('abc',1)
clicar('Continuar')
clicar('Gerar Pix')
clicar('Gerar Pix')
expect(enviar.mock.calls).toEqual([[1,[],[]],[2,[0,10],['abc']]])
api.aoResposta({status:0,texto:'Gerando o Pix...'})
api.aoLista(detalhe(0))
api.aoValores(valores)
expect(texto()).toContain('Gerando o Pix no Mercado Pago...')
api.aoLista(detalhe(1,qr,host))
expect(texto()).not.toContain('Gerando o Pix')
expect(raiz.querySelector('canvas')).toBeTruthy()
const abrir=vi.spyOn(window,'open').mockImplementation(()=>null)
clicar('Abrir no Mercado Pago')
expect(abrir).toHaveBeenCalledWith(host,'_blank','noopener,noreferrer')
clicar('Copiar código Pix')
expect(raiz.querySelector('input').selectionEnd).toBe(qr.length)
vi.advanceTimersByTime(270000)
expect(enviar.mock.calls.map(a=>a[0])).toEqual([1,2,4])
api.aoResposta({status:41,texto:'ok'})
api.aoLista(detalhe(2))
api.aoValores(valores)
expect(texto()).toContain('Pago')
expect(texto()).toContain('10.500 cash')
expect(raiz.querySelector('canvas')).toBeNull()
clicar('Novo pedido')
expect(enviar).toHaveBeenLastCalledWith(1,[],[])
})
it('não estende o prazo por pacote igual e espera confirmação do servidor',()=>{
api.aoValores(valores)
const pacote=detalhe(1,qr,'https://outro.invalid')
api.aoLista(pacote)
expect(texto()).not.toContain('Abrir no Mercado Pago')
vi.advanceTimersByTime(60000)
api.aoLista(pacote)
vi.advanceTimersByTime(1000)
expect(texto()).toContain('O prazo acabou.')
expect(texto()).not.toContain('Expirado')
api.aoLista(detalhe(3))
expect(texto()).toContain('Expirado')
})
it('lê o histórico, revê e cancela só depois de confirmar',()=>{
api.aoValores(valores)
clicar('Meus pedidos')
api.aoLista(lista(5,1,[...base,0,...u32(1000)]))
clicar('Ver')
expect(enviar).toHaveBeenLastCalledWith(3,[123],[])
api.aoLista(detalhe(0))
clicar('Cancelar pedido')
clicar('Confirmar cancelamento')
expect(enviar).toHaveBeenLastCalledWith(5,[123],[])
api.aoResposta({status:0,texto:'Cancelamento pedido.'})
expect(texto()).not.toContain('Cancelado')
api.aoLista(detalhe(4))
expect(texto()).toContain('Cancelado')
})
it.each(['','-1','4','51','5.2','10,00','1e1',' 10'])('recusa valor %s',valor=>{
api.aoValores(valores)
digitar(valor)
clicar('Continuar')
expect(texto()).toContain('entre 5 e 50')
expect(enviar).toHaveBeenCalledTimes(1)
})
it('valida o código e respeita o máximo da moeda sem streamer',()=>{
api.aoValores(valores)
digitar('a!',1)
clicar('Continuar')
expect(texto()).toContain('Código de streamer inválido.')
clicar('Moeda RMT')
clicar('R$ 100')
clicar('Continuar')
clicar('Gerar Pix')
expect(enviar).toHaveBeenLastCalledWith(2,[1,100],[])
})
it.each([[1,'Recusado: motivo'],[30,'fechadas'],[31,'motivo'],[32,'motivo'],[33,'Muitos pedidos'],[34,'inválido'],[35,'próprio'],[36,'não encontrado'],[37,'já não'],[38,'nada foi feito'],[39,'fora da lista'],[40,'Aguarde'],[41,'confirmado'],[42,'expirou'],[43,'cancelado'],[44,'Nada foi cobrado'],[45,'impedida']])('traduz status %i',(status,esperado)=>{
api.aoValores(valores)
api.aoResposta({status,texto:'motivo'})
expect(texto()).toContain(esperado)
})
it('exibe o texto sem interpretar marcação e fecha por Esc',()=>{
const t='<script>alert(1)</script><img onerror=alert(1)>'
api.aoResposta({status:31,texto:t})
expect(texto()).toContain(t)
expect(raiz.querySelector('script,img')).toBeNull()
window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
expect(fechar).toHaveBeenCalledOnce()
})
it('filtra URLs inclusive porta padrão e credenciais',()=>{
for(const s of ['', '/pix','?a','#b'])expect(linkPermitido(host+s)).toBe(true)
for(const s of ['texto','javascript:alert(1)',host.replace('https','http'),host+':443',host+':80',host+'.x',host.replace('www','x.www'),host.replace('www','www2'),host+'@outro.invalid',host+'/a b',host+'/<>',host+'/'+'a'.repeat(512)])expect(linkPermitido(s)).toBe(false)
})
it('desenha módulos inteiros com margem e rejeita códigos inválidos',()=>{
const canvas=document.createElement('canvas')
const desenho=vi.spyOn(canvas.getContext('2d'),'fillRect')
expect(desenharQR(canvas,qr)).toBe(true)
expect(desenho.mock.calls.length).toBeGreaterThan(200)
expect(desenho.mock.calls[0]).toEqual([0,0,196,196])
for(const [x,y,w,h] of desenho.mock.calls.slice(1))expect(w===h&&Number.isInteger(w)&&Math.min(x,y)>=4*w).toBe(true)
expect(desenharQR(canvas,'á')).toBe(false)
expect(detalhe(1,'x'.repeat(1025)).erro).toBeTruthy()
expect(detalhe(1,qr,'x'.repeat(513)).erro).toBeTruthy()
})
it('repete ESTADO três vezes sem VALORES e encerra a espera',()=>{
for(let i=0;i<4;i++){
api.aoResposta({status:1,local:true,texto:'Sem resposta do servidor.'})
vi.advanceTimersByTime(2000)
}
expect(enviar.mock.calls.map(c=>c[0])).toEqual([1,1,1,1])
expect(texto()).toContain('Sem resposta do servidor. Feche e abra de novo.')
})
it.each([[4,5,'Pague ou cancele'],[10,2,'Doações fechadas'],[13,1,'Doações suspensas']])('respeita a chave %i', (chave,n,aviso)=>{
api.aoValores({valores:valores.valores.map(([k,v])=>[k,k===chave?n:v])})
if(chave===4)clicar('Continuar')
expect(texto()).toContain(aviso)
expect(enviar).toHaveBeenCalledTimes(1)
})
it.each([5,50])('aceita o limite inclusivo de R$ %i',n=>{
api.aoValores(valores)
digitar(String(n))
clicar('Continuar')
clicar('Gerar Pix')
expect(enviar).toHaveBeenLastCalledWith(2,[0,n],[])
api.aoResposta({status:1,texto:'ritmo'})
vi.advanceTimersByTime(5000)
expect(enviar).toHaveBeenCalledTimes(2)
})
it('copia o texto integral e remove a confirmação em 2,5 segundos',async()=>{
const writeText=vi.fn().mockResolvedValue(undefined)
Object.defineProperty(navigator,'clipboard',{value:{writeText},configurable:true})
try{
api.aoValores(valores)
api.aoLista(detalhe(1,qr))
clicar('Copiar código Pix')
await Promise.resolve()
expect(writeText).toHaveBeenCalledWith(qr)
expect(texto()).toContain('Código copiado!')
vi.advanceTimersByTime(2500)
expect(texto()).not.toContain('Código copiado!')
}finally{delete navigator.clipboard}
})
it('troca o token sem desmontar nem perder a vigia',()=>{
api.fechar()
const saida=[]
const canal=criarCanal({enviar:b=>saida.push(new Uint8Array(b))})
registrarDoacao(canal)
canal.cutin({imageName:'midgard:canal'})
canal.receber({op:1})
const abrir=token=>canal.receber({op:2,nome:'doacao',token})
abrir(42)
raiz=document.getElementById('MidgardDoacao').shadowRoot
vi.advanceTimersByTime(600)
canal.receber({...valores,op:33,token:42})
canal.receber(detalhe(0))
vi.advanceTimersByTime(270000)
expect(saida.at(-1)[5]).toBe(4)
abrir(43)
expect(texto()).toContain('TESTE001')
canal.receber({...detalhe(1,qr),token:43})
expect(texto()).toContain('Aguardando pagamento')
canal.fimSessao()
})
