/* Comercial › Orçamentos e Auditoria (pedido do Chai, 03/12/2026).
   Solicitações de orçamento com cliente, prazo, valor, status, retorno, propostas (versões), e-mails e documentos.
   Dados em tabelas próprias do Supabase (pks.orcamentos, orc_emails, orc_propostas, orc_arquivos, orc_mov;
   supabase/comercial*.sql). Autor, data e trilha de alterações do orçamento são gravados pelo banco.
   Desde 04/12/2026 (3º pedido): número editável, e-mails e propostas podem ser alterados, e excluir apaga de verdade
   (sem histórico). Acesso: administrador ou telas orcamentos/orcaudit liberadas. */
(function(){
const M=window.MOD;if(!M||!M.registrar)return;
const API=()=>window.pksComercial||null;
const {cardK,brl,COLL,esperando,baixaCsv}=M;
const STATUS=['Recebida','Em elaboração','Enviada','Em negociação','Aprovada','Recusada','Cancelada'];
const ST_CL={'Recebida':'p-open','Em elaboração':'p-info','Enviada':'p-ready','Em negociação':'p-warn','Aprovada':'p-done','Recusada':'p-stop','Cancelada':'p-stop'};
const ABERTOS=['Recebida','Em elaboração','Enviada','Em negociação'],SEM_PROPOSTA=['Recebida','Em elaboração'];
const ORIGENS=['E-mail','Telefone','WhatsApp','Visita','Site','Outro'];
const TIPOS=['Molde','Injeção','Molde e injeção'],TIPO_DESC={'Molde':'Molde (fabricação)','Injeção':'Peça (injeção)','Molde e injeção':'Molde e injeção'};
const CATS=['Solicitação','Desenho','Contrato','Pedido do cliente','Outro'];
/* Proposta: molde = valor único; peça = faturamento mensal. */
const PTIPOS=['Molde','Peça','Molde e peça'],PT_DESC={'Molde':'Molde (valor único)','Peça':'Peça (faturamento mensal)','Molde e peça':'Molde e peça'};
const ptPadrao=t=>t==='Injeção'?'Peça':t==='Molde e injeção'?'Molde e peça':t==='Molde'?'Molde':'';
const temMolde=t=>t==='Molde'||t==='Molde e peça',temPeca=t=>t==='Peça'||t==='Molde e peça';
const CAMPOS={numero:'Número do orçamento',cliente:'Cliente',cnpj:'CNPJ',contato:'Contato',email:'E-mail',telefone:'Telefone',titulo:'Projeto',tipo_projeto:'Tipo de projeto',descricao:'Descrição',origem:'Origem',
  solicitado_em:'Solicitado em',prazo:'Prazo',valor:'Valor do projeto (molde)',valor_mensal:'Faturamento mensal (peça)',status:'Status',responsavel:'Responsável',retorno_em:'Data do retorno',retorno:'Retorno do cliente'};
const MAX_ARQ=10*1024*1024;
const C={lista:null,erro:null,carregando:false,aberto:null,det:null,aba:'dados',filtro:'abertos',q:'',nova:false,audit:null,auditPer:null,ouvindo:false,ocupado:false,editando:null,apagando:null};

/* ---------- utilidades ---------- */
/* Número do orçamento: o digitado pelo usuário; sem ele, ORC-0001. Aceita o id ou o próprio orçamento. */
const nOrc=x=>{const o=x&&typeof x==='object'?x:orc(x);return o?.numero||'ORC-'+String(o?.id??x).padStart(4,'0')};
const hoje=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const dBr=s=>s?String(s).slice(8,10)+'/'+String(s).slice(5,7)+'/'+String(s).slice(0,4):'';
const dhBr=s=>{if(!s)return'';const d=new Date(s);return isNaN(d)?'':d.toLocaleDateString('pt-BR')+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})};
const rs=v=>v==null||v===''?'–':'R$ '+brl(v);
const valOrc=o=>[o.valor!=null?rs(o.valor):'',o.valor_mensal!=null?rs(o.valor_mensal)+'/mês':''].filter(Boolean).join(' + ')||'–';
const numBr=v=>{v=String(v??'').trim();if(!v)return null;v=v.replace(/[R$\s]/g,'');if(v.includes(','))v=v.replace(/\./g,'').replace(',','.');const n=+v;return isFinite(n)?Math.round(n*100)/100:NaN};
const nome=e=>{e=String(e||'').toLowerCase();return (M.pessoas&&M.pessoas[e]?.nome)||e||'–'};
const tam=b=>b==null?'':b<1024?b+' B':b<1048576?(b/1024).toFixed(0)+' KB':(b/1048576).toFixed(1).replace('.',',')+' MB';
const diasAte=p=>Math.round((new Date(p+'T12:00')-new Date(hoje()+'T12:00'))/864e5);
const pill=s=>`<span class="pill ${ST_CL[s]||'p-open'}">${esc(s)}</span>`;
function prazoTag(o){if(!o.prazo||!SEM_PROPOSTA.includes(o.status))return'';const d=diasAte(o.prazo);
  return d<0?`<span class="pill p-stop">Vencido há ${-d} d</span>`:d===0?'<span class="pill p-warn">Vence hoje</span>':d<=3?`<span class="pill p-warn">Vence em ${d} d</span>`:''}
const casa=(t,q)=>!q||q.toLowerCase().split(/\s+/).every(p=>t.toLowerCase().includes(p));
const lerArq=f=>new Promise((ok,erro)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=erro;r.readAsDataURL(f)});
const ICO={mais:'<path d="M12 5v14M5 12h14"/>',down:'<path d="M12 4v11M7 10l5 5 5-5M5 19h14"/>',pdf:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',volta:'<path d="M15 6l-6 6 6 6"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;

/* ---------- dados ---------- */
async function carregarLista(){const A=API();if(!A||C.carregando)return;C.carregando=true;
  try{C.lista=await A.listar();C.erro=null}catch(e){C.erro=e.message}finally{C.carregando=false}
  if(!C.ouvindo&&!C.erro&&A.ouvir){C.ouvindo=true;A.ouvir(()=>{carregarLista();if(C.aberto)carregarDet(C.aberto,true);if(M.atual==='orcaudit'){C.audit=null;desenha()}})}
  desenha()}
async function carregarDet(id,quieto){try{const d=await API().detalhe(id);if(C.aberto===id){C.det=d;desenha()}}catch(e){if(!quieto)toast('Não foi possível abrir: '+e.message)}}
function desenha(){if(M.atual==='orcamentos')renderOrc();else if(M.atual==='orcaudit')renderAudit()}
const orc=id=>(C.lista||[]).find(o=>o.id===id);

/* ---------- tela: lista ---------- */
function semBanco(box){
  if(!API()){box.innerHTML=esperando('O módulo Comercial funciona no site do Sistema PKS, onde os orçamentos ficam guardados com a trilha de auditoria.');return true}
  if(C.erro==='SEM_TABELAS'){box.innerHTML=esperando('<b>O banco do Comercial ainda não foi ativado.</b><br>É preciso rodar uma vez o arquivo <code>pks-web/supabase/comercial.sql</code> no SQL Editor do Supabase.');return true}
  if(C.erro){box.innerHTML=esperando('Não foi possível carregar os orçamentos: '+esc(C.erro)+' <button type="button" class="bt" data-orc="recarregar">Tentar de novo</button>');return true}
  if(!C.lista){box.innerHTML=esperando('Carregando os orçamentos…');carregarLista();return true}
  return false}
function renderOrc(){const box=$('v-orcamentos');if(semBanco(box))return;
  if(C.aberto&&orc(C.aberto)){box.innerHTML=detalheHtml(orc(C.aberto));return}
  C.aberto=null;
  const L=C.lista,a=new Date().getFullYear()+'';
  const abertos=L.filter(o=>ABERTOS.includes(o.status)),somaV=r=>r.reduce((s,o)=>s+(+o.valor||0),0),somaM=r=>r.reduce((s,o)=>s+(+o.valor_mensal||0),0),
    soma=r=>{const m=somaM(r);return rs(somaV(r))+(m?' + '+rs(m)+'/mês':'')};
  const venc=L.filter(o=>SEM_PROPOSTA.includes(o.status)&&o.prazo&&diasAte(o.prazo)<0).length,
    prox=L.filter(o=>SEM_PROPOSTA.includes(o.status)&&o.prazo&&diasAte(o.prazo)>=0&&diasAte(o.prazo)<=7).length;
  const aguard=L.filter(o=>['Enviada','Em negociação'].includes(o.status));
  const doAno=L.filter(o=>String(o.retorno_em||o.atualizado_em||o.solicitado_em).slice(0,4)===a);
  const aprov=doAno.filter(o=>o.status==='Aprovada'),perd=doAno.filter(o=>o.status==='Recusada');
  const conv=aprov.length+perd.length?Math.round(aprov.length/(aprov.length+perd.length)*100)+'% de conversão':'sem retornos no ano';
  const F=L.filter(o=>(C.filtro==='todos'||(C.filtro==='abertos'&&ABERTOS.includes(o.status))||(C.filtro==='aprovados'&&o.status==='Aprovada')||(C.filtro==='perdidos'&&['Recusada','Cancelada'].includes(o.status)))
    &&casa(`${nOrc(o)} ${o.cliente} ${o.tipo_projeto||''} ${o.cnpj||''} ${o.contato||''} ${o.titulo} ${o.responsavel||''} ${o.status}`,C.q));
  let h=`<div class="kpis orc-kpis">${cardK('Em aberto',abertos.length.toLocaleString('pt-BR'),soma(abertos),'ord')}
    ${cardK('Prazo da proposta',venc+' vencido'+(venc===1?'':'s'),prox+' vence'+(prox===1?'':'m')+' em 7 dias','alerta','',venc?'neg':'')}
    ${cardK('Aguardando retorno',aguard.length.toLocaleString('pt-BR'),soma(aguard),'liq')}
    ${cardK('Aprovados em '+a,rs(somaV(aprov)),(somaM(aprov)?rs(somaM(aprov))+'/mês · ':'')+conv,'ok')}</div>
  <div class="nfa-painel orc-lista"><div class="orc-barra"><div class="seg" role="group" aria-label="Mostrar">${[['abertos','Em aberto'],['aprovados','Aprovados'],['perdidos','Recusados e cancelados'],['todos','Todos']].map(([k,l])=>`<button type="button" data-orcf="${k}" aria-pressed="${C.filtro===k}">${l}</button>`).join('')}</div>
    <label class="campo cresce"><span>Busca</span><input type="search" id="orcBusca" placeholder="Número, cliente, projeto, responsável" value="${esc(C.q)}"></label>
    <button type="button" class="bt" data-orc="csv">${svg('down')}Exportar Excel</button><button type="button" class="bt bt-red" data-orc="nova">${svg('mais')}Nova solicitação</button></div>`;
  h+=F.length?`<div class="scroll"><table class="compacto orc-tab"><thead><tr><th>Nº</th><th>Cliente</th><th>Projeto</th><th>Tipo</th><th>Solicitado</th><th>Prazo</th><th class="num">Valor</th><th>Status</th><th>Responsável</th><th>Retorno</th></tr></thead><tbody>
    ${F.map(o=>`<tr data-orcid="${o.id}" tabindex="0" role="button" title="Abrir ${esc(nOrc(o))}"><td class="mono">${esc(nOrc(o))}</td><td class="orc-cli">${esc(o.cliente)}</td><td class="orc-proj">${esc(o.titulo)}</td><td>${esc(TIPO_DESC[o.tipo_projeto]||'–')}</td><td>${dBr(o.solicitado_em)}</td><td>${dBr(o.prazo)} ${prazoTag(o)}</td><td class="num">${valOrc(o)}</td><td>${pill(o.status)}</td><td>${esc(o.responsavel||'')}</td><td class="orc-ret">${o.retorno_em?dBr(o.retorno_em)+' · ':''}${esc((o.retorno||'').slice(0,60))}</td></tr>`).join('')}</tbody></table></div>`
    :esperando(L.length?'Nenhum orçamento com esse filtro.':'Nenhuma solicitação de orçamento ainda. Use <b>Nova solicitação</b> para registrar a primeira.');
  h+='</div>';
  if(C.nova)h+=gaveta('Nova solicitação de orçamento',formDados({solicitado_em:hoje(),status:'Recebida',origem:'E-mail'},true));
  box.innerHTML=h}

/* ---------- formulários ---------- */
const inp=(k,o,tipo='text',extra='')=>`<label class="campo${['descricao','retorno'].includes(k)?' orc-largo':''}"><span>${CAMPOS[k]}${extra}</span>${tipo==='area'?`<textarea name="${k}" rows="3">${esc(o[k]??'')}</textarea>`
  :tipo==='tipo'?`<select name="${k}" required><option value="">Escolha…</option>${TIPOS.map(s=>`<option value="${s}" ${o[k]===s?'selected':''}>${TIPO_DESC[s]}</option>`).join('')}</select>`
  :tipo==='sel'?`<select name="${k}">${(k==='status'?STATUS:ORIGENS).map(s=>`<option ${o[k]===s?'selected':''}>${s}</option>`).join('')}</select>`
  :`<input name="${k}" type="${tipo}" value="${esc(VALS.includes(k)&&o[k]!=null?brl(o[k]):o[k]??'')}"${VALS.includes(k)?' inputmode="decimal" placeholder="0,00"':''}${k==='numero'?` placeholder="${o.id?esc('ORC-'+String(o.id).padStart(4,'0')):'Ex.: 2026-015'}"`:''}${['cliente','titulo'].includes(k)?' required':''}>`}</label>`;
const VALS=['valor','valor_mensal'];
function formDados(o,nova){return `<form class="orc-form" data-orcform="${nova?'nova':'dados'}">
  <fieldset><legend>Cliente</legend>${inp('cliente',o,'text',' *')}${inp('cnpj',o)}${inp('contato',o)}${inp('email',o,'email')}${inp('telefone',o,'tel')}</fieldset>
  <fieldset><legend>Solicitação</legend>${inp('numero',o)}${inp('titulo',o,'text',' *')}${inp('tipo_projeto',o,'tipo',' *')}${inp('origem',o,'sel')}${inp('solicitado_em',o,'date')}${inp('prazo',o,'date')}${inp('valor',o)}${inp('valor_mensal',o)}${inp('responsavel',o)}${inp('descricao',o,'area')}</fieldset>
  ${nova?'':`<fieldset><legend>Andamento</legend>${inp('status',o,'sel')}${inp('retorno_em',o,'date')}${inp('retorno',o,'area')}</fieldset>`}
  <div class="orc-acoes"><button type="submit" class="bt bt-red">${nova?'Registrar solicitação':'Salvar alterações'}</button>${nova?'<button type="button" class="bt" data-orc="fecha">Cancelar</button>':''}</div></form>`}
const gaveta=(t,corpo)=>`<div class="fpv-fundo" data-orc="fecha"></div><aside class="fpv-gav orc-gav" role="dialog" aria-modal="true" aria-label="${esc(t)}"><div class="fpv-gav-cab"><h3>${esc(t)}</h3><button type="button" class="bt" data-orc="fecha" aria-label="Fechar">✕</button></div>${corpo}</aside>`;
function lerForm(f){const o={};for(const el of f.elements){if(!el.name||el.type==='file'||el.type==='checkbox'||el.type==='radio'&&!el.checked)continue;let v=el.value.trim();o[el.name]=v===''?null:v}
  for(const k of VALS)if(k in o){const n=numBr(o[k]);if(Number.isNaN(n))throw new Error(CAMPOS[k]+': valor inválido.');o[k]=n}return o}

/* ---------- tela: detalhe ---------- */
/* Documentos da aba Documentos: só os adicionais (não são o arquivo de um e-mail nem de uma proposta). */
const adicionais=D=>{const usados=new Set([...D.emails,...D.propostas].map(x=>x.arquivo_id).filter(Boolean));return D.arquivos.filter(a=>!usados.has(a.id))};
function detalheHtml(o){const D=C.det;const n=k=>D?(k==='arquivos'?adicionais(D):D[k]).length:'…';
  const abas=[['dados','Dados'],['emails','E-mails ('+n('emails')+')'],['propostas','Proposta ('+n('propostas')+')'],['docs','Documentos ('+n('arquivos')+')'],['hist','Histórico ('+n('movs')+')']];
  let h=`<div class="orc-cab nfa-painel"><button type="button" class="bt" data-orc="volta">${svg('volta')}Orçamentos</button>
    <div class="orc-cab-t"><small class="muted mono">${esc(nOrc(o))} · solicitado em ${dBr(o.solicitado_em)} · registrado por ${esc(nome(o.criado_por))}</small><h3>${esc(o.cliente)} · ${esc(o.titulo)}</h3>
    <div class="orc-cab-i">${pill(o.status)} ${prazoTag(o)}${o.tipo_projeto?`<span>Tipo <b>${esc(TIPO_DESC[o.tipo_projeto])}</b></span>`:''}<span>Prazo <b>${dBr(o.prazo)||'–'}</b></span><span>Valor <b>${valOrc(o)}</b></span>${o.responsavel?`<span>Responsável <b>${esc(o.responsavel)}</b></span>`:''}</div></div>
    <label class="campo"><span>Mudar status</span><select data-orcst="${o.id}">${STATUS.map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}</select></label>
    <button type="button" class="bt" data-orc="dossie">${svg('pdf')}Dossiê PDF</button></div>
  <div class="seg orc-abas" role="tablist">${abas.map(([k,l])=>`<button type="button" role="tab" data-orcaba="${k}" aria-pressed="${C.aba===k}" aria-selected="${C.aba===k}">${l}</button>`).join('')}</div>
  <div class="nfa-painel orc-corpo">`;
  if(C.aba==='dados')h+=formDados(o,false);
  else if(!D)h+=esperando('Carregando…');
  else if(C.aba==='emails')h+=abaEmails(D);
  else if(C.aba==='propostas')h+=abaPropostas(o,D);
  else if(C.aba==='docs')h+=abaDocs(D);
  else h+=abaHist(D);
  return h+'</div>'}
const arqLink=(D,id)=>{const a=id&&D.arquivos.find(x=>x.id===id);return a?`<button type="button" class="lk" data-orcbaixa="${a.id}">${esc(a.nome)}</button>`:''};
/* Botões Alterar e Excluir; excluir pede confirmação na própria linha e apaga de verdade, sem histórico. */
const botoes=(tipo,id,alt=true)=>C.apagando===tipo+':'+id
  ?`<span class="orc-conf"><b>Excluir de vez?</b> <button type="button" class="bt bt-red orc-bt-exc" data-orcsim="${tipo}:${id}">Excluir</button><button type="button" class="bt" data-orc="naoapaga">Não</button></span>`
  :`<span class="orc-bts">${alt?`<button type="button" class="bt" data-orcedit="${tipo}:${id}">Alterar</button>`:''}<button type="button" class="bt orc-bt-exc" data-orcdel="${tipo}:${id}">Excluir</button></span>`;
const dtLocal=s=>{if(!s)return'';const d=new Date(s);return isNaN(d)?'':new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)};
function formEmail(e,D){const ed=!!e;e=e||{direcao:'recebido'};const ant=ed&&e.arquivo_id?arqLink(D,e.arquivo_id):'';
  return `<form class="orc-form" data-orcform="email"${ed?` data-id="${e.id}"`:''}><p class="small muted orc-largo">Anexe o e-mail em <b>.eml</b> (os campos se preenchem sozinhos), <b>.msg</b> ou <b>PDF</b> (Imprimir › Salvar como PDF), ou cole o conteúdo.</p>
  <label class="campo orc-largo"><span>${ant?'Trocar o arquivo do e-mail (atual: '+ant+')':'Arquivo do e-mail (.eml, .msg ou PDF, opcional)'}</span><input type="file" name="arq" accept=".eml,.msg,.pdf,message/rfc822,application/pdf" data-orceml></label>
  <fieldset class="orc-largo orc-dir"><legend>Direção</legend><label><input type="radio" name="direcao" value="recebido" ${e.direcao!=='enviado'?'checked':''}> Recebido do cliente</label><label><input type="radio" name="direcao" value="enviado" ${e.direcao==='enviado'?'checked':''}> Enviado pela PKS</label></fieldset>
  <label class="campo"><span>Data e hora do e-mail</span><input type="datetime-local" name="data_email" required value="${dtLocal(e.data_email)}"></label><label class="campo"><span>Assunto</span><input name="assunto" required value="${esc(e.assunto||'')}"></label>
  <label class="campo"><span>De</span><input name="de" value="${esc(e.de||'')}"></label><label class="campo"><span>Para</span><input name="para" value="${esc(e.para||'')}"></label><label class="campo"><span>Cc</span><input name="cc" value="${esc(e.cc||'')}"></label>
  <label class="campo orc-largo"><span>Mensagem</span><textarea name="corpo" rows="8">${esc(e.corpo||'')}</textarea></label>
  <div class="orc-acoes"><button type="submit" class="bt bt-red">${ed?'Salvar alterações':'Guardar e-mail'}</button>${ed?'<button type="button" class="bt" data-orc="naoedita">Cancelar</button>':''}</div></form>`}
function abaEmails(D){
  let h=`<details class="orc-novo"${D.emails.length?'':' open'}><summary class="bt">${svg('mais')}Registrar e-mail</summary>${formEmail(null,D)}</details>`;
  if(!D.emails.length)return h+esperando('Nenhum e-mail registrado.');
  return h+`<ol class="orc-emails">${D.emails.map(e=>C.editando==='email:'+e.id?`<li class="orc-email orc-editando">${formEmail(e,D)}</li>`
    :`<li class="orc-email ${e.direcao}"><div class="orc-email-cab"><span class="pill ${e.direcao==='recebido'?'p-info':'p-done'}">${e.direcao==='recebido'?'Recebido':'Enviado'}</span><b>${esc(e.assunto||'(sem assunto)')}</b><span class="muted small">${dhBr(e.data_email)}</span>${botoes('email',e.id)}</div>
    <div class="small muted">De: ${esc(e.de||'–')} · Para: ${esc(e.para||'–')}${e.cc?' · Cc: '+esc(e.cc):''}</div>
    <details><summary class="small">Ler mensagem</summary><pre class="orc-corpo-email">${esc(e.corpo||'')}</pre></details>
    <div class="small muted">Registrado por ${esc(nome(e.criado_por))} em ${dhBr(e.data_email)||dhBr(e.criado_em)}${e.arquivo_id?' · arquivo: '+arqLink(D,e.arquivo_id):''}</div></li>`).join('')}</ol>`}
function formProposta(o,p,ult,D){const ed=!!p,b=p||{};const t=b.tipo||ult?.tipo||ptPadrao(o.tipo_projeto);
  const vM=ed?b.valor:ult?ult.valor:o.valor,vP=ed?b.valor_mensal:ult?ult.valor_mensal:o.valor_mensal,ant=ed&&b.arquivo_id?arqLink(D,b.arquivo_id):'';
  const vis=ok=>ok?'':' style="display:none"';
  return `<form class="orc-form" data-orcform="proposta"${ed?` data-id="${b.id}"`:''}>${ed?`<p class="small muted orc-largo">Alterando a proposta V${b.versao}.</p>`:'<p class="small muted orc-largo">Cada proposta vira uma versão (V1, V2…); versões anteriores ficam guardadas.</p>'}
  <label class="campo"><span>A proposta é de *</span><select name="tipo" required data-orcpt><option value="">Escolha…</option>${PTIPOS.map(x=>`<option value="${x}" ${t===x?'selected':''}>${PT_DESC[x]}</option>`).join('')}</select></label>
  <label class="campo" data-pt="molde"${vis(temMolde(t))}><span>Valor do molde (uma vez)</span><input name="valor" inputmode="decimal" placeholder="0,00" value="${vM!=null?brl(vM):''}"></label>
  <label class="campo" data-pt="peca"${vis(temPeca(t))}><span>Faturamento mensal da peça (R$/mês)</span><input name="valor_mensal" inputmode="decimal" placeholder="0,00" value="${vP!=null?brl(vP):''}"></label>
  <label class="campo"><span>Validade</span><input type="date" name="validade" value="${esc(b.validade||'')}"></label><label class="campo"><span>Enviada ao cliente em</span><input type="date" name="enviada_em" value="${esc(ed?b.enviada_em||'':hoje())}"></label>
  <label class="campo"><span>Condição de pagamento</span><input name="cond_pagamento" value="${esc((ed?b:ult)?.cond_pagamento||'')}"></label><label class="campo"><span>Prazo de entrega</span><input name="prazo_entrega" value="${esc((ed?b:ult)?.prazo_entrega||'')}"></label>
  <label class="campo orc-largo"><span>Observações</span><textarea name="observacoes" rows="3">${esc(b.observacoes||'')}</textarea></label>
  <label class="campo orc-largo"><span>${ant?'Trocar o arquivo da proposta (atual: '+ant+')':'Arquivo da proposta (PDF)'}</span><input type="file" name="arq"></label>
  <label class="orc-largo small"><input type="checkbox" name="atualiza" ${ed?'':'checked'}> Levar o valor para o orçamento${ed?'':' e mudar o status para Enviada'}</label>
  <div class="orc-acoes"><button type="submit" class="bt bt-red">${ed?'Salvar alterações':'Guardar proposta'}</button>${ed?'<button type="button" class="bt" data-orc="naoedita">Cancelar</button>':''}</div></form>`}
function abaPropostas(o,D){
  const ult=D.propostas[D.propostas.length-1],pe=C.editando?.startsWith('proposta:')&&D.propostas.find(p=>'proposta:'+p.id===C.editando);
  let h=pe?`<div class="orc-editando">${formProposta(o,pe,ult,D)}</div>`:`<details class="orc-novo"${D.propostas.length?'':' open'}><summary class="bt">${svg('mais')}${D.propostas.length?'Nova versão da proposta':'Registrar proposta'}</summary>${formProposta(o,null,ult,D)}</details>`;
  if(!D.propostas.length)return h+esperando('Nenhuma proposta registrada.');
  return h+`<div class="scroll"><table class="compacto"><thead><tr><th>Versão</th><th>Tipo</th><th class="num">Molde (uma vez)</th><th class="num">Peça (mensal)</th><th>Enviada em</th><th>Validade</th><th class="orc-pag">Pagamento</th><th>Entrega</th><th>Observações</th><th>Arquivo</th><th>Registrada</th><th></th></tr></thead><tbody>
  ${D.propostas.map(p=>`<tr${p===ult?' class="orc-atual"':''}><td><b>V${p.versao}</b>${p===ult?' <span class="pill p-done">atual</span>':''}</td><td>${esc(p.tipo||'–')}</td><td class="num">${p.valor!=null?rs(p.valor):'–'}</td><td class="num">${p.valor_mensal!=null?rs(p.valor_mensal)+'/mês':'–'}</td><td>${dBr(p.enviada_em)}</td><td>${dBr(p.validade)}</td><td class="orc-pag"><div title="${esc(p.cond_pagamento||'')}">${esc(p.cond_pagamento||'')}</div></td><td>${esc(p.prazo_entrega||'')}</td><td class="orc-obs">${esc(p.observacoes||'')}</td><td>${arqLink(D,p.arquivo_id)}</td><td class="small">${esc(nome(p.criado_por))}<br>${dBr(p.enviada_em)||dhBr(p.criado_em)}</td><td>${botoes('proposta',p.id)}</td></tr>`).join('')}</tbody></table></div>`}
function abaDocs(D){
  let h=`<form class="orc-form orc-up" data-orcform="docs"><label class="campo"><span>Tipo de documento</span><select name="categoria">${CATS.map(c=>`<option>${c}</option>`).join('')}</select></label>
    <label class="campo"><span>Data do documento</span><input type="date" name="data_doc" title="Em branco: a data do próprio arquivo"></label>
    <label class="campo cresce"><span>Arquivos (até 10 MB cada)</span><input type="file" name="arq" multiple required></label><div class="orc-acoes"><button type="submit" class="bt bt-red">Enviar</button></div></form>
    <p class="small muted">Documentos adicionais do orçamento (desenho, contrato, pedido…). Os arquivos de e-mails e propostas ficam nas abas deles. Data em branco: vale a data do próprio arquivo.</p>`;
  const L=adicionais(D);
  h+=L.length?`<div class="scroll"><table class="compacto"><thead><tr><th>Arquivo</th><th>Tipo</th><th>Data do documento</th><th class="num">Tamanho</th><th>Registrado por</th><th>SHA-256</th><th></th></tr></thead><tbody>
  ${L.map(a=>`<tr><td><button type="button" class="lk" data-orcbaixa="${a.id}">${esc(a.nome)}</button></td><td>${esc(a.categoria)}</td><td>${a.data_doc?dBr(a.data_doc):dhBr(a.criado_em)}</td><td class="num">${tam(a.tamanho)}</td><td>${esc(nome(a.criado_por))}</td><td class="mono small" title="${esc(a.sha256||'')}">${esc((a.sha256||'').slice(0,16))}…</td><td>${botoes('arquivo',a.id,false)}</td></tr>`).join('')}</tbody></table></div>`:esperando('Nenhum documento adicional.');
  return h}
/* Texto de uma movimentação, para a tela, o PDF e o Excel */
function movTexto(m){const d=m.detalhe||{},v=(k,x)=>x==null||x===''?'(vazio)':(k==='valor'||k==='valor_mensal')?rs(x):/_em$|^prazo$/.test(k)&&/^\d{4}-\d\d-\d\d$/.test(x)?dBr(x):String(x);
  switch(m.acao){
    case'criado':return `Solicitação registrada: ${d.cliente||''} · ${d.titulo||''}${d.valor!=null?' · '+rs(d.valor):''}${d.prazo?' · prazo '+dBr(d.prazo):''}`;
    case'status':case'alterado':return Object.entries(d).map(([k,x])=>`${CAMPOS[k]||k}: ${v(k,x?.antes)} → ${v(k,x?.depois)}`).join(' · ');
    case'email':return `E-mail ${d.direcao==='enviado'?'enviado':'recebido'}: ${d.assunto||'(sem assunto)'}${d.data?' ('+dhBr(d.data)+')':''}`;
    case'proposta':return `Proposta V${d.versao}: ${[d.valor!=null?rs(d.valor):'',d.valor_mensal!=null?rs(d.valor_mensal)+'/mês':''].filter(Boolean).join(' + ')||'–'}${d.validade?' · validade '+dBr(d.validade):''}${d.enviada_em?' · enviada em '+dBr(d.enviada_em):''}`;
    case'documento':return `Documento guardado: ${d.nome} (${d.categoria}, ${tam(d.tamanho)}) · SHA-256 ${String(d.sha256||'').slice(0,16)}…`;
    case'comentario':return d.texto||'';
    default:return JSON.stringify(d)}}
const ACAO={criado:'Criação',status:'Status',alterado:'Alteração',email:'E-mail',proposta:'Proposta',documento:'Documento',comentario:'Comentário'};
function abaHist(D){
  return `<form class="orc-form orc-coment" data-orcform="coment"><label class="campo cresce"><span>Comentário no histórico</span><input name="texto" required placeholder="Ex.: cliente pediu revisão do prazo por telefone"></label><div class="orc-acoes"><button type="submit" class="bt bt-red">Registrar</button></div></form>
  <p class="small muted">Gravado pelo banco a cada mudança. Não pode ser alterado nem apagado.</p>
  <ol class="orc-hist">${[...D.movs].reverse().map(m=>`<li><span class="orc-h-q">${dhBr(m.em)}<br><b>${esc(nome(m.por))}</b></span><span class="pill ${m.acao==='comentario'?'p-info':m.acao==='status'?'p-ready':'p-open'}">${ACAO[m.acao]||esc(m.acao)}</span><span class="orc-h-t">${esc(movTexto(m))}</span></li>`).join('')}</ol>`}

/* ---------- e-mail .eml ---------- */
function decBytes(bin,cs){const b=Uint8Array.from(bin,c=>c.charCodeAt(0)&255);try{return new TextDecoder(cs||'utf-8').decode(b)}catch{return new TextDecoder('utf-8').decode(b)}}
const qp=s=>s.replace(/=\r?\n/g,'').replace(/=([0-9A-F]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
const palavra=s=>s.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=\s*(?==\?)/gi,'=?$1?$2?$3?=').replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi,(_,cs,t,x)=>{try{return decBytes(t.toUpperCase()==='B'?atob(x):qp(x.replace(/_/g,' ')),cs)}catch{return x}});
function cabec(txt){const H={};txt.replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/).forEach(l=>{const i=l.indexOf(':');if(i>0){const k=l.slice(0,i).trim().toLowerCase();if(!(k in H))H[k]=l.slice(i+1).trim()}});return H}
const param=(v,p)=>{const m=new RegExp(p+'\\s*=\\s*"?([^";]+)"?','i').exec(v||'');return m?m[1]:''};
function parte(bin){const i=bin.search(/\r?\n\r?\n/);const H=cabec(i<0?bin:bin.slice(0,i));let corpo=i<0?'':bin.slice(i).replace(/^\r?\n\r?\n/,'');
  const ct=H['content-type']||'text/plain',te=(H['content-transfer-encoding']||'').toLowerCase();
  if(/^multipart\//i.test(ct)){const bd=param(ct,'boundary');const partes=corpo.split('--'+bd).slice(1).filter(p=>!/^--/.test(p)).map(parte);
    return {H,texto:(partes.find(p=>p.tipo==='text/plain'&&p.texto)||partes.find(p=>p.texto)||{}).texto||'',tipo:'multipart'}}
  if(/attachment/i.test(H['content-disposition']||''))return {H,texto:'',tipo:'anexo'};
  if(te==='base64')corpo=atob(corpo.replace(/\s/g,''));else if(te==='quoted-printable')corpo=qp(corpo);
  let t=decBytes(corpo,param(ct,'charset'));const tipo=(ct.split(';')[0]||'').trim().toLowerCase();
  if(tipo==='text/html'){const d=new DOMParser().parseFromString(t,'text/html');d.querySelectorAll('br').forEach(b=>b.replaceWith('\n'));d.querySelectorAll('p,div,tr').forEach(b=>b.append('\n'));t=(d.body?.textContent||'').replace(/\n{3,}/g,'\n\n')}
  else if(!/^text\//.test(tipo))t='';
  return {H,texto:t.trim(),tipo}}
async function lerEml(f){const bin=await new Promise((ok,er)=>{const r=new FileReader();r.onload=()=>{const b=new Uint8Array(r.result);let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));ok(s)};r.onerror=er;r.readAsArrayBuffer(f)});
  const p=parte(bin),H=p.H,d=new Date(H.date||'');
  const local=isNaN(d)?'':new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);
  return {de:palavra(H.from||''),para:palavra(H.to||''),cc:palavra(H.cc||''),assunto:palavra(H.subject||''),data_email:local,corpo:p.texto}}

/* ---------- ações ---------- */
async function trava(fn){if(C.ocupado)return;C.ocupado=true;document.body.style.cursor='progress';try{await fn()}catch(e){toast(e.message==='SEM_TABELAS'?'O banco do Comercial ainda não foi ativado.':/orcamentos_numero/.test(e.message)?'Já existe um orçamento com esse número.':'Não foi possível gravar: '+e.message)}finally{C.ocupado=false;document.body.style.cursor=''}}
/* data_doc: data do documento (do e-mail, da proposta, a digitada ou a do próprio arquivo), mostrada no lugar da data do envio. */
const dataArq=f=>{const d=new Date(f.lastModified||Date.now());return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
async function subir(id,f,categoria,data_doc){if(f.size>MAX_ARQ)throw new Error(`${f.name} tem mais de 10 MB.`);
  return API().arquivo({orcamento_id:id,categoria,nome:f.name,tipo:f.type||'',conteudo:await lerArq(f),data_doc:data_doc||dataArq(f)})}
/* Levar o valor da proposta ao orçamento (só o que a proposta tem: molde e/ou mensal). */
function levar(o0,tipo,v,vm,pt){if(temMolde(tipo)&&v!=null&&+o0.valor!==v)pt.valor=v;if(temPeca(tipo)&&vm!=null&&+o0.valor_mensal!==vm)pt.valor_mensal=vm;return pt}
async function enviarForm(f){const k=f.dataset.orcform,A=API();
  await trava(async()=>{
    if(k==='nova'){const o=lerForm(f);if(!o.cliente||!o.titulo)throw new Error('Preencha cliente e projeto.');if(!o.tipo_projeto)throw new Error('Escolha se o projeto é de molde, de peça (injeção) ou os dois.');const r=await A.criar(o);C.nova=false;C.lista=[r,...C.lista];C.aberto=r.id;C.aba='docs';C.det=null;desenha();carregarDet(r.id);toast(nOrc(r.id)+' registrado. Guarde aqui a solicitação do cliente.');return}
    const id=C.aberto,o0=orc(id);
    if(k==='dados'){const o=lerForm(f),p={};for(const [c,v] of Object.entries(o)){const a=o0[c]==null?null:VALS.includes(c)?+o0[c]:String(o0[c]);if(a!==v)p[c]=v}
      if(!o.cliente||!o.titulo)throw new Error('Cliente e projeto não podem ficar vazios.');if(!o.tipo_projeto)throw new Error('Escolha o tipo de projeto.');
      if(!Object.keys(p).length){toast('Nada mudou.');return}const r=await A.alterar(id,p);Object.assign(o0,r);toast('Alterações salvas e registradas no histórico.');carregarDet(id,true);desenha();return}
    const ed=f.dataset.id?+f.dataset.id:null;
    if(k==='email'){const o=lerForm(f);const arq=f.arq.files[0];if(!o.assunto||!o.data_email)throw new Error('Preencha data e assunto.');
      const reg={direcao:o.direcao,data_email:new Date(o.data_email).toISOString(),de:o.de,para:o.para,cc:o.cc,assunto:o.assunto,corpo:o.corpo};
      const velho=ed?C.det.emails.find(e=>e.id===ed)?.arquivo_id:null;
      if(arq)reg.arquivo_id=(await subir(id,arq,'E-mail',o.data_email.slice(0,10))).id;
      if(ed){await A.alterarEmail(ed,reg);if(arq&&velho)await A.apagar('arquivo',velho);C.editando=null;toast('E-mail alterado.')}
      else{await A.email({orcamento_id:id,...reg});toast('E-mail guardado.')}}
    if(k==='proposta'){const o=lerForm(f),arq=f.arq.files[0],t=o.tipo;if(!t)throw new Error('Escolha se a proposta é de molde, de peça ou os dois.');
      const v=temMolde(t)?numBr(o.valor):null,vm=temPeca(t)?numBr(o.valor_mensal):null;
      if(temMolde(t)&&(v==null||Number.isNaN(v)))throw new Error('Informe o valor do molde.');if(temPeca(t)&&(vm==null||Number.isNaN(vm)))throw new Error('Informe o faturamento mensal da peça.');
      const reg={tipo:t,valor:v,valor_mensal:vm,validade:o.validade,enviada_em:o.enviada_em,cond_pagamento:o.cond_pagamento,prazo_entrega:o.prazo_entrega,observacoes:o.observacoes};
      const velho=ed?C.det.propostas.find(p=>p.id===ed)?.arquivo_id:null;
      if(arq)reg.arquivo_id=(await subir(id,arq,'Proposta',o.enviada_em)).id;
      const p=ed?await A.alterarProposta(ed,reg):await A.proposta({orcamento_id:id,...reg});if(ed&&arq&&velho)await A.apagar('arquivo',velho);
      if(f.atualiza.checked){const pt=levar(o0,t,v,vm,{});if(!ed&&o.enviada_em&&SEM_PROPOSTA.includes(o0.status))pt.status='Enviada';if(Object.keys(pt).length)Object.assign(o0,await A.alterar(id,pt))}
      C.editando=null;toast('Proposta V'+p.versao+(ed?' alterada.':' guardada.'))}
    if(k==='docs'){const fs=[...f.arq.files];if(!fs.length)return;const dd=f.data_doc.value||null;for(const x of fs)await subir(id,x,f.categoria.value,dd);toast(fs.length===1?'Documento guardado.':fs.length+' documentos guardados.')}
    if(k==='coment'){const t=f.texto.value.trim();if(!t)return;await A.comentar(id,t);toast('Comentário registrado.')}
    await carregarDet(id);desenha()})}
async function apagarItem(chave){const [tipo,x]=chave.split(':'),id=C.aberto;
  await trava(async()=>{await API().apagar(tipo,+x);C.apagando=null;toast(tipo==='arquivo'?'Documento excluído.':tipo==='email'?'E-mail excluído.':'Proposta excluída.');await carregarDet(id);desenha()})}
async function baixar(aid){await trava(async()=>{const a=await API().baixar(aid);const bin=atob(a.conteudo),b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
  const u=URL.createObjectURL(new Blob([b],{type:a.tipo||'application/octet-stream'})),l=document.createElement('a');l.href=u;l.download=a.nome;document.body.appendChild(l);l.click();setTimeout(()=>{URL.revokeObjectURL(u);l.remove()},1500)})}
const csvQ=v=>typeof v==='number'?String(v).replace('.',','):'"'+String(v??'').replace(/"/g,'""')+'"',csvL=a=>a.map(csvQ).join(';'),CRLF=String.fromCharCode(13,10);
function csvLista(){const L=C.lista||[];
  baixaCsv('orcamentos-pks.csv',String.fromCharCode(65279)+[csvL(['Nº','Cliente','CNPJ','Contato','E-mail','Telefone','Projeto','Tipo de projeto','Origem','Solicitado em','Prazo','Valor do molde','Faturamento mensal','Status','Responsável','Data do retorno','Retorno','Registrado por','Registrado em','Última alteração','Alterado por']),
    ...L.map(o=>csvL([nOrc(o),o.cliente,o.cnpj,o.contato,o.email,o.telefone,o.titulo,TIPO_DESC[o.tipo_projeto]||'',o.origem,dBr(o.solicitado_em),dBr(o.prazo),o.valor==null?'':+o.valor,o.valor_mensal==null?'':+o.valor_mensal,o.status,o.responsavel,dBr(o.retorno_em),o.retorno,nome(o.criado_por),dhBr(o.criado_em),dhBr(o.atualizado_em),o.atualizado_por?nome(o.atualizado_por):'']))].join(CRLF))}
/* Dossiê: só os registros guardados (e-mails, propostas e documentos adicionais), com a data de cada documento. */
function dossie(){const o=orc(C.aberto),D=C.det;if(!o||!D){toast('Aguarde carregar o orçamento.');return}
  const ad=adicionais(D),an=(id)=>{const a=id&&D.arquivos.find(x=>x.id===id);return a?esc(a.nome):''};
  const h=`<header><h1>Dossiê do orçamento ${esc(nOrc(o))}</h1><p>${esc(o.cliente)} · ${esc(o.titulo)}${o.tipo_projeto?' · '+esc(TIPO_DESC[o.tipo_projeto]):''} · emitido em ${dhBr(new Date().toISOString())}</p></header>
  <h2>E-mails</h2>${D.emails.length?D.emails.map(e=>`<div class="orc-pdf-email"><b>${e.direcao==='recebido'?'Recebido':'Enviado'} · ${dhBr(e.data_email)} · ${esc(e.assunto||'')}</b><br><small>De: ${esc(e.de||'')} · Para: ${esc(e.para||'')}${e.cc?' · Cc: '+esc(e.cc):''}${e.arquivo_id?' · arquivo: '+an(e.arquivo_id):''} · registrado por ${esc(nome(e.criado_por))}</small><pre>${esc(e.corpo||'')}</pre></div>`).join(''):'<p>Nenhum.</p>'}
  <h2>Propostas</h2>${D.propostas.length?`<table><thead><tr><th>Versão</th><th>Tipo</th><th class="num">Molde (uma vez)</th><th class="num">Peça (mensal)</th><th>Enviada em</th><th>Validade</th><th>Pagamento</th><th>Entrega</th><th>Arquivo</th><th>Registrada por</th></tr></thead><tbody>${D.propostas.map(p=>`<tr><td>V${p.versao}</td><td>${esc(p.tipo||'')}</td><td class="num">${p.valor!=null?rs(p.valor):''}</td><td class="num">${p.valor_mensal!=null?rs(p.valor_mensal)+'/mês':''}</td><td>${dBr(p.enviada_em)}</td><td>${dBr(p.validade)}</td><td>${esc(p.cond_pagamento||'')}</td><td>${esc(p.prazo_entrega||'')}</td><td>${an(p.arquivo_id)}</td><td>${esc(nome(p.criado_por))}</td></tr>${p.observacoes?`<tr><td></td><td colspan="9"><small>${esc(p.observacoes)}</small></td></tr>`:''}`).join('')}</tbody></table>`:'<p>Nenhuma.</p>'}
  <h2>Documentos</h2>${ad.length?`<table><thead><tr><th>Arquivo</th><th>Tipo</th><th>Data do documento</th><th class="num">Tamanho</th><th>Registrado por</th><th>SHA-256</th></tr></thead><tbody>${ad.map(a=>`<tr><td>${esc(a.nome)}</td><td>${esc(a.categoria)}</td><td>${a.data_doc?dBr(a.data_doc):dhBr(a.criado_em)}</td><td class="num">${tam(a.tamanho)}</td><td>${esc(nome(a.criado_por))}</td><td class="mono">${esc(a.sha256||'')}</td></tr>`).join('')}</tbody></table>`:'<p>Nenhum.</p>'}
  <footer>Sistema PKS · Comercial.</footer>`;
  document.getElementById('relPrint')?.remove();const d=document.createElement('div');d.id='relPrint';d.innerHTML=h;document.body.appendChild(d);document.body.classList.add('imprime-rel');
  const tit=document.title;document.title='dossie-'+nOrc(o).toLowerCase().replace(/[^a-z0-9-]+/g,'-');const fim=()=>{document.body.classList.remove('imprime-rel');d.remove();document.title=tit;removeEventListener('afterprint',fim)};addEventListener('afterprint',fim);setTimeout(()=>window.print(),50)}

/* ---------- tela: auditoria ---------- */
function renderAudit(){const box=$('v-orcaudit');if(semBanco(box))return;
  const P=C.auditPer||(C.auditPer={de:new Date().getFullYear()+'-01-01',ate:hoje(),acao:'todas',por:'todos',q:''});
  if(!C.audit){box.innerHTML=esperando('Carregando as movimentações…');const ate=new Date(P.ate+'T00:00');ate.setDate(ate.getDate()+1);
    API().movs(new Date(P.de+'T00:00').toISOString(),ate.toISOString()).then(r=>{C.audit=r;if(M.atual==='orcaudit')renderAudit()}).catch(e=>{C.erro=e.message;renderAudit()});return}
  const pes=[...new Set(C.audit.map(m=>m.por))].sort(COLL.compare);
  const F=C.audit.filter(m=>(P.acao==='todas'||m.acao===P.acao)&&(P.por==='todos'||m.por===P.por)&&casa(`${nOrc(m.orcamento_id)} ${orc(m.orcamento_id)?.cliente||''} ${movTexto(m)}`,P.q));
  C._auditF=F;
  box.innerHTML=`<div class="nfa-painel"><div class="orc-barra">
    <label class="campo"><span>De</span><input type="date" data-orcap="de" value="${P.de}"></label><label class="campo"><span>Até</span><input type="date" data-orcap="ate" value="${P.ate}"></label>
    <label class="campo"><span>Ação</span><select data-orcap="acao"><option value="todas">Todas</option>${Object.entries(ACAO).map(([k,l])=>`<option value="${k}" ${P.acao===k?'selected':''}>${l}</option>`).join('')}</select></label>
    <label class="campo"><span>Pessoa</span><select data-orcap="por"><option value="todos">Todas</option>${pes.map(p=>`<option value="${esc(p)}" ${P.por===p?'selected':''}>${esc(nome(p))}</option>`).join('')}</select></label>
    <label class="campo cresce"><span>Busca</span><input type="search" id="orcAudQ" data-orcap="q" placeholder="Orçamento, cliente ou texto" value="${esc(P.q)}"></label>
    <button type="button" class="bt" data-orc="auditcsv">${svg('down')}Exportar Excel</button></div>
    <p class="small muted">${F.length.toLocaleString('pt-BR')} movimentaç${F.length===1?'ão':'ões'} · gravadas pelo banco no momento da ação, com o usuário logado; não podem ser alteradas nem apagadas.</p>
    ${F.length?`<div class="scroll"><table class="compacto orc-tab"><thead><tr><th>Quando</th><th>Quem</th><th>Orçamento</th><th>Ação</th><th>Detalhe</th></tr></thead><tbody>
    ${F.slice(0,1000).map(m=>`<tr data-orcvai="${m.orcamento_id}" tabindex="0" role="button" title="Abrir ${esc(nOrc(m.orcamento_id))}"><td>${dhBr(m.em)}</td><td>${esc(nome(m.por))}</td><td class="mono">${esc(nOrc(m.orcamento_id))} <span class="muted">${esc(orc(m.orcamento_id)?.cliente||'')}</span></td><td>${ACAO[m.acao]||esc(m.acao)}</td><td class="orc-det">${esc(movTexto(m))}</td></tr>`).join('')}</tbody></table></div>${F.length>1000?'<p class="small muted">Mostrando as 1.000 mais recentes; o Excel traz todas.</p>':''}`:esperando('Nenhuma movimentação no período.')}</div>`}
function csvAudit(){const F=C._auditF||[];
  baixaCsv('auditoria-orcamentos-pks.csv',String.fromCharCode(65279)+[csvL(['Data e hora','Usuário','Orçamento','Cliente','Ação','Detalhe']),...F.map(m=>csvL([dhBr(m.em),m.por,nOrc(m.orcamento_id),orc(m.orcamento_id)?.cliente||'',ACAO[m.acao]||m.acao,movTexto(m)]))].join(CRLF))}

/* ---------- eventos ---------- */
const naTela=e=>e.target.closest('#v-orcamentos,#v-orcaudit');
document.addEventListener('click',e=>{if(!naTela(e))return;const t=e.target;
  const b=t.closest('[data-orc]');
  if(b){const a=b.dataset.orc;
    if(a==='nova'){C.nova=true;renderOrc();setTimeout(()=>document.querySelector('.orc-gav input[name=cliente]')?.focus(),0)}
    else if(a==='fecha'){C.nova=false;renderOrc()}
    else if(a==='volta'){C.aberto=null;C.det=null;renderOrc()}
    else if(a==='recarregar'){C.erro=null;C.lista=null;C.audit=null;desenha()}
    else if(a==='naoapaga'){C.apagando=null;renderOrc()}
    else if(a==='naoedita'){C.editando=null;renderOrc()}
    else if(a==='csv')csvLista();else if(a==='auditcsv')csvAudit();else if(a==='dossie')dossie();
    return}
  const f=t.closest('[data-orcf]');if(f){C.filtro=f.dataset.orcf;renderOrc();return}
  const ab=t.closest('[data-orcaba]');if(ab){C.aba=ab.dataset.orcaba;C.editando=null;C.apagando=null;renderOrc();return}
  const ed=t.closest('[data-orcedit]');if(ed){C.editando=ed.dataset.orcedit;C.apagando=null;renderOrc();setTimeout(()=>document.querySelector('.orc-editando')?.scrollIntoView({block:'center'}),0);return}
  const dl=t.closest('[data-orcdel]');if(dl){C.apagando=dl.dataset.orcdel;renderOrc();return}
  const sm=t.closest('[data-orcsim]');if(sm){apagarItem(sm.dataset.orcsim);return}
  const bx=t.closest('[data-orcbaixa]');if(bx){baixar(+bx.dataset.orcbaixa);return}
  const r=t.closest('tr[data-orcid]');if(r){abrir(+r.dataset.orcid);return}
  const v=t.closest('tr[data-orcvai]');if(v){C._abrir=+v.dataset.orcvai;location.hash='#orcamentos'}});
function abrir(id,aba='dados'){C.editando=null;C.apagando=null;C.aberto=id;C.aba=aba;C.det=null;C.nova=false;renderOrc();scrollTo(0,0);carregarDet(id)}
document.addEventListener('keydown',e=>{if(!naTela(e))return;
  if(e.key==='Escape'&&C.nova){C.nova=false;renderOrc();return}
  if(e.key==='Enter'){const r=e.target.closest('tr[data-orcid],tr[data-orcvai]');if(r){e.preventDefault();r.click()}}});
document.addEventListener('submit',e=>{const f=e.target.closest('form[data-orcform]');if(!f)return;e.preventDefault();enviarForm(f)});
document.addEventListener('input',e=>{if(e.target.id==='orcBusca'){C.q=e.target.value;clearTimeout(C._qt);C._qt=setTimeout(()=>{renderOrc();const n=$('orcBusca');if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length)}},250)}
  if(e.target.id==='orcAudQ'){C.auditPer.q=e.target.value;clearTimeout(C._qt);C._qt=setTimeout(()=>{renderAudit();const n=$('orcAudQ');if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length)}},250)}});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.dataset.orcst){const id=+t.dataset.orcst,o=orc(id),s=t.value;if(!o||o.status===s)return;
    await trava(async()=>{Object.assign(o,await API().alterar(id,{status:s}));toast('Status: '+s+'. Registrado no histórico.');await carregarDet(id,true)});desenha();return}
  if(t.dataset.orcap&&t.dataset.orcap!=='q'){const k=t.dataset.orcap;C.auditPer[k]=t.value;if(k==='de'||k==='ate'){if(!t.value)return;C.audit=null}renderAudit();return}
  if(t.matches('[data-orcpt]')){const fm=t.form;fm.querySelector('[data-pt=molde]').style.display=temMolde(t.value)?'':'none';fm.querySelector('[data-pt=peca]').style.display=temPeca(t.value)?'':'none';return}
  if(t.matches('[data-orceml]')){const f=t.files[0];if(!f)return;if(!/\.eml$/i.test(f.name)){const a=t.form.elements.assunto;if(!a.value)a.value=f.name.replace(/\.[^.]+$/,'');toast('Arquivo anexado. Preencha data, direção e quem enviou.');return}
    try{const x=await lerEml(f),fm=t.form;for(const k of ['de','para','cc','assunto','data_email','corpo'])if(x[k])fm.elements[k].value=x[k];toast('E-mail lido do arquivo. Confira a direção e guarde.')}catch{toast('Não foi possível ler o arquivo; preencha os campos.')}}});

/* Ao trocar de aba e voltar, a tela abre do começo (regra geral do sistema). */
M.registrar('orcamentos',()=>{if(C._aba!=='orcamentos'){Object.assign(C,{editando:null,apagando:null,aberto:null,det:null,filtro:'abertos',q:'',nova:false,aba:'dados'})}C._aba='orcamentos';
  if(C._abrir){const id=C._abrir;C._abrir=null;abrir(id,'hist');return}renderOrc()});
M.registrar('orcaudit',()=>{if(C._aba!=='orcaudit')C.auditPer=null;C._aba='orcaudit';C.audit=null;renderAudit()});
/* para o teste local */
M._comercial={C,lerEml,parte,movTexto};
})();
