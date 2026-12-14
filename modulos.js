/* Módulos Cadastros, Entradas NF-e, Faturamento, Estruturas, Roteiro e Contabilidade.
   Usa os utilitários da página (S, $, esc, money, qty, dt, toast). Dados em dados/*.json; custos manuais e DRE no banco. */
(function(){
const M={dados:{},carregando:{},est:{},ui:{},custosManuais:{},dreValores:{},classif:{},form:{},dbOk:false};
window.MOD=M;

/* ---------- utilidades ---------- */
const brl=v=>(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
/* Regra geral: no máximo duas casas decimais em todas as telas. */
const num=(v,d=2)=>(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:Math.min(d,2)});
const pct=v=>isFinite(v)?(v*100).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%':'–';
const COLL=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
const ano=new Date().getFullYear();
const hojeISO=new Date().toISOString().slice(0,10);
function ui(k,def){if(!(k in M.ui))M.ui[k]=typeof def==='function'?def():def;return M.ui[k]}

async function carregar(nome){
  if(M.dados[nome])return M.dados[nome];
  if(!M.carregando[nome])M.carregando[nome]=fetch('dados/'+nome+'.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(j=>{M.dados[nome]=j;if(nome==='estruturas'||nome==='roteiro')estrAplica();return j});
  return M.carregando[nome];
}
const linhasDe=j=>j.linhas.map(r=>Object.fromEntries(j.colunas.map((c,i)=>[c,r[i]])));

/* CFOP: classifica a operação. Receita conta no faturamento; retorno devolve material do cliente; remessa gera retorno depois. */
function tipoCfop(c){
  const s=String(c||'').slice(1);
  if(['101','102','103','104','105','106','109','110','111','116','117','118','119','120','122','123','124','125','401','402','403','405','551'].includes(s))return {t:'Receita',ret:'Não',cl:'p-done'};
  if(['902','903','906','907','913','916','921','925'].includes(s))return {t:'Retorno',ret:'É retorno',cl:'p-info'};
  if(['901','905','908','910','911','912','914','915','917','920','924','949'].includes(s))return {t:'Remessa',ret:s==='949'?'Conferir':'Sim',cl:'p-warn'};
  if(['201','202','208','209','210','410','411','412','413','503','553','556','660','661','662'].includes(s))return {t:'Devolução',ret:'Não',cl:'p-stop'};
  return {t:'Outra',ret:'Conferir',cl:'p-open'};
}
const CFOP_DESC={'5101':'Venda de produção do estabelecimento','6101':'Venda de produção do estabelecimento (fora do estado)','5102':'Venda de mercadoria adquirida','6102':'Venda de mercadoria adquirida (fora do estado)',
'5124':'Industrialização efetuada para outra empresa','6124':'Industrialização efetuada para outra empresa (fora do estado)','5125':'Industrialização para outra empresa, quando a mercadoria não transitar',
'5901':'Remessa para industrialização por encomenda','6901':'Remessa para industrialização (fora do estado)','5902':'Retorno de mercadoria usada na industrialização por encomenda','6902':'Retorno de mercadoria usada na industrialização (fora do estado)',
'5903':'Retorno de mercadoria recebida para industrialização e não aplicada','6903':'Retorno não aplicado (fora do estado)','5915':'Remessa para conserto','5916':'Retorno de conserto','5949':'Outra saída não especificada','6949':'Outra saída não especificada (fora do estado)',
'5910':'Remessa em bonificação, doação ou brinde','5912':'Remessa para demonstração','5913':'Retorno de demonstração','5405':'Venda de mercadoria com ST','5403':'Venda com ST (contribuinte substituto)'};
/* Descrições definidas pelo usuário (13/11/2026). Valem sobre as padrão. */
Object.assign(CFOP_DESC,{'1257':'Energia elétrica','1302':'Telecomunicação','1911':'Amostra grátis','1924':'Entrada industrialização conta terceiros','2252':'Energia elétrica','2302':'Telecomunicação','2352':'Frete','2555':'Entrada ativo terceiros','2911':'Amostra grátis','2920':'Entrada vasilhames','5105':'Venda estabelecimento entrega em outro','5551':'Venda bem ativo imobilizado','5656':'Venda combust lubrificantes','5909':'Retorno comodato','5911':'Amostra grátis','5924':'Remessa para industrialização por conta','5929':'Evitar bitributação referenciando NF já emitida','6106':'Venda estabelecimento entrega em outro','6107':'Venda para não contribuinte','6251':'Venda energia elétrica','6909':'Retorno comodato','6911':'Amostra grátis','6920':'Retorno vasilhames'});

/* Tabela genérica: colunas ordenáveis, busca e paginação. */
function tabela(id,cols,rows,o={}){
  const st=ui('tb_'+id,()=>({k:o.ordem||null,desc:!!o.desc,pag:0}));
  let rs=rows;
  if(st.k){const c=cols.find(c=>c.k===st.k);if(c){const g=c.v||(r=>r[c.k]);const sg=st.desc?-1:1;
    rs=rows.map(r=>[g(r),r]).sort(([a],[b])=>{const va=a===null||a===undefined||a==='',vb=b===null||b===undefined||b==='';if(va||vb)return va===vb?0:va?1:-1;return sg*(typeof a==='number'&&typeof b==='number'?a-b:COLL.compare(String(a),String(b)))}).map(p=>p[1])}}
  const por=o.porPagina||100,pags=Math.max(1,Math.ceil(rs.length/por));if(st.pag>=pags)st.pag=pags-1;
  const vis=rs.slice(st.pag*por,st.pag*por+por);
  let h=`<div class="scroll"><table class="${o.cls||''}"><thead><tr>${cols.map(c=>{const on=st.k===c.k;return `<th class="${c.num?'num':''}"${on?` aria-sort="${st.desc?'descending':'ascending'}"`:''}><button type="button" class="sort" data-mt="${id}" data-mk="${esc(c.k)}" title="Ordenar por ${esc(c.l)}">${esc(c.l)}<i aria-hidden="true">${on?(st.desc?'▼':'▲'):'↕'}</i></button></th>`}).join('')}</tr></thead><tbody>`;
  if(!vis.length)h+=`<tr><td colspan="${cols.length}" class="empty">${o.vazio||'Nada com esse filtro.'}</td></tr>`;
  for(const r of vis){h+=`<tr${o.linha?o.linha(r):''}>${cols.map(c=>`<td class="${c.num?'num':''} ${c.cls?c.cls(r):''}">${c.f?c.f(r):esc(r[c.k]??'')}</td>`).join('')}</tr>`;if(o.depois)h+=o.depois(r)||''}
  if(o.total)h+=`<tr class="tot">${o.total(rs)}</tr>`;
  h+='</tbody></table></div>';
  if(pags>1)h+=`<div class="tools pagin"><button class="act" data-mp="${id}" data-dir="-1" ${st.pag===0?'disabled':''}>Anterior</button><span class="small muted">Página ${st.pag+1} de ${pags} · ${rs.length.toLocaleString('pt-BR')} linhas</span><button class="act" data-mp="${id}" data-dir="1" ${st.pag>=pags-1?'disabled':''}>Próxima</button></div>`;
  else h+=`<p class="small muted">${rs.length.toLocaleString('pt-BR')} linha${rs.length===1?'':'s'}</p>`;
  return h;
}
const MES_N=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const isoD=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function perTexto(p){if(p.modo==='dias')return 'Últimos '+p.n+' dias';if(p.modo==='mes')return MES_N[+p.de.slice(5,7)-1]+'/'+p.de.slice(0,4);if(p.modo==='int')return dt(p.de)+' a '+dt(p.ate);return 'Ano '+p.de.slice(0,4)}
function periodoUI(k){const p=ui('per_'+k,()=>({de:ano+'-01-01',ate:hojeISO,modo:'ano'}));
  const hoje=new Date(),meses=[];for(let m=0;m<13;m++){const d=new Date(hoje.getFullYear(),hoje.getMonth()-m,1);meses.push(isoD(d).slice(0,7))}
  const ativo=(modo,v)=>p.modo===modo&&(v===undefined||String(p.n||p.de.slice(0,7))===String(v))?' aria-pressed="true"':'';
  return `<details class="per-pop" data-perbox="${k}"><summary><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg><span class="muted">Período</span> <b>${esc(perTexto(p))}</b><i aria-hidden="true">▾</i></summary><div class="per-menu">
  <div class="per-rap">${[30,60,90].map(n=>`<button type="button" data-perop="${k}" data-tipo="dias" data-v="${n}"${ativo('dias',n)}>Últimos ${n} dias</button>`).join('')}<button type="button" data-perop="${k}" data-tipo="ano"${ativo('ano')}>Ano ${ano}</button></div>
  <label class="per-l">Mês<select data-permes="${k}"><option value="">Escolha o mês</option>${meses.map(m=>`<option value="${m}" ${p.modo==='mes'&&p.de.slice(0,7)===m?'selected':''}>${MES_N[+m.slice(5)-1]}/${m.slice(0,4)}</option>`).join('')}</select></label>
  <div class="per-l">Intervalo<div class="per-int"><input type="date" id="perDe_${k}" value="${p.de}" aria-label="Data inicial"><span>a</span><input type="date" id="perAte_${k}" value="${p.ate}" aria-label="Data final"><button type="button" class="bt" data-peraplica="${k}">Aplicar</button></div></div>
  </div></details>`}

const noPeriodo=(k,d)=>{const p=ui('per_'+k,()=>({de:ano+'-01-01',ate:hojeISO}));return (!p.de||d>=p.de)&&(!p.ate||d<=p.ate)};
function selUI(k,ops,rot,def='todos'){const v=ui(k,def);return `<label class="campo"><span>${esc(rot)}</span><select data-mf="${k}">${ops.map(([val,l])=>`<option value="${esc(val)}" ${v===val?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`}
function buscaUI(k,ph){return `<label class="campo cresce"><span>Busca</span><input type="search" id="mb_${k}" data-mb="${k}" placeholder="${esc(ph)}" value="${esc(ui('b_'+k,''))}"></label>`}
const casa=(txt,q)=>!q||String(q).toLowerCase().split(/\s+/).filter(Boolean).every(w=>txt.toLowerCase().includes(w));
const esperando=t=>`<div class="empty">${t}</div>`;

/* ---------- Faturamento ---------- */
function fatLinhas(){const j=M.dados.faturamento;if(!j)return null;if(!M.fat)M.fat=linhasDe(j).filter(l=>l.status!=='canceled');return M.fat}
const PRINCIPAIS=[['ALLIAGE','Alliage'],['DOCOL','Docol'],['VAESO','Vaeso']];

/* Barras do faturamento (CFOPs de receita) por mês, no período e cliente escolhidos. */
/* Linha tracejada ligando o topo das barras do faturamento (desenhada depois do layout). */
function linhaFat(){const box=document.querySelector('.fat-graf .nfa-barras');if(!box)return;box.querySelector('svg.fat-linha')?.remove();
  const b=box.getBoundingClientRect(),P=[...box.querySelectorAll('.nfa-bar i')].map(i=>{const r=i.getBoundingClientRect();return [r.left-b.left+r.width/2,r.top-b.top]});if(P.length<2)return;
  box.insertAdjacentHTML('beforeend',`<svg class="fat-linha" width="${b.width}" height="${b.height}" aria-hidden="true"><polyline points="${P.map(p=>p.join(',')).join(' ')}"/>${P.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3"/>`).join('')}</svg>`)}
addEventListener('resize',()=>{if(M.atual==='faturamento')linhaFat()});
/* Gráfico com Mês (padrão: o ano todo), Semana (últimas 12, segunda a domingo) e Dia (o mês atual). Pedido do Chai, 23/11/2026.
   Segue o filtro de cliente, não o período. Clicar numa coluna leva o período da tela para ela e mostra as notas. */
const isoDe=s=>{const [a,m,d]=s.split('-').map(Number);return new Date(a,m-1,d)};
const somaDias=(s,n)=>{const d=isoDe(s);d.setDate(d.getDate()+n);return isoD(d)};
const DIAS_SEM=['dom','seg','ter','qua','qui','sex','sáb'];
function colunasFat(base,esc_){
  const rec=base.filter(l=>tipoCfop(l.cfop).t==='Receita');
  const junta=(de,ate)=>{const v=rec.filter(l=>l.data>=de&&l.data<=ate);return {v:v.reduce((a,l)=>a+l.total,0),notas:new Set(v.map(l=>l.chave)).size,cli:new Set(v.map(l=>l.destNome)).size}};
  if(esc_==='dia'){const m=hojeISO.slice(0,7),ult=new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();
    return Array.from({length:ult},(_,i)=>{const d=m+'-'+String(i+1).padStart(2,'0');return {de:d,ate:d,rot:String(i+1),nome:`${DIAS_SEM[isoDe(d).getDay()]}, ${dt(d)}`,futuro:d>hojeISO,...junta(d,d)}})}
  if(esc_==='semana'){const h=isoDe(hojeISO),seg=somaDias(hojeISO,-((h.getDay()+6)%7));
    return Array.from({length:12},(_,i)=>{const de=somaDias(seg,-7*(11-i)),ate=somaDias(de,6);return {de,ate,rot:dt(de).slice(0,5),nome:`Semana de ${dt(de).slice(0,5)} a ${dt(ate)}`,...junta(de,ate)}})}
  return Array.from({length:12},(_,i)=>{const m=ano+'-'+String(i+1).padStart(2,'0'),ate=isoD(new Date(ano,i+1,0));return {de:m+'-01',ate,mes:m,rot:MESES[i].slice(0,3),nome:`${MESES[i]}/${ano}`,futuro:m>hojeISO.slice(0,7),...junta(m+'-01',ate)}});
}
function grafFat(base){
  const e=ui('fat_esc','mes');const C=colunasFat(base,e);
  const max=Math.max(1,...C.map(c=>c.v));const tot=C.reduce((a,c)=>a+c.v,0);
  const n0=v=>!v?'':v>=1e6?(v/1e6).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+' mi':Math.round(v/1000).toLocaleString('pt-BR')+' mil';
  const tit={mes:`Faturamento por mês – ${ano}`,semana:'Faturamento por semana · últimas 12',dia:`Faturamento por dia · ${MESES[+hojeISO.slice(5,7)-1]}/${ano}`}[e];
  const pl=(n,a,b)=>n.toLocaleString('pt-BR')+' '+(n===1?a:b);
  return `${(setTimeout(linhaFat,30),'')}<div class="nfa-painel fat-graf"><div class="fat-graf-cab"><h3>${tit}</h3><span class="small muted">Total R$ ${brl(tot)}</span><div class="seg" role="group" aria-label="Agrupar o gráfico por">${[['mes','Mês'],['semana','Semana'],['dia','Dia']].map(([k,l])=>`<button type="button" data-uiset="fat_esc" data-v="${k}" aria-pressed="${e===k}">${l}</button>`).join('')}</div></div>
  <div class="nfa-barras${C.length>14?' densa':''}" role="img" aria-label="${esc(tit)}">${C.map(c=>c.futuro?`<div class="nfa-bar futuro"><small></small><span>${c.rot}</span></div>`:`<div class="nfa-bar" tabindex="0" role="button" data-fatbar="${c.de}|${c.ate}|${c.mes||''}" title="${esc(c.nome)}: R$ ${brl(c.v)} · ${pl(c.notas,'nota','notas')} · ${pl(c.cli,'cliente','clientes')}. Clique para ver as notas."><small>${n0(c.v)}</small><i style="height:${Math.max(2,c.v/max*100)}%"></i><span>${c.rot}</span></div>`).join('')}</div></div>`;
}
/* Cartão de indicador no padrão dez/2026: ícone em círculo, título, número e linha de apoio. Use em toda tela nova. */
const KICO={fat:'<path d="M4 19h16"/><path d="M6 15l4-4 3 3 6-6"/><path d="M15 8h4v4"/>',dev:'<path d="M9 14l-5-5 5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
  liq:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',ord:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4v3h6V4M9 11h6M9 15h4"/>',
  alerta:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',pecas:'<path d="M3 8l9-5 9 5-9 5z"/><path d="M3 8v8l9 5 9-5V8"/>',pct:'<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  ok:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',mc:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'};
const cardK=(t,v,s,ico,cls='',bcls='')=>`<div class="card-k ${cls}">${ico?`<span class="k-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${KICO[ico]||''}</svg></span>`:''}<span>${t}</span><b class="${bcls}">${v}</b>${s?`<small class="muted">${s}</small>`:''}</div>`;
function renderFaturamento(){
  const box=$('v-faturamento');const L=fatLinhas();
  if(!L){box.innerHTML=esperando('Carregando o faturamento…');carregar('faturamento').then(renderFaturamento).catch(()=>box.innerHTML=esperando('Não foi possível carregar o faturamento.'));return}
  const clientes=[...new Set(L.map(l=>l.destNome))].sort(COLL.compare);
  const cfops=[...new Set(L.map(l=>l.cfop))].sort();
  const vis=ui('fat_vis','notas');
  const cli=ui('fat_cli','todos'),cf=ui('fat_cfop','todos'),tp=ui('fat_tipo','receita'),q=ui('b_fat','');
  const F=L.filter(l=>noPeriodo('fat',l.data)&&(cli==='todos'||l.destNome===cli)&&casa(`${l.nota} ${l.destNome} ${l.cod} ${l.desc} ${l.cfop} ${l.natOp}`,q)&&passaClasse('fat',classeLinha(l.cfop)));
  const soma=(rs,k)=>rs.reduce((a,r)=>a+(+r[k]||0),0);
  const base=L.filter(l=>noPeriodo('fat',l.data)&&(cli==='todos'||l.destNome===cli));
  const rec=soma(base.filter(l=>tipoCfop(l.cfop).t==='Receita'),'total'),outras=soma(base.filter(l=>tipoCfop(l.cfop).t!=='Receita'),'total');
  const DV=devolucoesFat(cli);const dev=DV?DV.filter(d=>noPeriodo('fat',d.data)).reduce((a,d)=>a+d.valor,0):null;
  if(!DV)carregar('entradas').then(()=>{if(M.atual==='faturamento')rerender()}).catch(()=>{});
  let h=`<div class="cards3 fat-kpis">${cardK('Faturamento',brl0(rec),'CFOPs de receita','fat')}${cardK('Devoluções de clientes',dev===null?'…':brl0(dev),'Entradas com CFOP x201, x202, x410, x411','dev')}${cardK('Faturamento líquido',dev===null?'…':brl0(rec-dev),'Faturamento menos devoluções','liq')}</div>${grafFat(L.filter(l=>cli==='todos'||l.destNome===cli))}
  <div class="tools filtros">${periodoUI('fat')}${selUI('fat_cli',[['todos','Todos os clientes'],...PRINCIPAIS.map(([k,l])=>[clientes.find(c=>c.includes(k))||k,'★ '+l]),...clientes.map(c=>[c,c])],'Cliente')}${filtroClasseUI('fat')}${buscaUI('fat','Nota, produto, cliente')}<div class="fat-exp"><button type="button" class="bt" id="fatExcel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14"/></svg>Excel</button><button type="button" class="bt" id="fatPdf"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>PDF</button></div></div>
  <div class="tools"><div class="seg" role="group" aria-label="Visão">${[['notas','Notas'],['itens','Itens das notas'],['cliente','Por cliente'],['produto','Por produto'],['mes','Por mês'],['cfop','Por CFOP']].map(([k,l])=>`<button data-fv="${k}" aria-pressed="${vis===k}">${l}</button>`).join('')}</div>
  <span class="small muted">${F.length.toLocaleString('pt-BR')} itens · R$ ${brl(soma(F,'total'))} · Qtd. ${num(soma(F,'q'),3)} · Fonte: Qive, notas emitidas, atualizado em ${dt(M.dados.faturamento.geradoEm.slice(0,10))}</span></div>`;
  const tipoCel=r=>{const t=tipoCfop(r.cfop);return `<span class="pill ${t.cl}" title="${esc(CFOP_DESC[r.cfop]||'')}">${t.t}</span>`};
  if(vis==='notas'){
    /* Notas do período com o cliente de cada uma (pedido do Chai, 23/11/2026). Clicar na nota abre os produtos embaixo, um por vez. */
    const g=new Map();for(const l of F){const o=g.get(l.chave)||{k:l.chave,data:l.data,nota:l.nota,serie:l.serie,cli:l.destNome,cnpj:l.destCnpj,natOp:l.natOp,cfop:l.cfop,total:0,itens:[]};o.total+=l.total;o.itens.push(l);g.set(l.chave,o)}
    const R=[...g.values()];const aberto=ui('fatn_open',()=>new Set());
    const doc=c=>{c=String(c||'');return c.length===14?c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):c.length===11?c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4'):c};
    const cols=[{k:'data',l:'Emissão',f:r=>`<span class="seta">${aberto.has(r.k)?'▾':'›'}</span> ${dt(r.data)}`},{k:'nota',l:'Nota',v:r=>+r.nota||r.nota,cls:()=>'mono',f:r=>esc(String(+r.nota||r.nota))},
      {k:'cli',l:'Cliente',cls:()=>'trunca',f:r=>`<span title="${esc(r.cli)}">${esc(r.cli)}</span><small class="muted fat-doc">${esc(doc(r.cnpj))}</small>`},
      {k:'natOp',l:'Natureza',cls:()=>'trunca',f:r=>`<span class="small" title="${esc(r.natOp)}">${esc(r.natOp)}</span>`},{k:'_t',l:'Tipo',v:r=>tipoCfop(r.cfop).t,f:r=>tipoCel(r)},
      {k:'nItens',l:'Itens',num:1,v:r=>r.itens.length,f:r=>r.itens.length},{k:'total',l:'Valor',num:1,f:r=>brl(r.total)}];
    const det=r=>`<tr><td colspan="${cols.length}" class="detail"><div class="inner"><table><thead><tr><th>Código</th><th>Descrição</th><th>CFOP</th><th class="num">Qtd.</th><th>UM</th><th class="num">Vlr. unit.</th><th class="num">Vlr. total</th></tr></thead><tbody>${r.itens.map(i=>`<tr><td class="mono">${esc(i.cod)}</td><td>${esc(i.desc)}</td><td class="mono" title="${esc(CFOP_DESC[i.cfop]||'')}">${esc(i.cfop)}</td><td class="num">${num(i.q,3)}</td><td>${esc(i.un)}</td><td class="num">${num(i.unit,4)}</td><td class="num">${brl(i.total)}</td></tr>`).join('')}<tr class="tot"><td colspan="6"><b>Total da nota</b></td><td class="num"><b>${brl(r.total)}</b></td></tr></tbody></table></div></td></tr>`;
    h+=tabela('fat_notas',cols,R,{ordem:'data',desc:true,porPagina:50,cls:'compacto fit',vazio:'Nenhuma nota com esse filtro.',
      linha:r=>` data-fatnota="${esc(r.k)}" class="row" tabindex="0" aria-expanded="${aberto.has(r.k)}"`,depois:r=>aberto.has(r.k)?det(r):'',
      total:rs=>`<td colspan="${cols.length-2}"><b>${rs.length.toLocaleString('pt-BR')} nota${rs.length===1?'':'s'}</b></td><td class="num"><b>${rs.reduce((a,r)=>a+r.itens.length,0).toLocaleString('pt-BR')}</b></td><td class="num"><b>${brl(soma(rs,'total'))}</b></td>`});
  }else if(vis==='itens'){
    const FC=[{k:'data',l:'Emissão',f:r=>dt(r.data)},{k:'nota',l:'Nota',cls:()=>'mono'},{k:'destNome',l:'Cliente',oculta:1,cls:()=>'trunca'},
      {k:'cod',l:'Código',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:r=>`<span title="${esc(r.desc)}">${esc(r.desc)}</span>`},
      {k:'_fin',l:'Financeiro',v:r=>classeLinha(r.cfop).fin,f:r=>SN(classeLinha(r.cfop).fin)},{k:'_est',l:'Estoque',v:r=>classeLinha(r.cfop).est,f:r=>SN(classeLinha(r.cfop).est)},
      {k:'q',l:'Qtd.',num:1,f:r=>num(r.q,3)},{k:'un',l:'UM'},{k:'unit',l:'Vlr. unit.',num:1,f:r=>num(r.unit,4)},{k:'total',l:'Vlr. total',num:1,f:r=>brl(r.total)},
      {k:'imp',l:'Impostos',num:1,oculta:1,v:r=>r.icms+r.ipi+r.pis+r.cofins,f:r=>brl(r.icms+r.ipi+r.pis+r.cofins)},{k:'icms',l:'ICMS',num:1,oculta:1,f:r=>brl(r.icms)},{k:'ipi',l:'IPI',num:1,oculta:1,f:r=>brl(r.ipi)},{k:'pis',l:'PIS',num:1,oculta:1,f:r=>brl(r.pis)},{k:'cofins',l:'COFINS',num:1,oculta:1,f:r=>brl(r.cofins)}];
    const visC=ui('fat_cols2',()=>new Set(FC.filter(c=>!c.oculta).map(c=>c.k)));const cols=FC.filter(c=>visC.has(c.k));const oc=FC.length-cols.length;
    h+=`<div class="tools barra"><span class="cresce"></span><details class="colsel"><summary>Colunas <span class="small muted">${oc} oculta${oc===1?'':'s'}</span></summary><div class="colsel-menu">${FC.filter(c=>c.k!=='cod'&&c.k!=='desc').map(c=>`<label><input type="checkbox" data-fatcol="${c.k}" ${visC.has(c.k)?'checked':''}> ${esc(c.l)}</label>`).join('')}</div></details></div>`;
    const tot={q:soma(F,'q'),total:soma(F,'total'),icms:soma(F,'icms'),ipi:soma(F,'ipi'),pis:soma(F,'pis'),cofins:soma(F,'cofins')};tot.imp=tot.icms+tot.ipi+tot.pis+tot.cofins;
    h+=tabela('fat_itens',cols,F,{ordem:'data',desc:true,cls:'compacto fit',total:()=>cols.map((c,ix)=>ix===0?'<td><b>Total</b></td>':c.k in tot?`<td class="num"><b>${c.k==='q'?num(tot.q,3):brl(tot[c.k])}</b></td>`:'<td></td>').join('')});
  }else{
    const chave={cliente:l=>l.destNome,produto:l=>l.cod+'|'+l.desc+'|'+l.un,mes:l=>l.data.slice(0,7),cfop:l=>l.cfop}[vis];
    const g=new Map();
    for(const l of F){const k=chave(l);const o=g.get(k)||{k,q:0,total:0,imp:0,notas:new Set(),ult:'',clientes:new Set()};o.q+=l.q;o.total+=l.total;o.imp+=l.icms+l.ipi+l.pis+l.cofins;o.notas.add(l.nota);if(l.data>o.ult)o.ult=l.data;o.clientes.add(l.destNome);g.set(k,o)}
    const R=[...g.values()].map(o=>({...o,nNotas:o.notas.size,preco:o.q?o.total/o.q:0,nCli:o.clientes.size}));
    const rot={cliente:'Cliente',produto:'Produto',mes:'Mês',cfop:'CFOP'}[vis];
    const primeira={k:'k',l:rot,f:r=>vis==='produto'?`<span class="mono">${esc(r.k.split('|')[0])}</span> <span class="small">${esc(r.k.split('|')[1])}</span>`:vis==='mes'?esc(r.k.slice(5)+'/'+r.k.slice(0,4)):vis==='cfop'?`<span class="mono">${esc(r.k)}</span> <span class="small">${esc(CFOP_DESC[r.k]||'')}</span> <span class="pill ${tipoCfop(r.k).cl}">${tipoCfop(r.k).t}</span>`:esc(r.k)};
    const cols=[primeira];if(vis==='produto')cols.push({k:'_um',l:'UM',v:r=>r.k.split('|')[2],f:r=>esc(r.k.split('|')[2])});
    cols.push({k:'q',l:'Qtd.',num:1,f:r=>num(r.q,3)},{k:'total',l:'Valor',num:1,f:r=>brl(r.total)},{k:'preco',l:'Preço médio',num:1,f:r=>num(r.preco,4)},{k:'nNotas',l:'Notas',num:1},{k:'ult',l:'Último fat.',f:r=>dt(r.ult)});
    if(vis!=='cliente')cols.push({k:'nCli',l:'Clientes',num:1});
    h+=tabela('fat_'+vis,cols,R,{ordem:vis==='mes'?'k':'total',desc:vis!=='mes',cls:'compacto fit',total:rs=>`<td colspan="${vis==='produto'?2:1}"><b>Total</b></td><td class="num"><b>${num(soma(rs,'q'),3)}</b></td><td class="num"><b>${brl(soma(rs,'total'))}</b></td><td></td><td colspan="${vis!=='cliente'?3:2}"></td>`});
  }
  box.innerHTML=h;
}

/* Devoluções de clientes (entradas com CFOP x201, x202, x410, x411), uma linha por nota de devolução.
   Valor = total + IPI. Filtra pelo cliente pela primeira palavra do nome; sem nome na entrada, busca o cliente pela nota original no faturamento.
   Devolve null enquanto as entradas não carregaram. */
function devolucoesFat(cli){
  const je=M.dados.entradas;if(!je)return null;
  const C=je.colunas,ix=k=>C.indexOf(k),iC=ix('Cod. Fiscal'),iT=ix('Vlr.Total'),iI=ix('Vlr.IPI'),iD=ix('DT Emissao'),iDg=ix('DT Digitacao'),iN=ix('Nome Fornecedor'),iDoc=ix('Documento'),iS=ix('Serie'),iF=ix('Forn/Cliente'),iO=ix('Docto. Orig.'),iP=ix('Desc.Produto'),iQ=ix('Quantidade');
  const porNota=new Map();for(const l of fatLinhas()||[])porNota.set(String(+l.nota||l.nota),l.destNome);
  const pc=cli==='todos'?'':cli.split(/\s+/)[0].toUpperCase(),g=new Map();
  for(const r of je.linhas){const c=String(r[iC]||'');if(!('12'.includes(c[0])&&['201','202','410','411'].includes(c.slice(1))))continue;
    const nome=String(r[iN]||'').trim()||porNota.get(String(+r[iO]||r[iO]||''))||'Cliente '+String(r[iF]||'');
    if(pc&&!nome.toUpperCase().includes(pc))continue;
    const k=[r[iDoc],r[iS],r[iF]].join('|'),o=g.get(k)||{data:String(r[iD]||r[iDg]||'').slice(0,10),nota:String(r[iDoc]??''),serie:String(r[iS]??''),cli:nome,cfop:c,orig:new Set(),itens:0,q:0,valor:0,prod:[]};
    o.valor+=(+r[iT]||0)+(+r[iI]||0);o.itens++;o.q+=+r[iQ]||0;if(r[iO])o.orig.add(String(r[iO]));if(o.prod.length<3)o.prod.push(String(r[iP]||''));g.set(k,o)}
  return [...g.values()].map(o=>({...o,orig:[...o.orig].join(', ')})).sort((a,b)=>b.data.localeCompare(a.data)||b.nota.localeCompare(a.nota));
}
/* Relatório do Faturamento para Excel e PDF (pedido do Chai, 30/11/2026): o topo da tela, o faturamento por mês e as devoluções,
   com o mesmo período e cliente escolhidos na tela. */
function relatorioFat(){
  const L=fatLinhas(),DV=devolucoesFat(ui('fat_cli','todos'));if(!L||!DV)return null;
  const cli=ui('fat_cli','todos'),p=ui('per_fat',()=>({de:ano+'-01-01',ate:hojeISO,modo:'ano'}));
  const base=L.filter(l=>noPeriodo('fat',l.data)&&(cli==='todos'||l.destNome===cli)),rec=base.filter(l=>tipoCfop(l.cfop).t==='Receita');
  const dev=DV.filter(d=>noPeriodo('fat',d.data));
  const fat=rec.reduce((a,l)=>a+l.total,0),dv=dev.reduce((a,d)=>a+d.valor,0);
  const meses=new Map();const mesDe=m=>meses.get(m)||meses.set(m,{mes:m,fat:0,dev:0,notas:new Set(),cli:new Set(),nDev:0}).get(m);
  /* todos os meses do período, mesmo sem nota */
  for(let d=isoDe((p.de||ano+'-01-01').slice(0,7)+'-01');isoD(d).slice(0,7)<=(p.ate||hojeISO).slice(0,7);d.setMonth(d.getMonth()+1))mesDe(isoD(d).slice(0,7));
  for(const l of rec){const o=mesDe(l.data.slice(0,7));o.fat+=l.total;o.notas.add(l.chave);o.cli.add(l.destNome)}
  for(const d of dev){const o=mesDe(d.data.slice(0,7));o.dev+=d.valor;o.nDev++}
  const M_=[...meses.values()].sort((a,b)=>a.mes.localeCompare(b.mes)).map(o=>({mes:o.mes,nome:MESES[+o.mes.slice(5)-1]+'/'+o.mes.slice(0,4),fat:o.fat,dev:o.dev,liq:o.fat-o.dev,notas:o.notas.size,clientes:o.cli.size,nDev:o.nDev}));
  return {periodo:perTexto(p),cliente:cli==='todos'?'Todos os clientes':cli,atualizado:dt(M.dados.faturamento.geradoEm.slice(0,10)),
    fat,dev:dv,liq:fat-dv,pctDev:fat?dv/fat:0,notas:new Set(rec.map(l=>l.chave)).size,clientes:new Set(rec.map(l=>l.destNome)).size,meses:M_,devolucoes:dev};
}
const nomeArqFat=r=>('faturamento-'+r.periodo+(r.cliente==='Todos os clientes'?'':'-'+r.cliente.split(/\s+/)[0])).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/-+$/,'');
function exportaFatExcel(){
  const r=relatorioFat();if(!r){toast('Aguarde: o faturamento e as devoluções ainda estão carregando.');return}
  const q=v=>typeof v==='number'?String(Math.round(v*100)/100).replace('.',','):'"'+String(v??'').replace(/"/g,'""')+'"';
  const lin=a=>a.map(q).join(';');
  const L=[lin(['Faturamento PKS']),lin(['Período',r.periodo]),lin(['Cliente',r.cliente]),lin(['Atualizado em',r.atualizado]),'',
    lin(['Resumo','Valor (R$)']),lin(['Faturamento',r.fat]),lin(['Devoluções de clientes',r.dev]),lin(['Faturamento líquido',r.liq]),lin(['Devoluções sobre o faturamento (%)',r.pctDev*100]),lin(['Notas de venda',r.notas]),lin(['Clientes',r.clientes]),'',
    lin(['Faturamento por mês']),lin(['Mês','Faturamento (R$)','Devoluções (R$)','Faturamento líquido (R$)','Notas','Clientes','Notas de devolução']),
    ...r.meses.map(m=>lin([m.nome,m.fat,m.dev,m.liq,m.notas,m.clientes,m.nDev])),
    lin(['Total',r.fat,r.dev,r.liq,r.notas,r.clientes,r.devolucoes.length]),'',
    lin(['Devoluções de clientes']),lin(['Emissão','Nota','Série','Cliente','CFOP','Nota original','Itens','Quantidade','Produtos','Valor com IPI (R$)']),
    ...r.devolucoes.map(d=>lin([dt(d.data),d.nota,d.serie,d.cli,d.cfop,d.orig,d.itens,d.q,d.prod.join(' / ')+(d.itens>3?' …':''),d.valor])),
    lin(['Total','','','','','',r.devolucoes.reduce((a,d)=>a+d.itens,0),r.devolucoes.reduce((a,d)=>a+d.q,0),'',r.dev])];
  baixaCsv(nomeArqFat(r)+'.csv',String.fromCharCode(65279)+L.join(String.fromCharCode(13,10)));
}
function exportaFatPdf(){
  const r=relatorioFat();if(!r){toast('Aguarde: o faturamento e as devoluções ainda estão carregando.');return}
  const R=v=>'R$ '+brl(v),n=v=>(+v||0).toLocaleString('pt-BR');
  const max=Math.max(1,...r.meses.map(m=>m.fat));
  const h=`<header><h1>Faturamento PKS</h1><p>${esc(r.periodo)} · ${esc(r.cliente)} · atualizado em ${esc(r.atualizado)}</p></header>
  <section class="rel-k"><div class="forte"><span>Faturamento</span><b>${R(r.fat)}</b><small>${n(r.notas)} notas · ${n(r.clientes)} clientes</small></div><div><span>Devoluções de clientes</span><b>${R(r.dev)}</b><small>${(r.pctDev*100).toLocaleString('pt-BR',{maximumFractionDigits:1})}% do faturamento</small></div><div><span>Faturamento líquido</span><b>${R(r.liq)}</b><small>Faturamento menos devoluções</small></div></section>
  <h2>Faturamento por mês</h2><table><thead><tr><th>Mês</th><th class="num">Faturamento</th><th class="graf"></th><th class="num">Devoluções</th><th class="num">Líquido</th><th class="num">Notas</th><th class="num">Clientes</th></tr></thead><tbody>
  ${r.meses.map(m=>`<tr><td>${esc(m.nome)}</td><td class="num">${R(m.fat)}</td><td class="graf"><i style="width:${(m.fat/max*100).toFixed(1)}%"></i></td><td class="num">${m.dev?R(m.dev):'–'}</td><td class="num">${R(m.liq)}</td><td class="num">${n(m.notas)}</td><td class="num">${n(m.clientes)}</td></tr>`).join('')}
  <tr class="tot"><td>Total</td><td class="num">${R(r.fat)}</td><td></td><td class="num">${R(r.dev)}</td><td class="num">${R(r.liq)}</td><td class="num">${n(r.notas)}</td><td class="num">${n(r.clientes)}</td></tr></tbody></table>
  <h2>Devoluções de clientes</h2>${r.devolucoes.length?`<table><thead><tr><th>Emissão</th><th>Nota</th><th>Cliente</th><th>CFOP</th><th>Nota original</th><th>Produtos</th><th class="num">Itens</th><th class="num">Valor com IPI</th></tr></thead><tbody>
  ${r.devolucoes.map(d=>`<tr><td>${dt(d.data)}</td><td>${esc(d.nota)}</td><td>${esc(d.cli)}</td><td>${esc(d.cfop)}</td><td>${esc(d.orig)}</td><td class="prod">${esc(d.prod.join(' / '))}${d.itens>3?' …':''}</td><td class="num">${n(d.itens)}</td><td class="num">${R(d.valor)}</td></tr>`).join('')}
  <tr class="tot"><td colspan="6">${n(r.devolucoes.length)} nota${r.devolucoes.length===1?'':'s'} de devolução</td><td class="num">${n(r.devolucoes.reduce((a,d)=>a+d.itens,0))}</td><td class="num">${R(r.dev)}</td></tr></tbody></table>`:'<p class="vazio">Nenhuma devolução no período.</p>'}
  <footer>Fonte: Qive (notas emitidas) e Protheus (entradas de devolução, CFOP x201, x202, x410, x411; valor com IPI).</footer>`;
  document.getElementById('relPrint')?.remove();
  const d=document.createElement('div');d.id='relPrint';d.innerHTML=h;document.body.appendChild(d);document.body.classList.add('imprime-rel');
  const tit=document.title;document.title=nomeArqFat(r);
  const fim=()=>{document.body.classList.remove('imprime-rel');d.remove();document.title=tit;removeEventListener('afterprint',fim)};
  addEventListener('afterprint',fim);setTimeout(()=>window.print(),50);
}

/* ---------- Faturamento › Tabela de preços (pedido do Chai, 01/12/2026, modelo do anexo sem versões, rascunho e faixas) ----------
   Uma coluna só: o preço de venda da Formação de preço (preço digitado lá ou o preço médio faturado no período escolhido lá).
   Grupo = cliente principal do produto (o mesmo da Formação de preço). Único filtro: o Grupo, que filtra ao escolher.
   As colunas ordenam pelo cabeçalho (padrão: código, na ordem da Formação de preço). */
const TP_GRUPOS=[['todos','Tabela inteira'],...PRINCIPAIS,['outros','Outros clientes']];
const tpNomeGrupo=g=>(TP_GRUPOS.find(x=>x[0]===g)||[0,'Outros clientes'])[1];
const TP_COLS=[['cod','Código'],['desc','Produto'],['grupo','Grupo'],['un','UM'],['preco','Preço de venda',1]];
function tpLinhas(){
  const gr=ui('tp_grupo','todos'),form=M.form||{},st=ui('tb_tp',()=>({k:null,desc:false,pag:0}));
  let R=fpvLinhas().filter(o=>gr==='todos'||o.grupo===gr).sort(fpvOrdem).map(o=>{
    const sim=+(form[o.cod]||{}).precoSim||0;return {cod:String(o.cod),desc:o.desc,grupo:tpNomeGrupo(o.grupo),un:o.un||'',preco:sim||o.fat/o.q,sim:!!sim}});
  if(st.k&&st.k!=='cod'){const sg=st.desc?-1:1;R=R.map((r,i)=>[r,i]).sort(([a,i],[b,j])=>(st.k==='preco'?sg*(a.preco-b.preco):sg*COLL.compare(String(a[st.k]),String(b[st.k])))||i-j).map(p=>p[0])}
  else if(st.k==='cod'&&st.desc)R.reverse();
  return R.map((r,i)=>({...r,n:i+1}));
}
function renderTabPreco(){
  const box=$('v-tabpreco');
  if(!fatLinhas()){box.innerHTML=esperando('Carregando a formação de preço…');carregar('faturamento').then(()=>{if(M.atual==='tabpreco')renderTabPreco()}).catch(()=>box.innerHTML=esperando('Não foi possível carregar os dados.'));return}
  const gr=ui('tp_grupo','todos'),R=tpLinhas(),per=perTexto(ui('per_fpv',()=>({de:ano+'-01-01',ate:hojeISO,modo:'ano'}))),st=ui('tb_tp',()=>({k:null,desc:false,pag:0}));
  M._tpExport=()=>({R,gr,per});
  const p3=v=>(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:3});
  const cab=([k,l,num])=>{const on=st.k===k;return `<th class="${num?'num':''}"${on?` aria-sort="${st.desc?'descending':'ascending'}"`:''}><button type="button" class="sort" data-mt="tp" data-mk="${k}" title="Ordenar por ${esc(l)}">${esc(l)}<i aria-hidden="true">${on?(st.desc?'▼':'▲'):'↕'}</i></button></th>`};
  let h=`<div class="tp-card"><h3 class="tp-tit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18l-7 8v6l-4 2v-8z"/></svg>Refine sua busca</h3>
  <div class="tp-filtros">${selUI('tp_grupo',TP_GRUPOS,'Grupo')}</div></div>
  <div class="tp-card tp-res"><div class="tp-res-cab"><div><h3 class="tp-tit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V10M10 20V4M15 20v-8M20 20v-5"/></svg>Resultado da pesquisa</h3><span class="small muted">${R.length.toLocaleString('pt-BR')} ite${R.length===1?'m encontrado':'ns encontrados'} · preços da Formação de preço, ${esc(per.toLowerCase())}</span></div>
  <span class="cresce"></span><button type="button" class="bt" id="tpExcel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14"/></svg>Exportar Excel</button><button type="button" class="bt" id="tpPdf"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>Exportar PDF</button></div>`;
  h+=R.length?`<div class="tp-wrap"><table class="tp-tab"><thead><tr><th class="num">#</th>${TP_COLS.map(cab).join('')}</tr></thead><tbody>
  ${R.map(r=>`<tr><td class="num">${r.n}</td><td class="mono">${esc(r.cod)}</td><td>${esc(r.desc)}</td><td>${esc(r.grupo)}</td><td>${esc(r.un)}</td><td class="num"><span class="tp-preco" title="${r.sim?'Preço digitado na Formação de preço':'Preço médio faturado'}"><small>R$</small> ${p3(r.preco)}</span></td></tr>`).join('')}</tbody></table></div>`:esperando('Nenhum produto nesse grupo.');
  box.innerHTML=h+'</div>';
}
const tpArq=x=>('tabela-de-precos'+(x.gr==='todos'?'':'-'+tpNomeGrupo(x.gr))).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-');
function exportaTpExcel(){const x=M._tpExport&&M._tpExport();if(!x)return;
  const q=v=>typeof v==='number'?String(Math.round(v*1000)/1000).replace('.',','):'"'+String(v??'').replace(/"/g,'""')+'"',lin=a=>a.map(q).join(';');
  const L=[lin(['Tabela de preços PKS']),lin(['Grupo',tpNomeGrupo(x.gr)]),lin(['Preços da Formação de preço',x.per]),'',
    lin(['#','Código','Produto','Grupo','UM','Preço de venda (R$)']),...x.R.map(r=>lin([r.n,r.cod,r.desc,r.grupo,r.un,r.preco]))];
  baixaCsv(tpArq(x)+'.csv',String.fromCharCode(65279)+L.join(String.fromCharCode(13,10)))}
function exportaTpPdf(){const x=M._tpExport&&M._tpExport();if(!x)return;
  const p3=v=>(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:3});
  const h=`<header><h1>Tabela de preços PKS</h1><p>${esc(tpNomeGrupo(x.gr))} · ${x.R.length} ite${x.R.length===1?'m':'ns'} · emitida em ${dt(hojeISO)}</p></header>
  <table><thead><tr><th class="num">#</th><th>Código</th><th>Produto</th><th>Grupo</th><th>UM</th><th class="num">Preço de venda</th></tr></thead><tbody>
  ${x.R.map(r=>`<tr><td class="num">${r.n}</td><td>${esc(r.cod)}</td><td>${esc(r.desc)}</td><td>${esc(r.grupo)}</td><td>${esc(r.un)}</td><td class="num"><b>R$ ${p3(r.preco)}</b></td></tr>`).join('')}</tbody></table>
  <footer>PKS · preços sujeitos a alteração sem aviso prévio.</footer>`;
  document.getElementById('relPrint')?.remove();
  const d=document.createElement('div');d.id='relPrint';d.innerHTML=h;document.body.appendChild(d);document.body.classList.add('imprime-rel');
  const tit=document.title;document.title=tpArq(x);
  const fim=()=>{document.body.classList.remove('imprime-rel');d.remove();document.title=tit;removeEventListener('afterprint',fim)};
  addEventListener('afterprint',fim);setTimeout(()=>window.print(),50)}

/* ---------- Faturamento › Formação de preço: margem de contribuição por produto (modelo da Formação de Preço do Gestão Vaeso, pedido do Chai, 23/11/2026) ----------
   Preço = preço médio faturado no período (CFOPs de receita) ou o preço digitado para simular (formacao/<cod>.precoSim).
   Custo = ficha da Estruturas › Formação de preço: matéria-prima (kg), injeção (roteiro), embalagem e outros insumos.
   Valores que valem só nesta aba (não mudam Custo NF entrada nem Estrutura):
     config/fpvenda.mpKg[<MP>] = R$/kg; config/fpvenda.horaMaq = valor da hora máquina (padrão R$ 70);
     formacao/<cod>.injOv[<peça>] = {cav, ciclo} (peças/hora = cavidades × 3600 ÷ ciclo); formacao/<cod>.embSim = embalagem por peça.
   Industrialização (mais da metade do valor em x124/x125): o material que o cliente envia (entradas x901) sai do custo.
   Impostos e frete: premissas em config/fpvenda. ICMS por dentro do preço; PIS e COFINS sobre (preço − ICMS); frete sobre o preço.
   MC = preço − impostos − custo − frete; MC % sobre o preço. Sem estrutura ou com custo incompleto: fora da MC média.
   Pedidos do Chai (23/11/2026): sem comissão, sem textos explicativos, no máximo 2 casas, % ao lado do valor, tabela inteira numa tela, gaveta lateral. */
const FPV_GRUPOS=[['todos','Todos'],...PRINCIPAIS,['outros','Outros clientes']];
/* Ordem das colunas: código em ordem numérica (9 antes de 10); códigos com letra depois dos numéricos (pedido do Chai, 23/11/2026). */
const fpvNum=c=>/^[\d.\-]+$/.test(c);
function fpvOrdem(a,b){const x=String(a.cod),y=String(b.cod),nx=fpvNum(x),ny=fpvNum(y);
  if(nx&&ny){const d=BigInt(x.replace(/\D/g,'')||0)-BigInt(y.replace(/\D/g,'')||0);return d<0n?-1:d>0n?1:COLL.compare(x,y)}
  if(nx!==ny)return nx?-1:1;return COLL.compare(x,y)}
/* Produtos fora da Formação de preço (pedido do Chai, 23/11/2026). */
const FPV_FORA=new Set(['9090001']);
const vazio=v=>v===undefined||v===null||v==='';
function fpvPrem(){const c=M.fpv||{},d={icms:12,pis:1.65,cofins:7.6,frete:+cfg().fretePct||0,modo:'prem',horaMaq:HORA_MAQ};const o={};for(const k in d)o[k]=vazio(c[k])?d[k]:c[k];o.mpKg=c.mpKg||{};return o}
/* Material do cliente: produtos das entradas com CFOP 1901/2901 (remessa para industrialização). */
function materialCliente(){if(M._fpvCli)return M._fpvCli;const j=M.dados.entradas,s=new Set();if(!j)return s;
  const iC=j.colunas.indexOf('Cod. Fiscal'),iP=j.colunas.indexOf('Produto');for(const r of j.linhas)if(['1901','2901'].includes(String(r[iC])))s.add(String(r[iP]).trim());return M._fpvCli=s}
function fpvLinhas(){
  const g=new Map();
  for(const l of fatLinhas()){if(tipoCfop(l.cfop).t!=='Receita'||!noPeriodo('fpv',l.data)||FPV_FORA.has(String(l.cod)))continue;
    const o=g.get(l.cod)||{cod:l.cod,desc:l.desc,un:l.un,q:0,fat:0,icms:0,pis:0,cofins:0,ind:0,cli:new Map()};
    o.q+=l.q;o.fat+=l.total;o.icms+=l.icms;o.pis+=l.pis;o.cofins+=l.cofins;if(['124','125'].includes(String(l.cfop).slice(1)))o.ind+=l.total;o.cli.set(l.destNome,(o.cli.get(l.destNome)||0)+l.total);g.set(l.cod,o)}
  return [...g.values()].filter(o=>o.q>0&&o.fat>0).map(o=>{const cp=[...o.cli].sort((a,b)=>b[1]-a[1])[0][0];const pr=PRINCIPAIS.find(([k])=>cp.toUpperCase().includes(k));
    return {...o,cliP:cp,grupo:pr?pr[0]:'outros',vae:[...o.cli.keys()].every(ehVaeso),indust:o.ind>o.fat/2}});
}
function fpvCalc(o,p){
  const f=ficha(o.cod,o.vae,o.indust?materialCliente():null),ov=M.form[o.cod]||{};
  let mp=0,ins=0,falta=f.falta;const mps=[],outros=[];
  for(const g of f.grupos)for(const l of g.linhas){
    if(l.um==='KG'){const fixo=l.cl||l.zv,k=p.mpKg[l.mp],alt=!fixo&&!vazio(k);let unit=l.unit;if(alt){if(unit===null)falta--;unit=+k}
      const val=unit===null?null:l.q*unit;mps.push({item:g.item,cod:l.mp,desc:descDe(l.mp),compraKg:custoComp(l.mp)?.v??null,g:l.q*1000,unit,val,cl:l.cl,zv:l.zv,alt});if(val!==null)mp+=val}
    else{outros.push({item:g.item,cod:l.mp,desc:descDe(l.mp),q:l.q,um:l.um||'UN',unit:l.unit,val:l.val,cl:l.cl,zv:l.zv});if(l.val!==null)ins+=l.val}}
  const io=ov.injOv||{};
  const injs=formacao(o.cod,o.vae).inj.filter(r=>r.injeta).map(r=>{const e=io[r.peca]||{};const cav=vazio(e.cav)?r.cav:+e.cav,ciclo=vazio(e.ciclo)?r.ciclo:+e.ciclo,alt=!vazio(e.cav)||!vazio(e.ciclo);
    const ph=alt?(ciclo>0?cav*3600/ciclo:0):r.ph;return {...r,cav,ciclo,ph,alt,custo:ph?r.mult/ph*p.horaMaq:0}});
  const inj=injs.reduce((a,r)=>a+r.custo,0);
  const embSim=!vazio(ov.embSim),emb=embSim?+ov.embSim:f.vEmb;
  const custo=mp+ins+inj+emb;
  const motivos=[];if(f.temE){if(falta>0)motivos.push(falta+' item'+(falta===1?'':'s')+' sem custo');if(!inj)motivos.push('sem roteiro de injeção')}
  const st=!f.temE?'sem':motivos.length?'parcial':'ok';
  const pm=o.fat/o.q,sim=+ov.precoSim||0,preco=sim||pm;
  let icms,pis,cof;
  if(p.modo==='xml'){icms=preco*o.icms/o.fat;pis=preco*o.pis/o.fat;cof=preco*o.cofins/o.fat}
  else{icms=preco*p.icms/100;pis=(preco-icms)*p.pis/100;cof=(preco-icms)*p.cofins/100}
  const imp=icms+pis+cof,liq=preco-imp,frete=preco*p.frete/100,tot=custo+frete,mc=liq-tot;
  /* Outros componentes (itens comprados que não são kg) entram na linha Matéria-prima desde 23/11/2026 (pedido do Chai: sem linha Outros insumos). */
  return {...o,f,mps,outros,mpKgV:mp,mpTot:mp+ins,injs,mp:mp+ins,ins,inj,emb,embCalc:f.vEmb,embSim,custo,st,motivos,pm,sim,preco,icms,pis,cof,imp,liq,frete,tot,mc,mcp:preco?mc/preco:0};
}
function renderFpVenda(){
  const box=$('v-fpvenda');
  if(!fatLinhas()||!M.dados.estruturas||!rotLinhas()||!M.dados.entradas){box.innerHTML=esperando('Carregando faturamento, estruturas, roteiro e entradas…');Promise.all([carregar('faturamento'),carregar('estruturas'),carregar('roteiro'),carregar('entradas')]).then(()=>{if(M.atual==='fpvenda')renderFpVenda()}).catch(()=>box.innerHTML=esperando('Não foi possível carregar os dados.'));return}
  const p=fpvPrem(),gr=ui('fpv_grupo','todos'),q=ui('b_fpv',''),so=ui('fpv_custo','todos'),op=ui('fpv_op','todas'),exp=ui('fpv_exp',()=>new Set());
  const todas=fpvLinhas().map(o=>fpvCalc(o,p));
  const R=todas.filter(r=>(gr==='todos'||r.grupo===gr)&&(so==='todos'||(so==='ok'?r.st==='ok':r.st!=='ok'))&&(op==='todas'||(op==='indust')===r.indust)&&casa(`${r.cod} ${r.desc} ${[...r.cli.keys()].join(' ')}`,q)).sort(fpvOrdem);
  const ok=R.filter(r=>r.st==='ok'),fatOk=ok.reduce((a,r)=>a+r.fat,0),fatT=R.reduce((a,r)=>a+r.fat,0);
  const mcPond=fatOk?ok.reduce((a,r)=>a+r.mcp*r.fat,0)/fatOk:null,mcSimp=ok.length?ok.reduce((a,r)=>a+r.mcp,0)/ok.length:null;
  M._fpvExport=()=>R;
  const pc=v=>isFinite(v)?(v*100).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}).replace('-','−')+'%':'–';
  const pc2=v=>(+v||0).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
  const v2=v=>Math.abs(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  /* Preço de venda com 3 casas (pedido do Chai, 23/11/2026); os demais valores com 2. */
  const v3=v=>Math.abs(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3});
  const cor=v=>v===null?'':v<0?' neg':' pos';
  const pin=(k,l)=>`<label class="fpv-pin"><span>${l}</span><span class="pct-in"><input class="custo" type="text" inputmode="decimal" id="fpvp_${k}" data-fpvprem="${k}" value="${String(p[k]).replace('.',',')}" aria-label="${l} em %"${p.modo==='xml'&&['icms','pis','cofins'].includes(k)?' disabled':''}> %</span></label>`;
  let h=`<div class="tools fpv-topo"><div class="seg" role="group" aria-label="Grupo de clientes">${FPV_GRUPOS.map(([k,l])=>`<button type="button" data-uiset="fpv_grupo" data-v="${k}" aria-pressed="${gr===k}">${esc(l)}</button>`).join('')}</div>
  <span class="cresce"></span><button type="button" class="bt" id="fpvExcel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14"/></svg>Exportar Excel</button><button type="button" class="bt" id="fpvPdf"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>PDF</button></div>
  <div class="tools filtros">${periodoUI('fpv')}${selUI('fpv_op',[['todas','Venda e industrialização'],['venda','Só venda'],['indust','Só industrialização']],'Operação','todas')}${selUI('fpv_custo',[['todos','Todos'],['ok','Com custo completo'],['falta','Sem custo ou parcial']],'Custo')}${buscaUI('fpv','Produto, código ou cliente')}</div>
  <div class="cards3 fpv-kpis"><div class="card-k verde"><span>MC média ponderada</span><b class="${cor(mcPond)}">${mcPond===null?'–':pc(mcPond)}</b><small class="muted">Pelo faturamento do período · média simples <b>${mcSimp===null?'–':pc(mcSimp)}</b></small></div>
  <div class="card-k"><span>Faturamento do período</span><b>${brl0(fatT)}</b><small class="muted">${esc(perTexto(ui('per_fpv',()=>({}))))} · ${R.length} produto${R.length===1?'':'s'}</small></div>
  <div class="card-k"><span>Produtos com custo completo</span><b>${ok.length} de ${R.length}</b><small class="muted">${brl0(fatOk)} do faturamento entra na MC média</small></div></div>
  <details class="fpv-prem"${ui('fpv_premab',false)?' open':''}><summary>Premissas <span class="small muted">ICMS ${p.modo==='xml'?'das notas':pc2(p.icms)} · PIS ${p.modo==='xml'?'das notas':pc2(p.pis)} · COFINS ${p.modo==='xml'?'das notas':pc2(p.cofins)} · Frete ${pc2(p.frete)} · Hora máquina R$ ${v2(p.horaMaq)}</span></summary>
  <div class="fpv-prem-in"><div class="seg" role="group" aria-label="Impostos">${[['prem','Impostos pelas premissas'],['xml','Impostos das notas (XML)']].map(([k,l])=>`<button type="button" data-fpvmodo="${k}" aria-pressed="${p.modo===k}">${l}</button>`).join('')}</div>
  ${pin('icms','ICMS')}${pin('pis','PIS')}${pin('cofins','COFINS')}${pin('frete','Frete s/ vendas')}</div></details>`;
  if(!R.length){box.innerHTML=h+esperando('Nenhum produto faturado com esse filtro.');return}
  const val=(v,P,o={})=>`<td class="num${o.cls||''}"><span class="fpv-v">${o.neg&&v>0.005?'−':''}${v2(v)}</span><small>${pc(P?v/P:NaN)}</small></td>`;
  const semC=r=>`<td class="num fpv-semc">${r.st==='sem'?'Sem custo':'–'}</td>`;
  const tg=(k,l)=>`<button type="button" class="fpv-tg" data-fpvexp="${k}" aria-expanded="${exp.has(k)}"><i aria-hidden="true">${exp.has(k)?'▾':'▸'}</i>${l}</button>`;
  const lin=(rot,cel,cls='')=>`<tr class="${cls}"><th scope="row" class="fpv-rot">${rot}</th>${R.map(cel).join('')}</tr>`;
  const ini=d=>esc(String(d||'').replace(/[^A-Za-zÀ-ú0-9 ]/g,' ').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?');
  const status=r=>r.st==='ok'?'':r.st==='sem'?'<span class="pill p-stop">Sem custo</span>':`<span class="pill p-warn" title="${esc(r.motivos.join(' · '))}">Parcial</span>`;
  const qd=ui('fpv_q',null);
  let t=`<div class="fpv-wrap"><table class="fpv"><thead><tr><th class="fpv-rot fpv-canto">Produto</th>${R.map(r=>`<th class="fpv-prod" scope="col"><div class="fpv-cab"><span class="fpv-ic" aria-hidden="true">${ini(r.desc)}</span><b title="${esc(r.desc)}">${esc(r.desc)}</b></div><small class="mono" title="${esc([...r.cli.keys()].join(', '))}">${esc(r.cod)}</small><span class="fpv-tags">${r.indust?'<span class="pill p-info" title="Mais da metade do valor em CFOP x124/x125. O material que o cliente envia (remessa x901) não entra no custo.">Industrialização</span>':''}${status(r)}</span></th>`).join('')}</tr></thead><tbody>`;
  t+=lin('Preço de venda',(r,i)=>`<td class="num fpv-preco"><input class="custo${r.sim?' manual':''}" type="text" inputmode="decimal" id="fpvpr_${i}" data-fpvpreco="${esc(r.cod)}" value="${v3(r.preco)}" title="Preço médio faturado: ${v3(r.pm)} · ${num(r.q,0)} ${esc((r.un||'').toLowerCase())}" aria-label="Preço de venda de ${esc(r.desc)}">${r.sim?`<button type="button" class="fpv-lk" data-fpvlimpa="${esc(r.cod)}" title="Voltar ao preço médio faturado (${v3(r.pm)})" aria-label="Voltar ao preço médio">↺</button>`:''}<small class="fpv-pm" title="Preço médio faturado no período">atual ${v3(r.pm)}</small></td>`,'fpv-l-preco');
  t+=lin(`${tg('imp','(−) Impostos')} <span class="fpv-pp">${p.modo==='xml'?'notas':pc((p.icms+(100-p.icms)*(p.pis+p.cofins)/100)/100)}</span>`,r=>val(r.imp,r.preco,{neg:1}));
  if(exp.has('imp'))t+=lin('ICMS',r=>val(r.icms,r.preco,{neg:1}),'fpv-sub')+lin('PIS',r=>val(r.pis,r.preco,{neg:1}),'fpv-sub')+lin('COFINS',r=>val(r.cof,r.preco,{neg:1}),'fpv-sub');
  t+=lin('(=) Preço líquido',r=>val(r.liq,r.preco),'fpv-forte');
  const clic=(r,k,v)=>r.st==='sem'?semC(r):`<td class="num fpv-clic${qd&&qd.cod===r.cod&&qd.k===k?' on':''}" data-fpvq="${k}|${esc(r.cod)}" role="button" tabindex="0" title="Abrir ${k==='mp'?'a matéria-prima':'o custo de injeção'} deste produto"><span class="fpv-v">${v>0.005?'−':''}${v2(v)}</span><small>${pc(r.preco?v/r.preco:NaN)}</small></td>`;
  t+=lin('Matéria-prima',r=>clic(r,'mp',r.mp));
  t+=lin('Custo injeção',r=>clic(r,'inj',r.inj));
  t+=lin('Embalagem',(r,i)=>r.st==='sem'?semC(r):`<td class="num fpv-preco fpv-emb"><input class="custo${r.embSim?' manual':''}" type="text" inputmode="decimal" id="fpve_${i}" data-fpvemb="${esc(r.cod)}" value="${v2(r.emb)}" title="Calculada pela estrutura: ${v2(r.embCalc)}" aria-label="Embalagem por peça de ${esc(r.desc)}">${r.embSim?`<button type="button" class="fpv-lk" data-fpvembl="${esc(r.cod)}" title="Voltar à embalagem calculada (${v2(r.embCalc)})" aria-label="Voltar à embalagem calculada">↺</button>`:''}<small>${pc(r.preco?r.emb/r.preco:NaN)}</small></td>`);
  t+=lin(`Frete s/ vendas <span class="fpv-pp">${pc2(p.frete)}</span>`,r=>val(r.frete,r.preco,{neg:1}));
  t+=lin('Total custos',r=>r.st==='sem'?semC(r):val(r.tot,r.preco,{neg:1}),'fpv-forte');
  t+=lin('MC',r=>r.st==='sem'?semC(r):`<td class="num fpv-mc${r.mc<0?' neg':' pos'}${r.st==='parcial'?' parcial':''}"${r.st==='parcial'?` title="Custo parcial: ${esc(r.motivos.join(' · '))}"`:''}><span class="fpv-v">${r.mc<-0.005?'−':''}${v2(r.mc)}</span><b>${pc(r.mcp)}</b></td>`,'fpv-l-mc');
  t+='</tbody></table></div>';
  /* Quadro de baixo: todas as matérias-primas com o R$/kg usado aqui e a hora máquina. Vale só nesta aba. */
  const usoMp=new Map();for(const r of R)for(const x of r.mps)if(!x.cl&&!x.zv)usoMp.set(x.cod,(usoMp.get(x.cod)||0)+1);
  const qb=ui('b_fpvmp','');
  const MPs=materiasPrimas().map(c=>({c,d:descDe(c),compra:custoComp(c)?.v??null,alt:p.mpKg[c],n:usoMp.get(c)||0})).filter(x=>casa(`${x.c} ${x.d}`,qb)).sort((a,b)=>b.n-a.n||COLL.compare(a.d,b.d));
  t+=`<div class="fpv-mat"><div class="fpv-mat-cab"><h3>Materiais e hora máquina</h3><label class="busca"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg><input type="search" id="mb_fpvmp" data-mb="fpvmp" placeholder="Buscar material…" value="${esc(qb)}" aria-label="Buscar material"></label></div>
  <div class="scroll fpv-mat-l"><table class="compacto"><thead><tr><th>Código</th><th>Material</th><th class="num">Última compra R$/kg</th><th class="num">R$/kg na formação</th><th class="num">Produtos na tela</th></tr></thead><tbody>${MPs.map(x=>`<tr><td class="mono">${esc(x.c)}</td><td>${esc(x.d)}</td><td class="num">${x.compra===null?'<span class="txt-stop">sem custo</span>':v2(x.compra)}</td><td class="num"><input class="custo${vazio(x.alt)?'':' manual'}" type="text" inputmode="decimal" id="fpvkg_${esc(x.c)}" data-fpvkg="${esc(x.c)}" value="${vazio(x.alt)?'':v2(x.alt)}" placeholder="${x.compra===null?'preencher':v2(x.compra)}" aria-label="R$ por kg de ${esc(x.d)}"></td><td class="num">${x.n||''}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">Nenhum material com essa busca.</td></tr>'}</tbody></table></div>
  <div class="fpv-hora"><label class="fpv-pin"><span>Valor da hora máquina (todos os itens)</span><span class="pct-in">R$ <input class="custo" type="text" inputmode="decimal" id="fpvp_horaMaq" data-fpvprem="horaMaq" value="${v2(p.horaMaq)}" aria-label="Valor da hora máquina em reais"></span></label></div>
  <p class="small muted">Valores digitados aqui mudam só a Formação de preço. Em branco, vale a última compra.</p></div>`;
  /* Gaveta lateral do produto clicado: matéria-prima ou injeção. */
  const rq=qd&&R.find(r=>r.cod===qd.cod);
  if(rq){const peso=rq.mps.reduce((a,x)=>a+x.g,0);
    const cab=`<div class="fpv-gav-cab"><div><small class="muted">${esc(rq.cod)} · ${qd.k==='mp'?num(peso,1)+' g de matéria-prima':num(rq.injs.length,0)+' processo'+(rq.injs.length===1?'':'s')+' de injeção'}</small><h3>${qd.k==='mp'?'Matéria-prima':'Custo injeção'} · ${esc(rq.desc)}</h3></div><button type="button" class="fpv-x" data-fpvfecha="1" aria-label="Fechar">×</button></div>`;
    let corpo;
    if(qd.k==='mp')corpo=`<div class="scroll"><table class="compacto"><thead><tr><th>Item</th><th>Polímero</th><th class="num">Peso (g)</th><th class="num">R$ por kg</th><th class="num">Total</th></tr></thead><tbody>${rq.mps.length?rq.mps.map((x,i)=>`<tr><td>${esc(x.item)}</td><td>${esc(x.desc)}${x.cl?' <span class="pill p-info" title="Enviado pelo cliente (remessa para industrialização): sem custo">cliente</span>':x.zv?' <span class="pill p-info">Vaeso</span>':x.alt?' <span class="pill p-info" title="R$/kg digitado no quadro Materiais">formação</span>':''}</td><td class="num">${num(x.g,2)}</td><td class="num">${x.cl||x.zv?v2(0):`<input class="custo${x.alt?' manual':''}" type="text" inputmode="decimal" id="fpvgkg_${i}" data-fpvkg="${esc(x.cod)}" value="${x.unit===null?'':v2(x.unit)}" placeholder="${x.compraKg===null?'preencher':v2(x.compraKg)}" title="Vale para todos os produtos desta aba que usam ${esc(x.desc)}. Em branco, volta à última compra." aria-label="R$ por kg de ${esc(x.desc)}">`}</td><td class="num">${x.val===null?'–':v2(x.val)}</td></tr>`).join(''):'<tr><td colspan="5" class="empty">Sem matéria-prima em kg na estrutura.</td></tr>'}<tr class="tot"><td colspan="2"><b>Custo de matéria-prima</b></td><td class="num"><b>${num(peso,2)}</b></td><td></td><td class="num"><b>${v2(rq.mpKgV)}</b></td></tr></tbody></table></div>${rq.outros.length?`<h4 class="fpv-gav-sub">Outros componentes</h4><div class="scroll"><table class="compacto"><thead><tr><th>Item</th><th>Componente</th><th class="num">Qtd.</th><th>UM</th><th class="num">R$ por un.</th><th class="num">Total</th></tr></thead><tbody>${rq.outros.map(x=>`<tr><td>${esc(x.item)}</td><td>${esc(x.desc)} <span class="mono small muted">${esc(x.cod)}</span>${x.cl?' <span class="pill p-info" title="Enviado pelo cliente: sem custo">cliente</span>':x.zv?' <span class="pill p-info">Vaeso</span>':''}</td><td class="num">${num(x.q,2)}</td><td>${esc(String(x.um).toLowerCase())}</td><td class="num">${x.unit===null?'<span class="txt-stop">sem custo</span>':v2(x.unit)}</td><td class="num">${x.val===null?'–':v2(x.val)}</td></tr>`).join('')}<tr class="tot"><td colspan="5"><b>Custo dos componentes</b></td><td class="num"><b>${v2(rq.ins)}</b></td></tr></tbody></table></div><div class="fpv-gav-tot"><span>Total da linha Matéria-prima</span><b>${v2(rq.mpTot)}</b></div>`:''}<p class="small muted">O R$ por kg vale para todos os produtos desta aba que usam o material e é o mesmo do quadro Materiais, no fim da tela. Mudar aqui ou lá muda a conta e a margem; Custo NF entrada e Estrutura não mudam.</p>`;
    else{const io=(M.form[rq.cod]||{}).injOv||{};
      corpo=`<div class="scroll"><table class="compacto"><thead><tr><th>Peça</th><th>Molde</th><th class="num">Cavidades</th><th class="num">Ciclo (s)</th><th class="num">Peças/hora</th><th class="num">Qtd.</th><th class="num">Hora máq.</th><th class="num">Custo/peça</th></tr></thead><tbody>${rq.injs.length?rq.injs.map((x,i)=>`<tr><td>${esc(x.desc||x.peca)}<small class="mono muted fpv-blk">${esc(x.peca)}</small></td><td class="mono">${esc(x.molde||'')}</td><td class="num"><input class="custo fpv-in-s${vazio(io[x.peca]?.cav)?'':' manual'}" type="text" inputmode="numeric" id="fpvi_${i}_cav" data-fpvinj="${esc(rq.cod)}|${esc(x.peca)}|cav" value="${num(x.cav,2)}" aria-label="Cavidades de ${esc(x.peca)}"></td><td class="num"><input class="custo fpv-in-s${vazio(io[x.peca]?.ciclo)?'':' manual'}" type="text" inputmode="decimal" id="fpvi_${i}_ciclo" data-fpvinj="${esc(rq.cod)}|${esc(x.peca)}|ciclo" value="${num(x.ciclo,2)}" aria-label="Ciclo em segundos de ${esc(x.peca)}">${x.alt?`<button type="button" class="fpv-lk" data-fpvinjl="${esc(rq.cod)}|${esc(x.peca)}" title="Voltar ao roteiro" aria-label="Voltar ao roteiro">↺</button>`:''}</td><td class="num">${num(x.ph,0)}</td><td class="num">${num(x.mult,2)}</td><td class="num">${v2(p.horaMaq)}</td><td class="num">${v2(x.custo)}</td></tr>`).join(''):'<tr><td colspan="8" class="empty">Sem roteiro de injeção.</td></tr>'}<tr class="tot"><td colspan="7"><b>Custo injeção por produto</b></td><td class="num"><b>${v2(rq.inj)}</b></td></tr></tbody></table></div><p class="small muted">Peças/hora = cavidades × 3.600 ÷ ciclo. Cavidades e ciclo mudados aqui valem só para este produto nesta aba. A hora máquina fica no quadro Materiais, no fim da tela.</p>`}
    t+=`<div class="fpv-fundo" data-fpvfecha="1"></div><aside class="fpv-gav" role="dialog" aria-modal="true" aria-label="${qd.k==='mp'?'Matéria-prima':'Custo injeção'} de ${esc(rq.desc)}">${cab}${corpo}</aside>`}
  box.innerHTML=h+t;
}
function exportaFpv(){const R=M._fpvExport&&M._fpvExport();if(!R)return;
  const C=[['Código',r=>r.cod],['Descrição',r=>r.desc],['Cliente principal',r=>r.cliP],['Operação',r=>r.indust?'Industrialização':'Venda'],['Situação do custo',r=>r.st==='ok'?'Completo':r.st==='sem'?'Sem custo':'Parcial: '+r.motivos.join(', ')],['Qtd. período',r=>r.q],['Faturamento período',r=>r.fat],['Preço médio',r=>({n:r.pm,d:3})],['Preço de venda',r=>({n:r.preco,d:3})],['ICMS',r=>r.icms],['PIS',r=>r.pis],['COFINS',r=>r.cof],['Impostos',r=>r.imp],['Preço líquido',r=>r.liq],['Matéria-prima (total da linha)',r=>r.mpTot],['dos quais matéria-prima em kg',r=>r.mpKgV],['dos quais outros componentes',r=>r.ins],['Custo injeção',r=>r.inj],['Embalagem',r=>r.emb],['Custo do produto',r=>r.custo],['Frete',r=>r.frete],['Total custos',r=>r.tot],['MC R$',r=>r.st==='sem'?'':r.mc],['MC %',r=>r.st==='sem'?'':Math.round(r.mcp*1000)/10]];
  const cel=v=>v&&typeof v==='object'?v.n.toFixed(v.d).replace('.',','):typeof v==='number'?String(Math.round(v*100)/100).replace('.',','):'"'+String(v??'').replace(/"/g,'""')+'"';
  const lin=[C.map(c=>c[0]).join(';'),...R.map(r=>C.map(c=>cel(c[1](r))).join(';'))];
  baixaCsv('formacao-preco-mc.csv',String.fromCharCode(65279)+lin.join(String.fromCharCode(13,10)))}

/* ---------- Classificação: fornecedores e CFOP ---------- */
/* Cada fornecedor e cada CFOP recebe "gera financeiro" e "movimenta estoque" (sim/não). Fica na coleção classif. */
const SUF_ENT={'101':'Compra para industrialização','102':'Compra para comercialização','124':'Industrialização efetuada por outra empresa','201':'Devolução de venda de produção','202':'Devolução de venda de mercadoria','352':'Aquisição de serviço de transporte (indústria)','353':'Aquisição de serviço de transporte (comércio)','401':'Compra para industrialização com ST','403':'Compra para comercialização com ST','406':'Compra de ativo imobilizado com ST','407':'Compra de uso e consumo com ST','551':'Compra de ativo imobilizado','556':'Compra de material de uso e consumo','653':'Compra de combustível para consumo','901':'Entrada para industrialização por encomenda','902':'Retorno de mercadoria remetida para industrialização','903':'Entrada de mercadoria remetida e não aplicada','908':'Entrada de bem em comodato','910':'Entrada em bonificação, doação ou brinde','912':'Entrada para demonstração','915':'Entrada para conserto ou reparo','916':'Retorno de mercadoria remetida para conserto','922':'Lançamento de simples faturamento (entrega futura)','933':'Aquisição de serviço tributado pelo ISSQN','949':'Outra entrada não especificada'};
const SUF_SAI={'101':'Venda de produção do estabelecimento','102':'Venda de mercadoria adquirida','124':'Industrialização efetuada para outra empresa','125':'Industrialização para outra empresa (sem trânsito)','201':'Devolução de compra para industrialização','202':'Devolução de compra para comercialização','401':'Venda de produção com ST','403':'Venda de mercadoria com ST','405':'Venda de mercadoria com ST (substituído)','556':'Devolução de compra de uso e consumo','901':'Remessa para industrialização por encomenda','902':'Retorno de mercadoria usada na industrialização','903':'Retorno de mercadoria recebida e não aplicada','910':'Remessa em bonificação, doação ou brinde','912':'Remessa para demonstração','913':'Retorno de demonstração','915':'Remessa para conserto ou reparo','916':'Retorno de conserto ou reparo','949':'Outra saída não especificada'};
function descCfop(c){c=String(c||'');if(CFOP_DESC[c])return CFOP_DESC[c];const s=c.slice(1);const ent='123'.includes(c[0]);const d=(ent?SUF_ENT:SUF_SAI)[s];return d?d+(c[0]==='2'||c[0]==='6'?' (fora do estado)':c[0]==='3'||c[0]==='7'?' (exterior)':''):''}
const cls=(tipo,id)=>M.classif[tipo+'_'+id]||{};
/* Linha: vale a classificação do CFOP; sem ela, a do fornecedor. */
/* Fornecedor: vale a escolha manual; sem ela, a dos CFOPs que ele usa, se todos concordam. Se discordam, fica "diverge" até o usuário escolher. */
function classeForn(k){
  const man=cls('forn',k);const f=(M.dados.fornecedores||[]).find(x=>x.k===k);const out={};
  for(const campo of ['fin','est']){
    if(man[campo]){out[campo]=man[campo];out[campo+'Src']='manual';continue}
    const vs=new Set((f?f.cfops:[]).map(c=>cls('cfop',c)[campo]||''));
    if(vs.size===1&&!vs.has('')){out[campo]=[...vs][0];out[campo+'Src']='cfop'}
    else{out[campo]='';out[campo+'Src']=vs.size>1&&[...vs].some(Boolean)?'diverge':''}
  }
  return out;
}
function classeLinha(cfop,forn){const c=cls('cfop',cfop),f=forn?classeForn(forn):{};return {fin:c.fin||f.fin||'',est:c.est||f.est||''}}
const SN=v=>v==='sim'?'<span class="pill p-done">Sim</span>':v==='nao'?'<span class="pill p-open">Não</span>':'<span class="muted">–</span>';
function filtroClasseUI(k){const d=k==='forn'?[]:[];return selUI(k+'_fin',[['todos','Todos'],['sim','Gera financeiro'],['nao','Não gera financeiro'],...d,['sem','Sem classificação']],'Financeiro')+selUI(k+'_est',[['todos','Todos'],['sim','Movimenta estoque'],['nao','Não movimenta estoque'],...d,['sem','Sem classificação']],'Estoque')}
/* Produtos: caixas "Gera financeiro" e "Movimenta estoque", marcadas por padrão; marcada = só itens com "sim". */
function chkClasseUI(k){return ['fin','est'].map(c=>`<label class="chk-cls"><input type="checkbox" data-uichk="${k}_${c}chk" ${ui(k+'_'+c+'chk',true)?'checked':''}> ${c==='fin'?'Gera financeiro':'Movimenta estoque'}</label>`).join('')}
function passaChk(k,c){return (!ui(k+'_finchk',true)||c.fin==='sim')&&(!ui(k+'_estchk',true)||c.est==='sim')}
function passaClasse(k,c){const f=ui(k+'_fin','todos'),e=ui(k+'_est','todos');const ok=(v,x,src)=>v==='todos'||(v==='div'?src==='diverge':v==='sem'?!x:x===v);return ok(f,c.fin,c.finSrc)&&ok(e,c.est,c.estSrc)}
function selClasse(tipo,id,campo){const v=cls(tipo,id)[campo]||'';return `<select class="clsel ${v}" data-cls="${tipo}" data-id="${esc(id)}" data-campo="${campo}" aria-label="${campo==='fin'?'Gera financeiro':'Movimenta estoque'}"><option value="" ${!v?'selected':''}>–</option><option value="sim" ${v==='sim'?'selected':''}>Sim</option><option value="nao" ${v==='nao'?'selected':''}>Não</option></select>`}
function celForn(r,campo){
  const src=r[campo+'Src'],v=r[campo];
  if(src==='cfop')return `<span title="Pelos CFOPs do fornecedor">${SN(v)}</span>`;
  if(src==='diverge')return `<span class="pill p-info" title="Cada nota segue a classificação do seu CFOP">Por CFOP</span>`;
  return selClasse('forn',r.k,campo);
}
function linhasFornCfop(){
  const nomes=new Map((M.dados.fornecedores||[]).map(f=>[f.k,f.nome]));const g=new Map();
  for(const n of notasEntrada()){const fk=n.forn||'';if(!fk&&!n.nome)continue;
    for(const i of n.itens){const k=(fk||n.nome)+'|'+i.cfop;let o=g.get(k);
      if(!o){o={k,forn:fk,nome:nomes.get(fk)||n.nome||'',cfop:i.cfop,n:0,total:0,notas:new Set(),ultima:''};g.set(k,o)}
      o.n++;o.total+=i.total;o.notas.add(n.k);if(n.emissao>o.ultima)o.ultima=n.emissao}}
  const R=[...g.values()];const tot=new Map();for(const r of R){const fk=r.forn||r.nome;tot.set(fk,(tot.get(fk)||0)+r.total)}
  const nC=new Map();for(const r of R){const fk=r.forn||r.nome;nC.set(fk,(nC.get(fk)||0)+1)}
  return R.map(r=>{const c=cls('cfop',r.cfop),fk=r.forn||r.nome;return {...r,nNotas:r.notas.size,gTot:tot.get(fk),nCfop:nC.get(fk),cat:c.cat||'',fin:c.fin||'',est:c.est||''}});
}
function renderForn(){
  const box=$('v-forn');
  if(!M.dados.fornecedores||!M.dados.entradas){box.innerHTML=esperando('Carregando os fornecedores…');Promise.all([carregar('fornecedores'),carregar('entradas')]).then(renderForn).catch(()=>box.innerHTML=esperando('Não foi possível carregar os fornecedores.'));return}
  const q=ui('b_forn',''),catF=ui('forn_cat','todos');
  const todas=linhasFornCfop();
  const R=todas.filter(r=>casa(`${r.forn} ${r.nome} ${r.cfop} ${descCfop(r.cfop)}`,q)&&passaClasse('forn',r)&&(catF==='todos'||(catF==='sem'?!r.cat:r.cat===catF)));
  const nForn=new Set(todas.map(r=>r.forn||r.nome)).size,semCat=todas.filter(r=>!r.cat).length;
  box.innerHTML=`<div class="tools filtros">${buscaUI('forn','Código, nome ou CFOP')}${selUI('forn_cat',[['todos','Todas'],...categorias().map(c=>[c,c]),['sem','Sem classificação']],'Classificação')}${filtroClasseUI('forn')}</div><p class="small muted">${nForn} fornecedores em ${todas.length} linhas: uma por CFOP usado. A classificação, o financeiro e o estoque vêm do CFOP; ${semCat} linha${semCat===1?'':'s'} com CFOP sem classificação. Clique em "classificar" para abrir o CFOP.</p>`+
  tabela('forn',[{k:'forn',l:'Código',cls:()=>'mono'},{k:'nome',l:'Fornecedor',cls:()=>'trunca',f:r=>`<span title="${esc(r.nome)}">${r.nome?esc(r.nome):'<span class="muted">Sem nome</span>'}</span>${r.nCfop>1?` <span class="small muted">· ${r.nCfop} CFOPs</span>`:''}`},
    {k:'cfop',l:'CFOP',cls:()=>'mono'},{k:'_d',l:'Descrição do CFOP',cls:()=>'trunca',v:r=>descCfop(r.cfop),f:r=>`<span title="${esc(descCfop(r.cfop))}">${esc(descCfop(r.cfop)||'–')}</span>`},
    {k:'nNotas',l:'Notas',num:1},{k:'total',l:'Valor',num:1,v:r=>r.gTot+r.total/1e9,f:r=>brl(r.total)},{k:'ultima',l:'Última',f:r=>dt(r.ultima)},
    {k:'cat',l:'Classificação',f:r=>r.cat?`<span class="pill cat-pill" style="--cc:${corCat(r.cat)}">${esc(r.cat)}</span>`:`<button class="lnk" data-ircfop="${esc(r.cfop)}">classificar</button>`},
    {k:'fin',l:'Financeiro',f:r=>SN(r.fin)},{k:'est',l:'Estoque',f:r=>SN(r.est)}],R,{ordem:'total',desc:true,cls:'compacto fit',porPagina:100});
}
function cfopsTodos(){
  const m=new Map();const add=(c,o,v)=>{if(!c)return;const x=m.get(c)||{c,ent:0,sai:0,vEnt:0,vSai:0};x[o]++;x[o==='ent'?'vEnt':'vSai']+=+v||0;m.set(c,x)};
  for(const l of fatLinhas()||[])add(l.cfop,'sai',l.total);
  const j=M.dados.entradas;if(j){const iC=j.colunas.indexOf('Cod. Fiscal'),iT=j.colunas.indexOf('Vlr.Total');for(const r of j.linhas)add(r[0]==='Qive'?cfopEntrada(r[iC]):String(r[iC]||''),'ent',r[iT])}
  return [...m.values()];
}
function renderCfop(){
  const box=$('v-cfop');
  if(!fatLinhas()||!M.dados.entradas){box.innerHTML=esperando('Carregando os CFOPs…');Promise.all([carregar('faturamento'),carregar('entradas')]).then(renderCfop).catch(()=>box.innerHTML=esperando('Não foi possível carregar os CFOPs.'));return}
  const q=ui('b_cfop',''),lado=ui('cfop_lado','Entrada');
  const all=cfopsTodos();
  const R=all.map(x=>({...x,desc:descCfop(x.c),lado:'123'.includes(x.c[0])?'Entrada':'Saída',n:x.ent+x.sai,valor:x.vEnt+x.vSai,tipo:'123'.includes(x.c[0])?'':tipoCfop(x.c).t,fin:cls('cfop',x.c).fin||'',est:cls('cfop',x.c).est||''})).filter(r=>r.lado===lado&&casa(`${r.c} ${r.desc}`,q)&&passaClasse('cfop',r));
  const feitos=all.filter(x=>cls('cfop',x.c).fin||cls('cfop',x.c).est).length;
  const nLado=l=>all.filter(x=>('123'.includes(x.c[0])?'Entrada':'Saída')===l).length;
  box.innerHTML=`<nav class="nfa-tabs cfop-abas" aria-label="Tipo de CFOP">${[['Entrada','CFOP de entrada'],['Saída','CFOP de saída']].map(([k,l])=>`<button data-uiset="cfop_lado" data-v="${k}" aria-pressed="${lado===k}">${l} <span class="small">${nLado(k)}</span></button>`).join('')}</nav><div class="tools filtros">${buscaUI('cfop','CFOP ou descrição')}${filtroClasseUI('cfop')}<span class="cresce"></span><label class="campo"><span>Nova classificação</span><input id="novaCat" placeholder="Ex.: Manutenção" maxlength="40"></label><button class="bt" data-novacat="1">+ Criar</button></div><p class="small muted">${feitos} de ${all.length} com financeiro ou estoque. ${all.filter(x=>cls('cfop',x.c).cat).length} com classificação. Os fornecedores puxam a classificação dos CFOPs que usam.</p>`+
  tabela('cfop',[{k:'c',l:'CFOP',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:r=>r.desc?esc(r.desc):'<span class="muted">Sem descrição cadastrada</span>'},...(lado==='Saída'?[{k:'tipo',l:'Tipo',f:r=>r.tipo?`<span class="pill ${tipoCfop(r.c).cl}">${r.tipo}</span>`:''}]:[]),{k:'n',l:'Itens',num:1},{k:'valor',l:'Valor',num:1,f:r=>brl(r.valor)},{k:'cat',l:'Classificação',v:r=>cls('cfop',r.c).cat||'',f:r=>selCat(r.c,'cfop')},{k:'fin',l:'Financeiro',f:r=>selClasse('cfop',r.c,'fin')},{k:'est',l:'Estoque',f:r=>selClasse('cfop',r.c,'est')}],R,{ordem:'n',desc:true,cls:'compacto fit'});
}

/* ---------- Cadastros: clientes e produtos ---------- */
function renderClientes(){
  const box=$('v-clientes');const L=fatLinhas();
  if(!L){box.innerHTML=esperando('Carregando os clientes…');carregar('faturamento').then(renderClientes).catch(()=>box.innerHTML=esperando('Não foi possível carregar os clientes.'));return}
  const q=ui('b_cli','');
  const porCli=new Map();
  for(const l of L){if(!noPeriodo('cli',l.data))continue;const o=porCli.get(l.destNome)||{nome:l.destNome,cnpj:l.destCnpj,receita:0,retorno:0,outras:0,notas:new Set(),prods:new Set(),primeiro:l.data,ultimo:l.data};
    const t=tipoCfop(l.cfop).t;if(t==='Receita')o.receita+=l.total;else if(t==='Retorno')o.retorno+=l.total;else o.outras+=l.total;
    o.notas.add(l.nota);o.prods.add(l.cod);if(l.data<o.primeiro)o.primeiro=l.data;if(l.data>o.ultimo)o.ultimo=l.data;porCli.set(l.destNome,o)}
  const ehP=n=>PRINCIPAIS.some(([k])=>n.includes(k));
  const R=[...porCli.values()].map(o=>({...o,nNotas:o.notas.size,nProd:o.prods.size,principal:ehP(o.nome)?1:0})).filter(r=>casa(`${r.nome} ${r.cnpj}`,q));
  box.innerHTML=`<div class="tools filtros">${periodoUI('cli')}${buscaUI('cli','Nome ou CNPJ')}</div>`+
  tabela('cli',[{k:'principal',l:'',v:r=>r.principal,f:r=>r.principal?'<span title="Cliente principal">★</span>':''},{k:'nome',l:'Cliente',cls:()=>'trunca',f:r=>`<span title="${esc(r.nome)}">${esc(r.nome)}</span>`},{k:'cnpj',l:'CNPJ',cls:()=>'mono'},{k:'receita',l:'Receita',num:1,f:r=>brl(r.receita)},{k:'retorno',l:'Retorno',num:1,f:r=>r.retorno?brl(r.retorno):'<span class="muted">–</span>'},{k:'outras',l:'Outras saídas',num:1,f:r=>r.outras?brl(r.outras):'<span class="muted">–</span>'},{k:'nNotas',l:'Notas',num:1},{k:'nProd',l:'Produtos',num:1},{k:'primeiro',l:'Primeiro',f:r=>dt(r.primeiro)},{k:'ultimo',l:'Último',f:r=>dt(r.ultimo)}],R,{ordem:'receita',desc:true,cls:'compacto fit'});
}
/* De linha ou fora de linha (pedido do Chai, 01/12/2026): prodlinha/<código> {linha:'linha'|'fora', em, por}. Sem marca = de linha. */
/* Ativo = de linha; Inativo = fora de linha (Cadastros › Produtos). */
const ATIVOS=[['ativos','Ativos'],['inativos','Inativos'],['todos','Todos']];
/* Cadastro de produtos (pedido do Chai, 09/12/2026): é a base de Estrutura e Estoque. Produto que não está em Cadastros › Produtos
   (faturamento, notas não canceladas) não aparece nessas telas. Componentes de estrutura vêm do cadastro: produtos, entradas e itens já usados nas estruturas. */
function cadProdutos(){const L=fatLinhas();if(!L)return null;if(M._cadProdL!==L){M._cadProd=new Set(L.map(l=>String(l.cod||'').trim().toUpperCase()).filter(Boolean));M._cadProdL=L}return M._cadProd}
const noCadastro=c=>{const s=cadProdutos();return !s||s.has(String(c||'').trim().toUpperCase())};
const linhaProd=c=>((M.prodLinha||{})[String(c)]||{}).linha==='fora'?'fora':'linha';
function renderProdutos(){
  const box=$('v-produtos');const L=fatLinhas();
  if(!L||!M.dados.estruturas){box.innerHTML=esperando('Carregando os produtos…');Promise.all([carregar('faturamento'),carregar('estruturas')]).then(renderProdutos).catch(()=>box.innerHTML=esperando('Não foi possível carregar os produtos.'));return}
  const aba=ui('prod_aba','saidas');const abas=`<nav class="nfa-tabs cfop-abas" aria-label="Tipo de produto">${[['saidas','Saídas (faturamento)'],['entradas','Entradas (compras)']].map(([k,l])=>`<button data-uiset="prod_aba" data-v="${k}" aria-pressed="${aba===k}">${l}</button>`).join('')}</nav>`;
  if(aba==='entradas'){renderProdEntradas(box,abas);return}
  const E=M.dados.estruturas;
  const cfops=[...new Set(L.map(l=>l.cfop))].sort();const clientes=[...new Set(L.map(l=>l.destNome))].sort(COLL.compare);
  const cf=ui('prod_cfop','todos'),cli=ui('prod_cli','todos'),q=ui('b_prod',''),lf=ui('prod_linha','linha');
  const g=new Map();
  for(const l of L){if(!noPeriodo('prod',l.data)||(cf!=='todos'&&l.cfop!==cf)||(cli!=='todos'&&l.destNome!==cli)||!passaChk('prod',classeLinha(l.cfop)))continue;
    const o=g.get(l.cod)||{cod:l.cod,desc:l.desc,un:l.un,ncm:l.ncm,cfops:new Set(),clientes:new Set(),q:0,total:0,notas:new Set(),ultimo:''};
    o.cfops.add(l.cfop);o.clientes.add(l.destNome);o.q+=l.q;o.total+=l.total;o.notas.add(l.nota);if(l.data>o.ultimo)o.ultimo=l.data;g.set(l.cod,o)}
  const R=[...g.values()].map(o=>({...o,cfopTxt:[...o.cfops].sort().join(', '),cliTxt:[...o.clientes].sort(COLL.compare).join(', '),preco:o.q?o.total/o.q:0,nNotas:o.notas.size,estrutura:E.arvore[o.cod]?'Sim':'Não'})).map(r=>({...r,linha:linhaProd(r.cod)})).filter(r=>(lf==='todos'||r.linha===lf)&&casa(`${r.cod} ${r.desc} ${r.ncm} ${r.cliTxt}`,q));
  box.innerHTML=abas+`<div class="tools filtros">${selUI('prod_linha',[['linha','De linha'],['fora','Fora de linha'],['todos','Todos']],'Situação','linha')}${periodoUI('prod')}${selUI('prod_cfop',[['todos','Todos os CFOPs'],...cfops.map(c=>[c,c+' · '+(descCfop(c)||tipoCfop(c).t)])],'CFOP')}${selUI('prod_cli',[['todos','Todos os clientes'],...clientes.map(c=>[c,c])],'Cliente')}${buscaUI('prod','Código, descrição, NCM ou cliente')}${chkClasseUI('prod')}</div>`+
  tabela('prod',[{k:'cod',l:'Código',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:r=>`<span title="${esc(r.desc)}">${esc(r.desc)}</span>`},{k:'un',l:'UM'},{k:'cliTxt',l:'Cliente',cls:()=>'estreita',f:r=>`<span title="${esc(r.cliTxt)}">${esc(r.cliTxt)}</span>`},{k:'q',l:'Qtde',num:1,f:r=>num(r.q,0)},{k:'preco',l:'Preço',num:1,f:r=>num(r.preco,2)},{k:'total',l:'Valor',num:1,f:r=>brl(r.total)},{k:'ultimo',l:'Último',f:r=>dt(r.ultimo)},{k:'linha',l:'Situação',v:r=>r.linha==='linha'?'De linha':'Fora de linha',f:r=>`<select class="clsel prod-linha${r.linha==='fora'?' fora':''}" data-prodlinha="${esc(r.cod)}" aria-label="Situação do produto ${esc(r.cod)}"><option value="linha"${r.linha==='linha'?' selected':''}>De linha</option><option value="fora"${r.linha==='fora'?' selected':''}>Fora de linha</option></select>`}],R,{ordem:'total',desc:true,cls:'compacto fit'});
}

/* ---------- Entradas: NF-e ---------- */
/* ---------- Entradas: análise de NF-e, CT-e e NFS-e ---------- */
/* Classificação do fornecedor (categoria) fica em classif/forn_<código>.cat. A lista de categorias fica em config/categorias. */
const CAT_PADRAO=['Matéria-prima','Industrialização','Fretes','Prestador Serviço','Embalagem','Imobilizado em andamento','Uso e consumo','Telefonia'];
const categorias=()=>(M.cats&&M.cats.length)?M.cats:CAT_PADRAO;
const SEM_CAT='Sem classificação',DEMAIS='Demais categorias';
const corCat=c=>{const i=categorias().indexOf(c);return i>=0&&i<8?`var(--c${i+1})`:c===SEM_CAT?'var(--c-sem)':'var(--c0)'};
const n0=v=>Math.round(+v||0).toLocaleString('pt-BR');
const mesTxt=m=>MESES[+m.slice(5,7)-1]+'/'+m.slice(0,4);
function tipoDocLinha(cfop,tes){const s=String(cfop||'').slice(1);if(s==='352'||s==='353')return 'CT-e';if(s==='933'||String(tes)==='91'||String(tes)==='091')return 'NFS-e';return 'NF-e'}
function selCat(k,tipo='forn'){const v=cls(tipo,k).cat||'';return `<select class="clsel cat" data-cls="${tipo}" data-id="${esc(k)}" data-campo="cat" aria-label="Classificação"><option value="" ${!v?'selected':''}>–</option>${categorias().map(c=>`<option ${v===c?'selected':''}>${esc(c)}</option>`).join('')}</select>`}
/* Notas agrupadas: planilha do Protheus e Qive (NF-e) mais CT-e e NFS-e do Qive que não estão na planilha. */
/* No XML do Qive o CFOP é o de saída do fornecedor (5xxx/6xxx/7xxx). Para classificar a entrada, troca o primeiro dígito (5901 vira 1901). */
const cfopEntrada=c=>{c=String(c||'');return /^[567]\d{3}$/.test(c)?String(+c[0]-4)+c.slice(1):c};
function baseEntradas(){
  if(M._nfBase)return M._nfBase;
  const j=M.dados.entradas,C=j.colunas,ix=n=>C.indexOf(n);
  const I={doc:ix('Documento'),forn:ix('Forn/Cliente'),nome:ix('Nome Fornecedor'),em:ix('DT Emissao'),dig:ix('DT Digitacao'),cf:ix('Cod. Fiscal'),tes:ix('Tipo Entrada'),tot:ix('Vlr.Total'),ipi:ix('Vlr.IPI'),prod:ix('Produto'),desc:ix('Desc.Produto'),un:ix('Unidade'),q:ix('Quantidade'),unit:ix('Vlr.Unitario'),serie:ix('Serie')};
  const g=new Map();
  for(const r of j.linhas){
    const doc=String(r[I.doc]||'').padStart(9,'0'),forn=String(r[I.forn]||''),k=doc+'|'+(forn||r[I.nome]);
    let n=g.get(k);
    if(!n){n={k,doc,serie:String(r[I.serie]||''),forn,nome:r[I.nome]||'',emissao:String(r[I.em]||r[I.dig]||'').slice(0,10),origem:r[0],tipo:tipoDocLinha(r[I.cf],r[I.tes]),itens:[],valor:0};g.set(k,n)}
    const v=(+r[I.tot]||0)+(+r[I.ipi]||0);n.valor+=v;
    const cx=String(r[I.cf]||'');n.itens.push({prod:String(r[I.prod]??''),desc:r[I.desc]||'',un:r[I.un]||'',q:+r[I.q]||0,unit:+r[I.unit]||0,total:v,cfop:cfopEntrada(cx),cfopXml:cx});
  }
  M._nfBase=[...g.values()];return M._nfBase;
}
function notasEntrada(){
  const base=baseEntradas();const vistos=new Set(base.map(n=>n.doc+'|'+n.forn));const out=[...base];
  for(const n of (typeof S!=='undefined'&&S.notasTodas)||[]){
    if(n.tipo==='NF-e'||n.cancelada||!n.emissao)continue;
    const doc=String(n.doc||'').padStart(9,'0');if(n.forn&&vistos.has(doc+'|'+n.forn))continue;
    const cf=String(cfopInfo(n).v||'').split(',')[0].trim();
    const it=itensDe(n);
    out.push({k:'q'+n.seq,doc,serie:n.serie||'',forn:n.forn||'',nome:n.nome||'',emissao:n.emissao,origem:'Qive',tipo:n.tipo,valor:+n.valorTotal||0,
      itens:it.length?it.map(i=>({prod:i.prod||'',desc:i.desc||i.xmlDesc||'',un:i.um||'',q:+i.q||0,unit:+i.unit||0,total:+i.total||0,cfop:String(i.cfop||cf||'')})):[{prod:'',desc:n.natOp||'',un:'',q:1,unit:+n.valorTotal||0,total:+n.valorTotal||0,cfop:cf}]});
  }
  return out;
}
/* Categoria da nota: a do fornecedor. Sem ela, CT-e entra como Fretes e NFS-e como Prestador Serviço. */
/* Classificação do item: a do CFOP; sem ela, a do fornecedor; sem as duas, CT-e é Fretes e NFS-e é Prestador Serviço. */
function catItem(i,n){const c=cls('cfop',i.cfop).cat||(n.forn?cls('forn',n.forn).cat:'');if(c)return c;if(n.tipo==='CT-e'&&categorias().includes('Fretes'))return 'Fretes';if(n.tipo==='NFS-e'&&categorias().includes('Prestador Serviço'))return 'Prestador Serviço';return SEM_CAT}
function catsNota(n){const m=new Map();for(const i of n.itens){const c=catItem(i,n);m.set(c,(m.get(c)||0)+i.total)}return [...m.entries()].sort((a,b)=>b[1]-a[1])}
function catNota(n){const cs=catsNota(n);return {c:cs.length?cs[0][0]:SEM_CAT,todas:cs.map(x=>x[0])}}
/* Financeiro e estoque da nota pelos CFOPs dos itens: Sim, Não ou Parcial. */
function fe(n,campo){const vs=new Set(n.itens.map(i=>classeLinha(i.cfop,n.forn)[campo]||''));if(vs.size===1)return [...vs][0];return vs.has('sim')?'parcial':''}
const valorCampo=(n,campo)=>n.itens.reduce((a,i)=>a+(classeLinha(i.cfop,n.forn)[campo]==='sim'?i.total:0),0);
const SNP=v=>v==='parcial'?'<span class="pill p-ready" title="Parte dos itens">Parcial</span>':SN(v);
function renderNfe(){
  const box=$('v-nfe');const j=M.dados.entradas;
  if(!j){box.innerHTML=esperando('Carregando as entradas…');carregar('entradas').then(renderNfe).catch(()=>box.innerHTML=esperando('Não foi possível carregar as entradas.'));return}
  const todas=notasEntrada();
  const meses=[...new Set(todas.map(n=>n.emissao.slice(0,7)).filter(m=>/^\d{4}-\d{2}$/.test(m)))].sort().reverse();
  const aba=ui('nfa_aba','todas'),mes=ui('nfa_mes',meses[0]||''),catF=ui('nfa_cat','todos'),finF=ui('nfa_fin','todos'),q=ui('b_nfa','');
  const dTipo=n=>aba==='todas'||n.tipo===aba;
  const passa=n=>{if(catF!=='todos'&&!catsNota(n).some(([c])=>c===catF))return false;const f=fe(n,'fin');if(finF==='sim'&&!(f==='sim'||f==='parcial'))return false;if(finF==='nao'&&f!=='nao')return false;return true};
  const doMes=m=>todas.filter(n=>(mes==='ano'?n.emissao.slice(0,4)===m:n.emissao.slice(0,7)===m)&&dTipo(n)&&passa(n));
  const F=doMes(mes==='ano'?String(new Date().getFullYear()):mes);
  const ant=mes&&mes!=='ano'?(()=>{const d=new Date(+mes.slice(0,4),+mes.slice(5,7)-2,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})():null;
  const A=ant?doMes(ant):null;
  const soma=L=>L.reduce((a,n)=>a+n.valor,0);
  const tot=soma(F),vFin=F.reduce((a,n)=>a+valorCampo(n,'fin'),0),vEst=F.reduce((a,n)=>a+valorCampo(n,'est'),0);
  const nFin=F.filter(n=>['sim','parcial'].includes(fe(n,'fin'))).length,nEst=F.filter(n=>['sim','parcial'].includes(fe(n,'est'))).length;
  const semC=F.filter(n=>catsNota(n).some(([c])=>c===SEM_CAT)),vSem=F.reduce((a,n)=>a+(catsNota(n).find(([c])=>c===SEM_CAT)?.[1]||0),0);
  const varia=(a,b)=>{if(!b)return '';const p=(a-b)/b*100;return `<span class="${p>=0?'up':'down'}">${p>=0?'↑':'↓'} ${Math.abs(p).toFixed(0)}%</span> vs. anterior`};
  const pct=(a,b)=>b?Math.round(a/b*100)+'%':'0%';
  const abas=[['todas','Análise de Entradas'],['NF-e','NF-e'],['CT-e','CT-e'],['NFS-e','NFS-e']];
  let h=`<div class="nfa-topo"><nav class="nfa-tabs" aria-label="Tipo de documento">${abas.map(([k,l])=>`<button data-uiset="nfa_aba" data-v="${k}" aria-pressed="${aba===k}">${l}</button>`).join('')}</nav>
  <label class="per-sel">Período <select data-mf="nfa_mes">${[...meses.map(m=>[m,mesTxt(m)]),['ano','Ano '+new Date().getFullYear()]].map(([v,l])=>`<option value="${v}" ${mes===v?'selected':''}>${l}</option>`).join('')}</select></label></div>
  <div class="tools filtros">${selUI('nfa_cat',[['todos','Todas'],...categorias().map(c=>[c,c]),[SEM_CAT,SEM_CAT]],'Classificação')}${selUI('nfa_fin',[['todos','Gera e não gera'],['sim','Gera financeiro'],['nao','Não gera financeiro']],'Financeiro')}</div>
  <div class="nfa-kpis">
    <div class="nfa-kpi"><span>Notas de entrada</span><b>${F.length}</b><small>${A?varia(F.length,A.length):''}</small></div>
    <div class="nfa-kpi"><span>Total de NF</span><b>${brl0(tot)}</b><small>${A?varia(tot,soma(A)):''}</small></div>
    <div class="nfa-kpi"><span>Com financeiro</span><b>${brl0(vFin)}</b><small class="ok">${nFin} notas · ${pct(vFin,tot)}</small></div>
    <div class="nfa-kpi"><span>Movimentam estoque</span><b>${brl0(vEst)}</b><small class="ok">${nEst} notas · ${pct(vEst,tot)}</small></div>
    <div class="nfa-kpi"><span>Sem classificação</span><b>${semC.length}</b><small class="warn">${brl0(vSem)}${semC.length?' · revisar':''}</small></div>
  </div>`;
  /* Valor por categoria: até 8 categorias da lista com cor própria; as demais juntas. */
  const g=new Map();
  for(const n of F){const vistos=new Set();for(let [c,v] of catsNota(n)){const i=categorias().indexOf(c);if(c!==SEM_CAT&&(i<0||i>=8))c=DEMAIS;const o=g.get(c)||{c,v:0,n:0};o.v+=v;if(!vistos.has(c)){o.n++;vistos.add(c)}g.set(c,o)}}
  const G=[...g.values()].sort((a,b)=>b.v-a.v);const max=Math.max(1,...G.map(x=>x.v));
  const curto=c=>({'Matéria-prima':'MP','Industrialização':'Ind.','Prestador Serviço':'Serv.','Embalagem':'Emb.','Imobilizado em andamento':'Imob. and.','Uso e consumo':'Uso cons.','Telefonia':'Telef.','Sem classificação':'Sem class.','Demais categorias':'Demais'})[c]||c;
  const barras=G.filter(x=>x.c!==SEM_CAT);
  h+=`<div class="nfa-graf"><div class="nfa-painel"><h3>Valor por classificação</h3>${barras.length?`<div class="nfa-barras" role="img" aria-label="Valor por classificação">${barras.map(x=>`<div class="nfa-bar" tabindex="0" title="${esc(x.c)}: R$ ${brl(x.v)} · ${x.n} nota${x.n>1?'s':''}"><small>${n0(x.v)}</small><i style="height:${Math.max(2,x.v/max*100)}%;background:${corCat(x.c)}"></i><span>${esc(curto(x.c))}</span></div>`).join('')}</div>`:esperando('Nenhuma nota classificada no período.')}</div>`;
  /* Rosca: fatias com 2px de espaço entre elas. */
  let ang=0;const R=70,r0=48,arcos=[];
  const pt=(a,rr)=>[100+rr*Math.sin(a),100-rr*Math.cos(a)];
  for(const x of G){const a=x.v/(tot||1)*Math.PI*2;if(a<=0)continue;const gap=G.length>1?0.02:0;const a0=ang+gap/2,a1=ang+a-gap/2;ang+=a;if(a1<=a0)continue;
    const big=a1-a0>Math.PI?1:0;const [x0,y0]=pt(a0,R),[x1,y1]=pt(a1,R),[x2,y2]=pt(a1,r0),[x3,y3]=pt(a0,r0);
    arcos.push(G.length===1?`<circle cx="100" cy="100" r="${(R+r0)/2}" fill="none" stroke="${corCat(x.c)}" stroke-width="${R-r0}"><title>${esc(x.c)}: R$ ${brl(x.v)}</title></circle>`:`<path d="M${x0},${y0}A${R},${R} 0 ${big} 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 ${big} 0 ${x3},${y3}Z" fill="${corCat(x.c)}"><title>${esc(x.c)}: R$ ${brl(x.v)} (${pct(x.v,tot)})</title></path>`)}
  h+=`<div class="nfa-painel"><h3>Distribuição por classificação</h3><div class="nfa-rosca"><svg viewBox="0 0 200 200" role="img" aria-label="Distribuição do valor por classificação">${arcos.join('')}<text x="100" y="98" text-anchor="middle" class="r-v">${brl0(tot)}</text><text x="100" y="116" text-anchor="middle" class="r-l">valor total</text></svg>
  <table class="nfa-leg"><tbody>${G.map(x=>`<tr><td><i style="background:${corCat(x.c)}"></i>${esc(x.c)}</td><td class="num"><b>${brl0(x.v)}</b></td><td class="num muted">${pct(x.v,tot)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
  /* Cartões por categoria */
  h+=`<div class="nfa-cats">${G.map(x=>`<button class="nfa-cat" style="--cc:${corCat(x.c)}" data-uiset="nfa_cat" data-v="${esc(catF===x.c?'todos':x.c)}" aria-pressed="${catF===x.c}"><span>${esc(x.c)}</span><b class="${x.c===SEM_CAT?'warn':''}">${brl0(x.v)}</b><small>${x.n} nota${x.n>1?'s':''}</small></button>`).join('')}</div>`;
  /* Lista de notas */
  const L=F.filter(n=>casa(`${n.doc} ${n.nome} ${n.forn}`,q));
  M._nfaExport=()=>L;
  const aberto=ui('nfa_open',()=>new Set());
  h+=`<div class="nfa-lista"><div class="tools barra"><h3>Notas fiscais de entrada <span class="pill p-done">${L.length} registros</span></h3><span class="cresce"></span>${buscaUI('nfa','Buscar nota ou fornecedor')}<button class="bt" id="nfaExport">Exportar</button></div>`+
  tabela('nfa',[{k:'doc',l:'Nº NF',f:r=>`<span class="seta">${aberto.has(r.k)?'▾':'›'}</span> ${esc(String(+r.doc||r.doc))}`},{k:'emissao',l:'Emissão',f:r=>dt(r.emissao)},{k:'tipo',l:'Tipo',f:r=>`<span class="tag">${esc(r.tipo)}</span>`},{k:'nome',l:'Fornecedor',cls:()=>'trunca',f:r=>`<span title="${esc(r.forn)}">${esc(r.nome||r.forn)}</span>`},{k:'valor',l:'Valor total',num:1,f:r=>'R$ '+brl(r.valor)},{k:'_c',l:'Classificação',v:r=>catNota(r).c,f:r=>{const c=catNota(r);return `<span class="pill cat-pill" style="--cc:${corCat(c.c)}" title="${esc(c.todas.join(', '))}">${esc(c.c)}${c.todas.length>1?' +'+(c.todas.length-1):''}</span>`}},{k:'_f',l:'Financeiro',v:r=>fe(r,'fin'),f:r=>SNP(fe(r,'fin'))},{k:'_e',l:'Estoque',v:r=>fe(r,'est'),f:r=>SNP(fe(r,'est'))}],L,{ordem:'emissao',desc:true,porPagina:50,cls:'compacto fit',linha:r=>` data-nfopen="${esc(r.k)}" class="row" tabindex="0" aria-expanded="${aberto.has(r.k)}"`,depois:r=>aberto.has(r.k)?`<tr><td colspan="8" class="detail"><div class="inner"><table><thead><tr><th>Produto</th><th>Descrição</th><th class="num">Qtde.</th><th>UM</th><th class="num">Unit.</th><th class="num">Total</th><th>CFOP</th><th>Classificação</th><th>Financeiro</th><th>Estoque</th></tr></thead><tbody>${r.itens.map(i=>{const c=classeLinha(i.cfop,r.forn);return `<tr><td class="mono">${esc(i.prod)}</td><td>${esc(i.desc)}</td><td class="num">${num(i.q,2)}</td><td>${esc(i.un)}</td><td class="num">${num(i.unit,2)}</td><td class="num">${brl(i.total)}</td><td class="mono" title="${esc(descCfop(i.cfop))}${i.cfopXml&&i.cfopXml!==i.cfop?' · No XML: '+esc(i.cfopXml):''}">${esc(i.cfop)}</td><td>${esc(catItem(i,r))}</td><td>${SN(c.fin)}</td><td>${SN(c.est)}</td></tr>`}).join('')}</tbody></table></div></td></tr>`:''})+'</div>';
  box.innerHTML=h;
}
function exportaNfa(){const L=M._nfaExport&&M._nfaExport();if(!L)return;
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"',n2=v=>String(Math.round(v*100)/100).replace('.',',');
  const lin=['Nº NF;Série;Emissão;Tipo;Código;Fornecedor;Valor total;Classificação;Financeiro;Estoque',...L.map(n=>[q(n.doc),q(n.serie),q(n.emissao),q(n.tipo),q(n.forn),q(n.nome),n2(n.valor),q(catNota(n).todas.join(', ')),q(fe(n,'fin')),q(fe(n,'est'))].join(';'))];
  baixaCsv('notas-de-entrada-'+ui('nfa_mes','')+'.csv',String.fromCharCode(65279)+lin.join(String.fromCharCode(13,10)));
}

/* ---------- Home: painel de controle ---------- */
const ICH={forn:'<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>',ent:'<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',fat:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',pend:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'};
const haQuanto=iso=>{const ms=Date.now()-new Date(iso).getTime();if(!(ms>=0))return '';const m=Math.round(ms/60000);if(m<60)return 'há '+Math.max(1,m)+' min';const h=Math.round(m/60);if(h<24)return 'há '+h+' h';const d=Math.round(h/24);return d===1?'ontem':'há '+d+' dias'};
const dCurta=iso=>{const d=new Date(iso);return isNaN(d)?'':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).replace(/\./g,'').replace(/ de /g,' ')};
function renderHome(){
  const box=$('v-home');
  const falta=['fornecedores','entradas','faturamento'].filter(k=>!M.dados[k]);
  if(falta.length){box.innerHTML=esperando('Carregando o painel…');Promise.all(falta.map(carregar)).then(()=>{if(M.atual==='home')renderHome()}).catch(()=>box.innerHTML=esperando('Não foi possível carregar o painel.'));return}
  const hoje=new Date(),mes=hoje.toISOString().slice(0,7),dAnt=new Date(hoje.getFullYear(),hoje.getMonth()-1,1),ant=dAnt.getFullYear()+'-'+String(dAnt.getMonth()+1).padStart(2,'0');
  const varia=(a,b)=>{if(!b)return '<span class="muted">sem base no mês anterior</span>';const p=(a-b)/b*100;return `<span class="${p>=0?'up':'down'}">${p>=0?'↑':'↓'} ${Math.abs(p).toFixed(1).replace('.',',')}%</span> em relação ao mês anterior`};
  const F=M.dados.fornecedores,classif=F.filter(f=>cls('forn',f.k).cat).length;
  const NE=notasEntrada(),eM=NE.filter(n=>n.emissao.slice(0,7)===mes).length,eA=NE.filter(n=>n.emissao.slice(0,7)===ant).length;
  const L=fatLinhas()||[],rec=m=>L.filter(l=>l.data.slice(0,7)===m&&tipoCfop(l.cfop).t==='Receita').reduce((a,l)=>a+l.total,0),fM=rec(mes),fA=rec(ant);
  const notas=(typeof S!=='undefined'&&S.notas)||[],pend=notas.filter(n=>n.status==='em_aberto'||n.status==='pronta').length,prontas=notas.filter(n=>n.status==='pronta').length;
  const fatTxt=v=>v>=1e6?'R$ '+(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mi':v>=1e3?'R$ '+Math.round(v/1e3).toLocaleString('pt-BR')+' mil':'R$ '+Math.round(v).toLocaleString('pt-BR');
  const kpi=(ic,t,v,sub,href)=>`<button class="home-kpi" data-ir="${href}"><span class="cab">${t}<span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">${ICH[ic]}</svg></span></span><b>${v}</b><small>${sub}</small></button>`;
  let h=`<div class="home-banner"><div><span class="olho">Sistema PKS · Gestão</span><h3>Uma visão clara do seu negócio.</h3><p>Entradas, faturamento, estruturas e contabilidade em um só lugar.</p></div><button class="bt-red" data-ir="forn">Acessar cadastros →</button></div>
  <div class="home-kpis">${kpi('forn','Fornecedores cadastrados',F.length.toLocaleString('pt-BR'),`<span class="up">${classif}</span> com classificação`,'forn')}${kpi('ent','Entradas no mês',eM.toLocaleString('pt-BR'),varia(eM,eA),'nfe')}${kpi('fat','Faturamento no mês',fatTxt(fM),varia(fM,fA),'faturamento')}</div>`;
  /* Atualizações recentes de classificação */
  const nomeF=new Map(F.map(f=>[f.k,f.nome]));
  const up=Object.entries(M.classif).filter(([,d])=>d.em).sort((a,b)=>String(b[1].em).localeCompare(String(a[1].em))).slice(0,5);
  const linhaUp=([id,d])=>{const [tipo,cod]=[id.slice(0,id.indexOf('_')),id.slice(id.indexOf('_')+1)];const nome=tipo==='forn'?(nomeF.get(cod)||'Fornecedor '+cod):(descCfop(cod)||'CFOP '+cod);const ok=(d.fin&&d.est)||d.cat;
    return `<tr><td class="mono">${esc(cod)}</td><td class="trunca">${esc(nome)}</td><td>${tipo==='forn'?'Fornecedor':'CFOP'}</td><td>${dCurta(d.em)}</td><td><span class="st-pill ${ok?'red':''}">${ok?'Atualizado':'Revisar'}</span></td></tr>`};
  h+=`<div class="home-duo"><div><h3>Classificações recentes <a href="#forn">Ver todos →</a></h3><div class="home-card">${up.length?`<table class="compacto"><thead><tr><th>Código</th><th>Nome</th><th>Cadastro</th><th>Última atualização</th><th>Status</th></tr></thead><tbody>${up.map(linhaUp).join('')}</tbody></table>`:'<p class="small muted">Nenhuma classificação feita ainda.</p>'}</div></div>`;
  /* Atividade recente das notas */
  const ST={lancada:'Nota lançada',pronta:'Nota pronta para lançar',em_aberto:'Nova entrada registrada'};
  const at=((typeof S!=='undefined'&&S.notasTodas)||[]).filter(n=>n.statusEm&&ST[n.status]).sort((a,b)=>String(b.statusEm).localeCompare(String(a.statusEm))).slice(0,4);
  h+=`<div><h3>Atividade recente <a href="#lancadas">Ver histórico →</a></h3><div class="home-card">${at.length?`<ul class="ativ">${at.map(n=>`<li><div><b>${ST[n.status]}</b><span>${esc(n.nome||'')} · ${esc(n.tipo||'')} ${esc(String(+n.doc||n.doc||''))}</span></div><time datetime="${esc(n.statusEm)}" title="${esc(dCurta(n.statusEm))}">${haQuanto(n.statusEm)}</time></li>`).join('')}</ul>`:'<p class="small muted">Nenhuma atividade registrada.</p>'}</div></div></div>
  <div class="home-rod"><span>Sistema PKS</span><span>Gestão com clareza</span></div>`;
  box.innerHTML=h;
}

/* ---------- Estruturas: formação de preço ---------- */
/* Para cada produto faturado: insumos (da estrutura do produto), injeção (roteiro: cavidades, ciclo, peças/hora) e embalagem. */
const np=v=>brl(v);
const EMB_RE=/^\s*(CAIXA|CX\b|SACO|SACOLA|FILME|ETIQUETA|CANTONEIRA|FITA|PAPEL[AÃ]O|EMBALAGEM|COLMEIA|DIVISOR|PALLET|PL[AÁ]STICO BOLHA|STRETCH)/i;
function formacao(cod,vae){
  const E=M.dados.estruturas;const ls=E.arvore[cod]?arvoreLinhas(cod,0,1,[],new Set([cod]),vae):[];
  const folhas=ls.filter(l=>!l.temE).map(l=>({comp:l.comp,desc:l.desc,q:l.q*l.mult,unit:l.custo,falta:l.falta,zv:l.zv,c:l.c}));
  const ins=folhas.filter(f=>!EMB_RE.test(f.desc)),emb=folhas.filter(f=>EMB_RE.test(f.desc));
  const pecas=[{cod,mult:1,desc:E.produtos[cod]?.desc||''},...ls.filter(l=>l.temE).map(l=>({cod:l.comp,mult:l.q*l.mult,desc:l.desc}))];
  const inj=[];for(const p of pecas)for(const r of (rotLinhas()||[]))if(String(r.Produto)===String(p.cod)){const injeta=/INJE/i.test(r.Descricao||'')&&r.pecasHora;const h=injeta?p.mult/r.pecasHora:0;inj.push({peca:p.cod,desc:p.desc,mult:p.mult,molde:r.Ferramenta,op:r['Descr. Oper.'],cav:r.CAVIDADES,ciclo:r.CICLO,ph:r.pecasHora,h,custo:h*HORA_MAQ,injeta})}
  const soma=(L,f)=>L.reduce((a,x)=>a+f(x),0);
  const vIns=soma(ins,f=>f.unit===null?0:f.q*f.unit),vEmb=soma(emb,f=>f.unit===null?0:f.q*f.unit),vInj=soma(inj,r=>r.custo);
  return {ins,emb,inj,vIns,vEmb,vInj,custo:vIns+vEmb+vInj,falta:soma(folhas,f=>f.falta?1:0),temE:!!E.arvore[cod],temR:inj.some(r=>r.injeta)};
}
function linhasFormacao(){
  const L=fatLinhas();const g=new Map();
  for(const l of L){if(!l.data.startsWith(String(ano))||tipoCfop(l.cfop).t!=='Receita')continue;
    const o=g.get(l.cod)||{cod:l.cod,desc:l.desc,un:l.un,cli:new Set(),q:0,total:0,imp:0};o.q+=l.q;o.total+=l.total;o.imp+=l.icms+l.pis+l.cofins;o.cli.add(l.destNome);g.set(l.cod,o)}
  return [...g.values()];
}
/* ---------- Formação de preço: ficha por produto (matéria-prima, processo e embalagem) ---------- */
/* Escolhas do usuário por produto ficam na coleção formacao: {mp:{linha:código}, pcsCx, cxsPallet, tipo}. */
const CAIXA_RE=/^\s*(CAIXA|CX\b|SACO|SACOLA)/i;
const injetora=d=>{const m=String(d||'').match(/(\d+)\s*T(ON)?\b/i);return m?m[1]+'T':''};
const umDe=c=>String(M.dados.estruturas.custos[c]?.um||(M.unExtra||{})[c]||'').toUpperCase();
const descDe=c=>M.dados.estruturas.descricoes[c]||M.dados.estruturas.produtos[c]?.desc||c;
function materiasPrimas(){if(M._mps)return M._mps;const E=M.dados.estruturas;const s=new Set();for(const a of Object.values(E.arvore))for(const [c] of a)if(!E.arvore[c]&&umDe(c)==='KG')s.add(c);M._mps=[...s].sort((a,b)=>COLL.compare(descDe(a),descDe(b)));return M._mps}
function caixasTodas(){if(M._cxs)return M._cxs;const E=M.dados.estruturas;const s=new Set();for(const a of Object.values(E.arvore))for(const [c] of a)if(CAIXA_RE.test(descDe(c)))s.add(c);M._cxs=[...s].sort((a,b)=>COLL.compare(descDe(a),descDe(b)));return M._cxs}
function procDe(cod){const r=(rotLinhas()||[]).find(r=>String(r.Produto)===String(cod)&&/INJE/i.test(r.Descricao||''));return r?{cav:r.CAVIDADES,ciclo:r.CICLO,ph:r.pecasHora,inj:injetora(r.Descricao),molde:r.Ferramenta}:null}
/* cl: códigos que o cliente envia (remessa x901); na industrialização entram com custo zero e não abrem a estrutura. */
function ficha(cod,vae,cl=null){
  const E=M.dados.estruturas,ov=M.form[cod]||{},mpOv=ov.mp||{};const doCli=c=>!!cl&&cl.has(String(c));
  const custo=c=>{if(doCli(c))return {v:0,cl:true};if(vae&&zeraVaeso(c))return {v:0,zv:true};const k=custoComp(c);return k?{v:k.v}:{v:null}};
  const folhas=(c,mult,vis,acc)=>{for(const [x,q,pr] of E.arvore[c]||[]){const qq=q*(1+(pr||0)/100)*mult;if(E.arvore[x]&&!vis.has(x)&&!doCli(x)){const nv=new Set(vis);nv.add(x);folhas(x,qq,nv,acc)}else acc.push({c:x,q:qq})}return acc};
  const grupos=[],emb=[],soltas=[];
  for(const [x,q,pr] of E.arvore[cod]||[]){const qq=q*(1+(pr||0)/100);
    if(E.arvore[x]&&!doCli(x))grupos.push({item:descDe(x),cod:x,proc:procDe(x),linhas:folhas(x,qq,new Set([cod,x]),[])});
    else if(EMB_RE.test(descDe(x)))emb.push({c:x,q:qq});
    else soltas.push({c:x,q:qq})}
  if(soltas.length){const pp=procDe(cod);if(pp&&!grupos.length)grupos.unshift({item:descDe(cod),cod,proc:pp,linhas:soltas});else for(const s of soltas)grupos.push({item:descDe(s.c),cod:s.c,proc:null,linhas:[s]})}
  let mp=0,peso=0,falta=0;
  for(const g of grupos)for(const l of g.linhas){l.key=g.cod+'>'+l.c;l.mp=mpOv[l.key]||l.c;l.um=umDe(l.mp)||umDe(l.c)||(l.q<0.1?'KG':'');const k=custo(l.mp);l.unit=k.v;l.zv=k.zv;l.cl=k.cl;l.val=k.v===null?null:l.q*k.v;if(k.v===null)falta++;else mp+=l.val;if(l.um==='KG')peso+=l.q*1000}
  /* Embalagem: caixa (ou saco) define peças por caixa; os outros itens entram pelo custo da estrutura. */
  const cxE=emb.find(e=>CAIXA_RE.test(descDe(e.c)));const tipo=ov.tipo||cxE?.c||'';
  const pcsCx=+ov.pcsCx||(cxE&&cxE.q?Math.round(1/cxE.q):0),cxsPallet=+ov.cxsPallet||0;
  let vEmb=0;if(tipo&&pcsCx){const k=custo(tipo);if(k.v!==null)vEmb+=k.v/pcsCx}
  for(const e of emb)if(e!==cxE){const k=custo(e.c);if(k.v!==null)vEmb+=e.q*k.v}
  const vInj=horasPorPeca(cod)*HORA_MAQ;
  return {grupos,emb,tipo,pcsCx,cxsPallet,pcsPallet:pcsCx&&cxsPallet?pcsCx*cxsPallet:0,mp,peso,falta,vEmb,vInj,cmv:mp+vInj+vEmb,n:grupos.reduce((a,g)=>a+g.linhas.length,0),temE:!!E.arvore[cod]};
}
function renderFormacao(){
  const box=$('v-formacao');
  if(!fatLinhas()||!M.dados.estruturas||!rotLinhas()){box.innerHTML=esperando('Carregando a formação de preço…');Promise.all([carregar('faturamento'),carregar('estruturas'),carregar('roteiro')]).then(renderFormacao).catch(()=>box.innerHTML=esperando('Não foi possível carregar a formação de preço.'));return}
  const q=ui('b_fp',''),cliF=ui('fp_cli','todos'),so=ui('fp_estr','com');
  const com=(+cfg().comissaoPct||0)/100,fre=(+cfg().fretePct||0)/100;
  const base=linhasFormacao();const clientes=[...new Set(base.flatMap(o=>[...o.cli]))].sort(COLL.compare);
  const E=M.dados.estruturas;
  const R=base.filter(o=>(cliF==='todos'||o.cli.has(cliF))&&(so==='todos'||(so==='com'?!!E.arvore[o.cod]:!E.arvore[o.cod]))&&casa(`${o.cod} ${o.desc} ${[...o.cli].join(' ')}`,q)).sort((a,b)=>b.q-a.q);
  const st=ui('tb_fp',()=>({pag:0})),por=20,pags=Math.max(1,Math.ceil(R.length/por));if(st.pag>=pags)st.pag=pags-1;
  const vis=R.slice(st.pag*por,st.pag*por+por);const aberto=ui('fp_open',()=>new Set());
  let h=`<div class="tools filtros">${selUI('fp_cli',[['todos','Todos os clientes'],...clientes.map(c=>[c,c])],'Cliente')}${selUI('fp_estr',[['com','Com estrutura'],['sem','Sem estrutura'],['todos','Todos']],'Estrutura','com')}${buscaUI('fp','Produto, descrição ou cliente')}</div>
<div class="fp-lista">`;
  for(const o of vis){
    const vae=ehVaeso(cliF)||[...o.cli].every(ehVaeso);const f=ficha(o.cod,vae);const ab=aberto.has(o.cod);
    const preco=o.q?o.total/o.q:0,impP=o.total?o.imp/o.total:0,mAt=preco?(preco*(1-impP-com-fre)-f.cmv)/preco:null;
    const prim=[...new Set([...o.cli].map(c=>c.split(/[\s,.\/-]+/)[0]))].join(', ');
    h+=`<div class="fp-card${ab?' aberto':''}"><div class="fp-cab" data-fpopen="${esc(o.cod)}" role="button" tabindex="0" aria-expanded="${ab}"><span class="seta">${ab?'▾':'›'}</span><span class="fp-nome" title="${esc(o.desc)}">${esc(o.desc)}<small class="mono">${esc(o.cod)}</small></span>
      <span class="pill p-open">${f.temE?f.n+' componente'+(f.n===1?'':'s'):'sem estrutura'}</span><span class="pill fp-cli" title="${esc([...o.cli].join(', '))}">${esc(prim)}</span>${f.falta?`<span class="pill p-stop" title="Itens sem custo">${f.falta} sem custo</span>`:''}${vae?'<span class="pill p-info" title="Caixa e master sem custo">Vaeso</span>':''}
      <span class="cresce"></span>
      <button class="bt fp-bt" data-fpest="${esc(o.cod)}">Nome e custos</button></div>${ab?fichaHTML(o.cod,f):''}</div>`;
  }
  h+='</div>';
  if(pags>1)h+=`<div class="tools pagin"><button class="act" data-mp="fp" data-dir="-1" ${st.pag===0?'disabled':''}>Anterior</button><span class="small muted">Página ${st.pag+1} de ${pags} · ${R.length} produtos</span><button class="act" data-mp="fp" data-dir="1" ${st.pag>=pags-1?'disabled':''}>Próxima</button></div>`;
  box.innerHTML=h;
}
function fichaHTML(cod,f){
  if(!f.temE)return `<div class="fp-vazio small muted">Produto sem estrutura cadastrada. Cadastre a estrutura para montar a ficha.</div>`;
  const mps=materiasPrimas(),cxs=caixasTodas(),total=f.n;
  const n2=v=>v===null?'<span class="txt-stop">sem custo</span>':num(v,2),dash='<span class="muted">·</span>';
  let rows='',first=true;
  for(const g of f.grupos)g.linhas.forEach((l,i)=>{
    const kg=l.um==='KG';
    const sel=kg?`<select class="fp-sel" data-fpmp="${esc(cod)}" data-key="${esc(l.key)}" title="${esc(descDe(l.mp))}" aria-label="Matéria-prima">${(mps.includes(l.mp)?mps:[l.mp,...mps]).map(c=>`<option value="${esc(c)}" ${c===l.mp?'selected':''}>${esc(descDe(c))}</option>`).join('')}</select>`:`<span class="fp-mpnome" title="${esc(descDe(l.c))}">${esc(descDe(l.c))}</span>`;
    const proc=i===0?(g.proc?`<td class="fp-p num" rowspan="${g.linhas.length}">${num(g.proc.cav,0)}</td><td class="fp-p num" rowspan="${g.linhas.length}">${num(g.proc.ciclo,0)}</td><td class="fp-p num" rowspan="${g.linhas.length}">${g.proc.ph?num(g.proc.ph,0):'–'}</td><td class="fp-p" rowspan="${g.linhas.length}" title="Molde ${esc(g.proc.molde||'')}">${esc(g.proc.inj||'–')}</td>`:`<td class="fp-p num" rowspan="${g.linhas.length}">${dash}</td><td class="fp-p num" rowspan="${g.linhas.length}">${dash}</td><td class="fp-p num" rowspan="${g.linhas.length}">${dash}</td><td class="fp-p" rowspan="${g.linhas.length}">${dash}</td>`):'';
    const embC=first?`<td class="fp-e num" rowspan="${total}"><input class="fp-in" type="number" min="1" step="1" data-fpf="${esc(cod)}" data-campo="pcsCx" value="${f.pcsCx||''}" aria-label="Peças por caixa"></td><td class="fp-e num" rowspan="${total}"><b>${f.pcsPallet||'–'}</b></td><td class="fp-e num" rowspan="${total}"><input class="fp-in" type="number" min="1" step="1" data-fpf="${esc(cod)}" data-campo="cxsPallet" value="${f.cxsPallet||''}" placeholder="–" aria-label="Caixas por pallet"></td><td class="fp-e" rowspan="${total}"><select class="fp-sel" data-fpf="${esc(cod)}" data-campo="tipo" aria-label="Tipo de caixa"><option value="">–</option>${cxs.map(c=>`<option value="${esc(c)}" ${c===f.tipo?'selected':''}>${esc(descDe(c))}</option>`).join('')}</select></td>`:'';
    first=false;
    rows+=`<tr>${i===0?`<td class="fp-item" rowspan="${g.linhas.length}" title="${esc(g.cod)}">${esc(g.item)}</td>`:''}<td class="fp-m">${sel}</td><td class="fp-m num">${kg?num(l.q*1000,l.q*1000<1?2:l.q*1000<10?1:0):num(l.q,l.q<1?4:0)+' '+esc((l.um||'un').toLowerCase())}</td><td class="fp-m num">${l.unit===null?'–':np(l.unit)}${l.zv?' <span class="pill p-info">Vaeso</span>':kg?' <span class="tag">MP</span>':''}</td><td class="fp-m num mono">${l.val===null?n2(null):num(l.val,4)}</td>${proc}${embC}</tr>`;
  });
  return `<div class="fp-ficha"><table><thead><tr class="fp-g"><th></th><th colspan="4" class="fp-m">Matéria-prima</th><th colspan="4" class="fp-p">Processo <span>da ficha de moldes</span></th><th colspan="4" class="fp-e">Embalagem</th></tr>
  <tr><th>Item</th><th class="fp-m">MP</th><th class="fp-m num">Peso (g)</th><th class="fp-m num">Valor/kg</th><th class="fp-m num">Custo MP</th><th class="fp-p num">Cavid.</th><th class="fp-p num">Ciclo (s)</th><th class="fp-p num">Peças/h</th><th class="fp-p">Injetora</th><th class="fp-e num">Pçs/cx</th><th class="fp-e num">Pçs/pallet</th><th class="fp-e num">Cxs/pallet</th><th class="fp-e">Tipo de caixa</th></tr></thead>
  <tbody>${rows}<tr class="fp-tot"><td colspan="2">Total do produto</td><td class="num">${num(f.peso,0)}</td><td></td><td class="num mono">${num(f.mp,4)}</td><td colspan="4" class="num">${np(f.vInj)}</td><td colspan="4" class="num">${np(f.vEmb)}</td></tr></tbody></table></div>`;
}
async function salvaFicha(cod,patch,msg='Ficha salva.'){
  const atual={...(M.form[cod]||{}),...patch,em:new Date().toISOString()};M.form[cod]=atual;rerender();
  if(!S.db){toast('Sem conexão com a base. A alteração não foi salva.');return}
  try{await S.db.doc('formacao/'+String(cod).replace(/[^A-Za-z0-9_:.-]/g,'-')).set(atual);toast(msg)}catch{toast('Não foi salvo. Tente novamente.')}
}

/* Fecha a gaveta lateral da Formação de preço e devolve o foco à célula clicada. */
function fpvFecha(){M.ui.fpv_q=null;rerender();const v=M._fpvVolta;if(v)document.querySelector(`td[data-fpvq="${CSS.escape(v)}"]`)?.focus()}
/* Premissas da Faturamento › Formação de preço (config/fpvenda). */
async function salvaFpv(patch){
  const atual={...(M.fpv||{}),...patch,em:new Date().toISOString()};M.fpv=atual;rerender();
  if(!S.db){toast('Sem conexão com a base. A premissa não foi salva.');return}
  try{await S.db.doc('config/fpvenda').set(atual);toast('Premissa salva.')}catch{toast('A premissa não foi salva. Tente novamente.')}
}
document.addEventListener('toggle',e=>{if(e.target.classList?.contains('fpv-prem'))M.ui.fpv_premab=e.target.open},true);

/* ---------- Cadastros: produtos de entrada (comprados) ---------- */
/* Entradas: itens comprados que não são faturados e itens da estrutura sem compra no ano.
   O usuário completa UM, classificação, fornecedor e custo destes últimos; fica em custos/<código> e o custo entra na estrutura. */
function renderProdEntradas(box,abas){
  const j=M.dados.entradas,E=M.dados.estruturas;
  if(!j||!E){box.innerHTML=abas+esperando('Carregando as entradas…');Promise.all([carregar('entradas'),carregar('estruturas')]).then(()=>renderProdutos()).catch(()=>box.innerHTML=abas+esperando('Não foi possível carregar as entradas.'));return}
  const fat=new Set((fatLinhas()||[]).map(l=>String(l.cod))),CP=clientesPorProduto(),ano=String(new Date().getFullYear());
  const C=j.colunas,ix=n=>C.indexOf(n),I={p:ix('Produto'),d:ix('Desc.Produto'),u:ix('Unidade'),q:ix('Quantidade'),un:ix('Vlr.Unitario'),t:ix('Vlr.Total'),cf:ix('Cod. Fiscal'),f:ix('Nome Fornecedor'),fc:ix('Forn/Cliente'),e:ix('DT Emissao'),g:ix('DT Digitacao'),cc:ix('C Contabil')};
  const q=ui('b_prode',''),cli=ui('prode_cli','todos'),sit=ui('prode_sit','todos'),g=new Map(),comprou=new Set();
  for(const r of j.linhas){if(r[0]!=='Protheus')continue;const cod=String(r[I.p]??'').trim();if(!cod||fat.has(cod))continue;const d=String(r[I.e]||r[I.g]||'').slice(0,10);if(d.slice(0,4)===ano)comprou.add(cod);if(!noPeriodo('prode',d)||!passaChk('prode',classeLinha(String(r[I.cf]||''),String(r[I.fc]||''))))continue;
    const o=g.get(cod)||{cod,desc:r[I.d]||'',un:r[I.u]||'',q:0,total:0,forn:new Set(),cfops:new Set(),ult:'',ultUnit:0,ultForn:'',ultCf:'',ultFc:'',conta:String(r[I.cc]||'')};
    o.q+=+r[I.q]||0;o.total+=+r[I.t]||0;o.forn.add(r[I.f]||r[I.fc]);o.cfops.add(String(r[I.cf]||''));if(d>=o.ult){o.ult=d;o.ultUnit=+r[I.un]||0;o.ultForn=r[I.f]||r[I.fc];o.ultCf=String(r[I.cf]||'');o.ultFc=String(r[I.fc]||'')}g.set(cod,o)}
  let R=[...g.values()].map(o=>{const m=M.custosManuais[o.cod]||{};return {...o,fornTxt:[...o.forn].filter(Boolean).join(', '),cfopTxt:[...o.cfops].sort().join(', '),nForn:o.forn.size,cat:m.cat||catItem({cfop:o.ultCf},{forn:o.ultFc,tipo:'NF-e'}),sub:m.sub||'',pend:false}});
  const folhas=new Set();for(const p of Object.keys(E.arvore))for(const [c] of E.arvore[p])if(!E.arvore[c])folhas.add(String(c));
  const semCompra=[...folhas].filter(c=>!fat.has(c)&&!comprou.has(c)&&!g.has(c)).map(cod=>{const m=M.custosManuais[cod]||{},k=custoComp(cod);
    const it={cod,desc:E.descricoes[cod]||E.produtos[cod]?.desc||'',un:m.un||E.custos[cod]?.um||'',cat:m.cat||'',sub:m.sub||'',ultForn:m.forn||'',fornTxt:m.forn||'',custo:k?k.v:null,origem:k?.origem||'',total:0,q:0,ult:'',conta:'',cfopTxt:'',pend:true};
    it.ok=!!(it.un&&it.cat&&it.custo!==null);return it});
  const nPend=semCompra.filter(r=>!r.ok).length;
  R=R.concat(semCompra).filter(r=>casa(`${r.cod} ${r.desc} ${r.fornTxt} ${r.cat} ${r.sub}`,q)&&(cli==='todos'||CP.get(r.cod)?.has(cli))&&(sit==='todos'||(sit==='compra'?!r.pend:sit==='sem'?r.pend:r.pend&&!r.ok)));
  const tr='<span class="muted">–</span>';
  const catSel=r=>`<select class="fp-sel" data-itcampo="cat" data-cod="${esc(r.cod)}" aria-label="Classificação de ${esc(r.cod)}"><option value="" ${!r.cat?'selected':''}>${r.pend?'pendente':'–'}</option>${[...new Set([...categorias(),...(r.cat&&r.cat!==SEM_CAT?[r.cat]:[])])].map(c=>`<option ${r.cat===c?'selected':''}>${esc(c)}</option>`).join('')}</select>`;
  box.innerHTML=abas+`<div class="tools filtros">${periodoUI('prode')}${selUI('prode_cli',[['todos','Todos os clientes'],...listaClientesEst().map(c=>[c,c])],'Cliente')}${selUI('prode_sit',[['todos','Todos'],['compra','Com compra'],['sem','Estrutura sem compra em '+ano],['pend','Pendentes de classificar']],'Situação')}${buscaUI('prode','Código, descrição ou fornecedor')}${chkClasseUI('prode')}</div><p class="small muted">${semCompra.length} itens da estrutura sem compra em ${ano}${nPend?`, <b class="txt-stop">${nPend} pendentes</b>`:''}. O que for preenchido fica salvo e o custo entra na estrutura.</p>`+
  tabela('prode',[{k:'cod',l:'Código',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:r=>`<span title="${esc(r.desc)}">${esc(r.desc)}</span>`},
    {k:'un',l:'UM',f:r=>r.pend?`<input class="fp-in it-um" data-itcampo="un" data-cod="${esc(r.cod)}" value="${esc(r.un)}" placeholder="UM" aria-label="Unidade de ${esc(r.cod)}">`:esc(r.un)},
    {k:'cat',l:'Classificação',f:catSel},
    {k:'sub',l:'Subclassificação',f:r=>`<select class="fp-sel" data-itcampo="sub" data-cod="${esc(r.cod)}" aria-label="Subclassificação de ${esc(r.cod)}"><option value="" ${!r.sub?'selected':''}>–</option>${[...new Set([...SUBCLS,...(r.sub?[r.sub]:[])])].map(x=>`<option ${r.sub===x?'selected':''}>${esc(x)}</option>`).join('')}</select>`},
    {k:'conta',l:'Conta',cls:()=>'mono',f:r=>r.pend?tr:esc(r.conta)},
    {k:'q',l:'Qtde',num:1,f:r=>r.pend?tr:num(r.q,0)},
    {k:'ultUnit',l:'Último preço',num:1,v:r=>r.pend?r.custo:r.ultUnit,f:r=>r.pend?`<input class="custo ${r.custo===null?'falta':''} ${r.origem==='manual'?'manual':''}" type="text" inputmode="decimal" data-custo="${esc(r.cod)}" value="${r.custo===null?'':num(r.custo,2)}" placeholder="pendente" aria-label="Custo unitário de ${esc(r.cod)}">`:num(r.ultUnit,2)},
    {k:'total',l:'Valor',num:1,f:r=>r.pend?tr:brl(r.total)},
    {k:'ult',l:'Última',v:r=>r.pend?(r.ok?'1':'0'):r.ult,f:r=>r.pend?(r.ok?'<span class="pill p-done">Classificado</span>':'<span class="pill p-stop">Pendente</span>'):dt(r.ult)}],R,{ordem:'total',desc:true,cls:'compacto fit'});
}

/* ---------- Entradas: custo NF de entrada por material ---------- */
/* Subclassificações digitadas em Cadastros › Produtos › Entradas (custos/<código>.sub). */
const SUBCLS=['Polímero','Master','Componentes','Injetados'];
const subclasses=()=>[...new Set([...SUBCLS,...Object.values(M.custosManuais).map(m=>String(m.sub||'').trim()).filter(Boolean)])];
/* Custo de compra = valor do item sem IPI (menos desconto, mais frete e despesas) menos ICMS; nas compras e industrializações
   (x101, x102, x124, x125, x401, x403) menos PIS 1,65% e COFINS 7,6% sobre essa base. O mesmo custo vai para a estrutura e a formação de preço. */
const CRED_PC=new Set(['101','102','124','125','401','403']);
function comprasItens(){
  if(M._cnf)return M._cnf;const j=M.dados.entradas,C=j.colunas,ix=n=>C.indexOf(n);
  const I={p:ix('Produto'),d:ix('Desc.Produto'),u:ix('Unidade'),q:ix('Quantidade'),un:ix('Vlr.Unitario'),t:ix('Vlr.Total'),icms:ix('Vlr.ICMS'),ipi:ix('Vlr.IPI'),cf:ix('Cod. Fiscal'),f:ix('Nome Fornecedor'),fc:ix('Forn/Cliente'),e:ix('DT Emissao'),g:ix('DT Digitacao'),doc:ix('Documento'),ds:ix('Desconto'),fr:ix('Vlr. Frete'),dp:ix('Vlr. Despesa'),gr:C.indexOf('Grupo')};
  const out=[];
  for(const r of j.linhas){const q=+r[I.q]||0,t=+r[I.t]||0;if(!q||!t)continue;
    const qive=r[0]==='Qive',cf=qive?cfopEntrada(r[I.cf]):String(r[I.cf]||''),icms=+r[I.icms]||0,ipi=+r[I.ipi]||0;
    const v=x=>x>=0?+r[x]||0:0,base=t-v(I.ds)+v(I.fr)+v(I.dp)-icms,pis=CRED_PC.has(cf.slice(1))?base*0.0165:0,cof=CRED_PC.has(cf.slice(1))?base*0.076:0,custo=base-pis-cof;
    const forn=String(r[I.f]||r[I.fc]||''),cod=String(r[I.p]??'').trim();
    out.push({key:qive?'q:'+(r[I.fc]||forn)+'|'+cod:'p:'+cod,cod,desc:String(r[I.d]||cod),un:String(r[I.u]||'').toUpperCase(),q,preco:t/q,total:t,icms,ipi,pis,cof,custo:custo/q,forn,fc:String(r[I.fc]||''),data:String(r[I.e]||r[I.g]||'').slice(0,10),doc:String(r[I.doc]||''),cfop:cf,grupo:qive?'':String(r[I.gr]??''),origem:r[0]});
  }
  M._cnf=out;return out;
}
const nomeCurto=s=>String(s||'').split(/\s+/).slice(0,2).join(' ');
const ddmm=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'';
function spark(v){if(v.length<2)return '';const mn=Math.min(...v),mx=Math.max(...v),w=64,h=22,x=i=>4+i*(w-8)/(v.length-1),y=a=>mx===mn?h/2:3+(1-(a-mn)/(mx-mn))*(h-6);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${v.map((a,i)=>x(i)+','+y(a)).join(' ')}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="${x(v.length-1)}" cy="${y(v[v.length-1])}" r="2.5" fill="currentColor"/></svg>`}
function renderCustoNf(){
  const box=$('v-custonf');
  if(!M.dados.entradas){box.innerHTML=esperando('Carregando as compras…');carregar('entradas').then(renderCustoNf).catch(()=>box.innerHTML=esperando('Não foi possível carregar as compras.'));return}
  const catF=ui('cnf_cat','todos'),grF=ui('cnf_sub','todos'),q=ui('b_cnf',''),rec=ui('cnf_rec','rec');
  const itens=comprasItens();const g=new Map();
  for(const it of itens){const o=g.get(it.key)||{key:it.key,cod:it.cod,desc:it.desc,un:it.un,grupo:it.grupo,L:[]};o.L.push(it);g.set(it.key,o)}
  const lim=new Date();lim.setDate(lim.getDate()-90);const limISO=isoD(lim);
  let R=[...g.values()].map(o=>{o.L.sort((a,b)=>b.data.localeCompare(a.data));const u=o.L.slice(0,5),ult=u[0];const med=u.reduce((a,x)=>a+x.custo*x.q,0)/u.reduce((a,x)=>a+x.q,0);
    const cat=catItem({cfop:ult.cfop},{forn:ult.fc,tipo:'NF-e'}),sub=o.key.startsWith('p:')?((M.custosManuais[o.cod]||{}).sub||''):'';return {...o,sub,u,ult,med,var:med?(ult.custo-med)/med:0,cat,data:ult.data}});
  const grupos=subclasses();
  R=R.filter(r=>(rec==='todos'||r.data>=limISO)&&(catF==='todos'||r.cat===catF)&&(grF==='todos'||(grF==='_sem'?!r.sub:r.sub===grF))&&casa(`${r.cod} ${r.desc} ${r.L.map(x=>x.forn).join(' ')}`,q)).sort((a,b)=>b.data.localeCompare(a.data));
  M._cnfExport=()=>R;
  const st=ui('tb_cnf',()=>({pag:0})),por=40,pags=Math.max(1,Math.ceil(R.length/por));if(st.pag>=pags)st.pag=pags-1;const vis=R.slice(st.pag*por,st.pag*por+por);
  const aberto=ui('cnf_open',()=>new Set());const uni=r=>`<small>/${esc((r.un||'un').toLowerCase())}</small>`;
  let h=`<div class="cnf-bar"><label class="cnf-f">Classificação<select data-mf="cnf_cat">${[['todos','Todas'],...categorias().map(c=>[c,c]),[SEM_CAT,SEM_CAT]].map(([v,l])=>`<option value="${esc(v)}" ${catF===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
    <label class="cnf-f">Subclassificação<select data-mf="cnf_sub"><option value="todos">Todas</option>${grupos.map(x=>`<option value="${esc(x)}" ${grF===x?'selected':''}>${esc(x)}</option>`).join('')}<option value="_sem" ${grF==='_sem'?'selected':''}>Sem subclassificação</option></select></label>
    <label class="busca cnf-busca"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg><input type="search" id="mb_cnf" data-mb="cnf" placeholder="Buscar produto ou fornecedor…" value="${esc(q)}"></label>
    <div class="cnf-seg">${[['rec','Mais recentes'],['todos','Todos']].map(([k,l])=>`<button data-uiset="cnf_rec" data-v="${k}" aria-pressed="${rec===k}">${l}</button>`).join('')}</div>
    <button class="bt" id="cnfPrint">Imprimir</button><button class="bt" id="cnfExcel">Excel</button></div>
  <div class="cnf-head"><span>Material</span><span class="num">Custo médio <small>5 NF</small></span><span class="num">Última compra</span><span class="num">Variação</span><span>Tendência</span><span></span></div><div class="cnf-lista">`;
  for(const r of vis){const ab=aberto.has(r.key),u=r.ult,v=r.var,vt=Math.abs(v)<0.0005?'=':(v>0?'+':'')+(v*100).toFixed(1).replace('.',',')+'%';
    h+=`<div class="cnf-card${ab?' aberto':''}"><div class="cnf-row" data-cnfopen="${esc(r.key)}" role="button" tabindex="0" aria-expanded="${ab}">
      <span class="cnf-mat"><b title="${esc(r.desc)}">${esc(r.desc)}</b><small>${esc(nomeCurto(u.forn))} · ${ddmm(u.data)}${r.cat&&r.cat!==SEM_CAT?' · '+esc(r.cat):''}${r.sub?' · '+esc(r.sub):''}</small></span>
      <span class="num">R$ ${brl(r.med)} ${uni(r)}</span><span class="num"><b>R$ ${brl(u.custo)}</b> ${uni(r)}</span>
      <span class="num"><span class="cnf-var ${vt==='='?'':v>0?'sobe':'cai'}">${vt}</span></span><span class="cnf-tend">${spark(r.u.map(x=>x.custo).reverse())}</span><span class="seta">${ab?'⌄':'›'}</span></div>`;
    if(ab){const pct=(a,b)=>b?num(a/b*100,2)+'%':'–';
      h+=`<div class="cnf-det"><div class="cnf-ult"><div class="cnf-k cnf-k2"><span>Fornecedor da última compra</span><b title="${esc(u.forn)}">${esc(u.forn)}</b></div>
        <div class="cnf-k"><span>Data</span><b>${dt(u.data)}</b></div><div class="cnf-k"><span>NF</span><b>${esc(String(+u.doc||u.doc))}</b></div>
        <div class="cnf-k"><span>Quantidade</span><b>${num(u.q,2)} <small>${esc((r.un||'un').toLowerCase())}</small></b></div><div class="cnf-k"><span>Preço na NF</span><b>R$ ${brl(u.preco)}</b></div>
        <div class="cnf-k"><span>IPI (fora do custo)</span><b>${pct(u.ipi,u.total)}</b></div><div class="cnf-k"><span>ICMS</span><b>${pct(u.icms,u.total)}</b></div>
        <div class="cnf-k"><span>PIS 1,65%</span><b>R$ ${brl(u.pis)}</b></div><div class="cnf-k"><span>COFINS 7,6%</span><b>R$ ${brl(u.cof)}</b></div>
        <div class="cnf-k cnf-k2 cnf-tot"><span>Custo da última compra</span><b>R$ ${brl(u.custo)} ${uni(r)}</b></div></div>
        <div class="cnf-hist"><span class="cnf-tit">Últimas ${r.u.length} compras</span><div class="inner"><table><thead><tr><th>Data</th><th>Fornecedor</th><th>NF</th><th class="num">Quantidade</th><th class="num">Preço NF</th><th class="num">Custo</th></tr></thead><tbody>${r.u.map((x,i)=>`<tr class="${i===0?'cnf-sel':''}"><td>${ddmm(x.data)}</td><td>${esc(nomeCurto(x.forn))}</td><td class="mono">${esc(String(+x.doc||x.doc))}</td><td class="num">${num(x.q,2)} <small class="muted">${esc((r.un||'un').toLowerCase())}</small></td><td class="num">R$ ${brl(x.preco)}</td><td class="num"><b>R$ ${brl(x.custo)}</b></td></tr>`).join('')}<tr class="tot"><td colspan="5">Custo médio</td><td class="num"><b>R$ ${brl(r.med)}</b></td></tr></tbody></table></div></div></div>`}
    h+='</div>';
  }
  h+='</div>';
  if(!vis.length)h+=esperando(rec==='rec'?'Nenhuma compra nos últimos 90 dias com esse filtro. Clique em Todos para ver as anteriores.':'Nenhum material com esse filtro.');
  if(pags>1)h+=`<div class="tools pagin"><button class="act" data-mp="cnf" data-dir="-1" ${st.pag===0?'disabled':''}>Anterior</button><span class="small muted">Página ${st.pag+1} de ${pags} · ${R.length} materiais</span><button class="act" data-mp="cnf" data-dir="1" ${st.pag>=pags-1?'disabled':''}>Próxima</button></div>`;
  box.innerHTML=h;
}
function exportaCnf(){const R=M._cnfExport&&M._cnfExport();if(!R)return;
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"',n2=v=>String(Math.round(v*100)/100).replace('.',',');
  const lin=['Código;Material;Unidade;Classificação;Custo médio (5 NF);Última compra;Variação %;Fornecedor;Data;NF',...R.map(r=>[q(r.cod),q(r.desc),q(r.un),q(r.cat),n2(r.med),n2(r.ult.custo),n2(r.var*100),q(r.ult.forn),q(r.ult.data),q(r.ult.doc)].join(';'))];
  baixaCsv('custo-nf-entrada.csv',String.fromCharCode(65279)+lin.join(String.fromCharCode(13,10)));
}

/* ---------- Estoque de produtos de venda (pedido do Chai, 25/11/2026) ---------- */
/* Uma linha por produto e cliente, dos CFOPs de receita. Só a Vaeso tem saldo por enquanto:
   entrada = apontamento de produção das ordens (vaeso_ops, total confirmado de cada item, no dia da confirmação);
   saída = NF de receita emitida para a Vaeso e não cancelada. Estoque inicial zerado em 25/11/2026 (Chai): só conta o que veio depois (ESTOQUE_ZERO).
   Saldo negativo = saiu na nota mais do que foi apontado. Os outros clientes ainda não têm entrada: saldo null. */
/* Inventário de 09/12/2026 (Chai): o estoque da Vaeso foi zerado e recomeça destes saldos.
   Conta depois disso: apontamento confirmado após o inventário e nota fiscal emitida a partir de 10/12/2026
   (as notas de 03 a 09/12 ainda não tinham chegado do Qive e já estão descontadas na contagem). */
const ESTOQUE_ZERO={em:'2026-12-09T14:48:22Z',dia:'2026-12-10',nota:28259};
const ESTOQUE_INV={data:'2026-12-09',doc:'Inventário 09/12/2026',itens:[
  ['GK0004','Garrafa Kids 400ml Azul Celeste',3360],['MG0001','Marmita Prática 1250ml Cáqui',2800],['GE0006','Garrafa Ékos 600ml Preta',1920],
  ['PHD15001','Pote Hermético Dosador 1500ml Cinza',1152],['PHD15000','Pote Hermético Dosador 1500ml Preto',1152],['GK0003','Garrafa Kids 400ml Rosê',1120],
  ['MG0003','Marmita Prática 1250ml Tifanny',1120],['MG0004','Marmita Prática 1250ml Azul Classic',1120],['PHV10003','Pote Hermético 1000ml Off-White',768],
  ['PHV10002','Pote Hermético 1000ml Avelã',768],['KITH1501','Kit 6 Organizadores Herméticos 150ml Avelã',576],['KITH1502','Kit 6 Organizadores Herméticos 150ml Cinza',576],
  ['MG0005','Marmita Prática 1250ml Pistache',560],['PHD10000','Pote Hermético Dosador 1000ml Preto',480],['PHD10003','Pote Hermético Dosador 1000ml Off-White',480],
  ['PHD10001','Pote Hermético Dosador 1000ml Cinza',480],['PHD15002','Pote Hermético Dosador 1500ml Avelã',384]]};
/* Entradas de um item de ordem. Cada apontamento grava em estoque_mov a diferença (delta) do total; o que mudou sem registro
   (apontamento que a Vaeso recebeu depois, registro que falhou) entra como a diferença que falta, no dia da última confirmação. */
function entradasDoItem(total,em,logs,depoisDoZero,dia){
  const out=[],diaDe=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v:dia(v),poe=(q,v,id)=>{if(q&&v&&depoisDoZero(v))out.push({id,data:diaDe(v),em:v,q})};
  if(!logs.length){poe(total,em,'u|'+em);return out}
  const L=[...logs].sort((a,b)=>String(a.em).localeCompare(String(b.em)));let soma=+L[0].antes||0;poe(soma,L[0].antesEm,'u|'+L[0].antesEm);
  for(const l of L){const ant=+l.antes||0;if(ant!==soma){poe(ant-soma,l.em,'a|'+l._id);soma=ant}poe(+l.delta||0,l.em,'m|'+l._id);soma+=+l.delta||0}
  if(total!==soma)poe(total-soma,em||L[L.length-1].em,'f|'+(em||L[L.length-1].em));
  return out;
}
function estoquePks(linhas,ops,logs,zero,ehReceita,ehDaVaeso,dia){
  const g=new Map(),cod=v=>String(v||'').trim().toUpperCase(),vaeso=linhas.find(l=>ehDaVaeso(l.destNome))?.destNome||'VAESO';
  const depois=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v>=zero.dia:Date.parse(v)>Date.parse(zero.em),porItem={};
  for(const [id,l] of Object.entries(logs||{})){const k=l.op_id+'|'+l.produto_id;(porItem[k]=porItem[k]||[]).push({...l,_id:id})}
  const linha=(c,cli,desc,un)=>{const k=c+'|'+cli;let o=g.get(k);if(!o){o={k,cod:c,desc,un,cli,vae:ehDaVaeso(cli),ent:0,sai:0,saldo:null,mov:[],ult:''};g.set(k,o)}return o};
  for(const l of linhas){if(!ehReceita(l.cfop))continue;const c=cod(l.cod);if(!c)continue;const o=linha(c,l.destNome,l.desc,l.un);
    if(l.data>=o.ult){o.ult=l.data;o.desc=l.desc||o.desc}
    if(o.vae&&l.data>=zero.dia&&+l.nota>zero.nota){o.sai+=+l.q||0;o.mov.push({data:l.data,em:l.data+'T99',tipo:'saida',doc:'NF '+(+l.nota||l.nota),q:-(+l.q||0)})}}
  for(const p of Object.values(ops||{}))for(const it of p.itens||[]){const c=cod(it.sku);if(!c)continue;const o=linha(c,vaeso,it.descricao||'','UN');
    const doc=(/^\d+$/.test(String(p.numero||''))?'OC '+p.numero:String(p.numero||'OC '+p.id))+(it.op_pks?' · OP '+it.op_pks:'');
    for(const e of entradasDoItem(+it.produzido?.qtd||0,it.produzido?.em||'',porItem[p.id+'|'+it.produto_id]||[],depois,dia)){o.ent+=e.q;o.mov.push({data:e.data,em:e.em,tipo:e.q<0?'estorno':'entrada',doc,q:e.q})}}
  for(const [c,desc,q] of ESTOQUE_INV.itens){const o=linha(cod(c),vaeso,desc,'UN');o.ent+=q;o.mov.push({data:ESTOQUE_INV.data,em:ESTOQUE_INV.data+'T00',tipo:'inventario',doc:ESTOQUE_INV.doc,q})}
  for(const o of g.values()){if(!o.vae)continue;o.mov.sort((a,b)=>a.data.localeCompare(b.data)||String(a.em).localeCompare(String(b.em)));
    let sd=0;for(const m of o.mov){sd=Math.round((sd+m.q)*1000)/1000;m.saldo=sd;m.cod=o.cod;m.desc=o.desc;m.cli=o.cli;m.un=o.un}o.saldo=sd;o.mov.reverse()}
  return [...g.values()];
}
const MOV_TIPO={inventario:['Inventário','p-open'],entrada:['Entrada · apontamento','p-done'],estorno:['Estorno de apontamento','p-ready'],saida:['Saída · nota fiscal','p-info']};
const movTipo=m=>`<span class="pill ${MOV_TIPO[m.tipo][1]}">${MOV_TIPO[m.tipo][0]}</span>`,movQ=m=>`<b class="${m.q<0?'txt-stop':''}">${m.q>0?'+':m.q<0?'−':''}${num(Math.abs(m.q),2)}</b>`;
/* Carrega o que as duas telas do Estoque usam; devolve null enquanto espera */
function estoqueDados(box,fn){
  const L=fatLinhas();
  if(!L){box.innerHTML=esperando('Carregando o estoque…');carregar('faturamento').then(()=>{if(['estoque','estmov'].includes(M.atual))rerender()}).catch(()=>box.innerHTML=esperando('Não foi possível carregar os produtos.'));return null}
  if((!M.vxPronto||!M.movPronto)&&S.db){box.innerHTML=esperando('Carregando as movimentações…');return null}
  return estoquePks(L,M.vxOps,M.estMov,ESTOQUE_ZERO,c=>tipoCfop(c).t==='Receita',ehVaeso,diaSP).filter(r=>noCadastro(r.cod));
}
const estCliUI=(k,clientes)=>selUI(k,[['todos','Todos os clientes'],...PRINCIPAIS.map(([c,l])=>[clientes.find(x=>x.includes(c))||c,'★ '+l]),...clientes.map(c=>[c,c])],'Cliente');
function renderEstoque(){
  /* Fora de linha (Cadastros › Produtos) não aparece no Estoque (pedido do Chai, 04/12/2026) */
  const box=$('v-estoque'),T0=estoqueDados(box);if(!T0)return;const atv=ui('estq_atv','ativos'),T=T0.filter(r=>atv==='todos'||(atv==='ativos')===(linhaProd(r.cod)!=='fora'));
  const clientes=[...new Set(T.map(r=>r.cli))].sort(COLL.compare),cli=ui('est_pcli','todos'),q=ui('b_estq',''),aberto=ui('estq_open',()=>new Set());
  const sld=ui('estq_sld','todos'),passaSld=r=>sld==='todos'||(r.saldo!==null&&(sld==='com'?r.saldo>0:r.saldo<=0));
  const R=T.filter(r=>(cli==='todos'||r.cli===cli)&&passaSld(r)&&casa(`${r.cod} ${r.desc} ${r.cli}`,q)),soma=(rs,k)=>rs.reduce((a,r)=>a+(r[k]||0),0),semV='<span class="muted">–</span>';
  const cols=[{k:'cod',l:'Código',cls:()=>'mono',f:r=>`<span class="seta">${aberto.has(r.k)?'▾':'›'}</span> ${esc(r.cod)}`},{k:'desc',l:'Descrição',cls:()=>'trunca',f:r=>`<span title="${esc(r.desc)}">${esc(r.desc)}</span>`},
    {k:'cli',l:'Cliente',cls:()=>'trunca',f:r=>`<span title="${esc(r.cli)}">${esc(r.cli)}</span>`},{k:'un',l:'UM'},
    {k:'saldo',l:'Saldo estoque',num:1,f:r=>r.saldo===null?semV:`<b class="${r.saldo<0?'txt-stop':''}">${num(r.saldo,2)}</b>`}];
  /* Histórico: apontamento (e estorno) na coluna Entrada, nota fiscal na coluna Saída, total no fim */
  const det=r=>{const ent=m=>m.tipo==='saida'?null:m.q,sai=m=>m.tipo==='saida'?-m.q:null,te=r.mov.reduce((a,m)=>a+(ent(m)||0),0),ts=r.mov.reduce((a,m)=>a+(sai(m)||0),0),q=v=>v==null?'':`${v<0?'−':''}${num(Math.abs(v),2)}`;
    return `<tr><td colspan="5" class="detail">${r.mov.length?`<div class="inner"><table class="estq-hist"><thead><tr><th>Data</th><th>Documento</th><th class="num">Entrada</th><th class="num">Saída</th><th class="num">Saldo</th></tr></thead><tbody>${r.mov.map(m=>`<tr><td>${dt(m.data)}</td><td>${esc(m.doc)}${m.tipo==='estorno'?' <span class="small muted">(estorno)</span>':''}</td><td class="num ent">${q(ent(m))}</td><td class="num sai">${q(sai(m))}</td><td class="num">${num(m.saldo,2)}</td></tr>`).join('')}<tr class="tot"><td colspan="2">Total</td><td class="num">${q(te)}</td><td class="num">${q(ts)}</td><td class="num">${num(r.saldo,2)}</td></tr></tbody></table></div>`:'<p class="small muted">Nenhuma movimentação neste produto.</p>'}</td></tr>`};
  box.innerHTML=`<div class="tools filtros">${selUI('estq_atv',ATIVOS,'Produtos','ativos')}${selUI('estq_sld',[['todos','Todos'],['com','Com saldo'],['zerados','Zerados (e negativos)']],'Saldo','todos')}${estCliUI('est_pcli',clientes)}${buscaUI('estq','Código, descrição ou cliente')}</div>`+
  tabela('estq',cols,R,{ordem:'saldo',desc:true,porPagina:50,cls:'compacto fit',vazio:'Nenhum produto com esse filtro.',
    linha:r=>` data-estq="${esc(r.k)}" class="row" tabindex="0" aria-expanded="${aberto.has(r.k)}"`,depois:r=>aberto.has(r.k)?det(r):'',
    total:rs=>`<td colspan="4"><b>${rs.length.toLocaleString('pt-BR')} produto${rs.length===1?'':'s'}</b></td><td class="num"><b>${num(soma(rs,'saldo'),2)}</b></td>`});
}
/* Estoque › Movimentações: todas as entradas e saídas */
function renderEstMov(){
  const box=$('v-estmov'),T=estoqueDados(box);if(!T)return;
  const V=T.flatMap(r=>r.mov),clientes=[...new Set(T.filter(r=>r.vae).map(r=>r.cli))].sort(COLL.compare),cli=ui('estm_cli','todos'),tp=ui('estm_tipo','todos'),q=ui('b_estm','');
  const R=V.filter(m=>noPeriodo('estm',m.data)&&(cli==='todos'||m.cli===cli)&&(tp==='todos'||m.tipo===tp)&&casa(`${m.cod} ${m.desc} ${m.doc} ${m.cli}`,q));
  const cols=[{k:'data',l:'Data',v:m=>m.data+' '+m.em,f:m=>dt(m.data)},{k:'tipo',l:'Movimento',f:movTipo},{k:'cod',l:'Código',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:m=>`<span title="${esc(m.desc)}">${esc(m.desc)}</span>`},
    {k:'cli',l:'Cliente',cls:()=>'trunca',f:m=>`<span title="${esc(m.cli)}">${esc(m.cli)}</span>`},{k:'doc',l:'Documento'},{k:'q',l:'Quantidade',num:1,f:movQ},{k:'un',l:'UM'}];
  const tot=rs=>rs.reduce((a,m)=>a+m.q,0);
  box.innerHTML=`<div class="tools filtros">${periodoUI('estm')}${estCliUI('estm_cli',clientes)}${selUI('estm_tipo',[['todos','Todas'],['inventario','Inventário'],['entrada','Entradas'],['saida','Saídas'],['estorno','Estornos']],'Movimento')}${buscaUI('estm','Código, descrição, OC ou NF')}</div>`+
  tabela('estm',cols,R,{ordem:'data',desc:true,porPagina:50,cls:'compacto fit',vazio:'Nenhuma movimentação com esse filtro.',
    total:rs=>`<td colspan="6"><b>${rs.length.toLocaleString('pt-BR')} ${rs.length===1?'movimentação':'movimentações'}</b></td><td class="num"><b>${tot(rs)<0?'−':''}${num(Math.abs(tot(rs)),2)}</b></td><td></td>`});
}
/* Registra no item a diferença que o apontamento trouxe (estoque_mov). Se falhar, entradasDoItem completa pela diferença. */
function registraMov(db,r,antes,antesEm,depois){
  const delta=depois-antes;if(!db||!delta)return;
  return db.doc(`estoque_mov/${r.op_id}|${r.produto_id}|${Date.now()}`).set({op_id:r.op_id,produto_id:r.produto_id,sku:r.sku,antes,antesEm,depois,delta,em:new Date().toISOString()}).catch(()=>{});
}

/* ---------- PCP: ordens de produção Vaeso (integração com o Gestão Vaeso) ---------- */
/* A Vaeso cria as ordens no Gestão Vaeso; a função pks-vaeso do Supabase copia para vaeso_ops a cada 10 min.
   A PKS confirma o produzido (Igual / Menos / Mais); a função grava em vaeso_prod e manda para a Vaeso.
   A confirmação só existe no site (window.pksFuncao); dentro do Claude a tela fica só de leitura. */
/* Uma ordem de compra da Vaeso para a PKS, com os itens (op_pks = número da OP da PKS, quando a Vaeso informa). */
const vxNumero=o=>/^\d+$/.test(String(o.numero||''))?'OC '+o.numero:String(o.numero||'OC '+o.id);
function vxOrdens(){
  return Object.values(M.vxOps||{}).map(o=>{
    const itens=(o.itens||[]).map(it=>{const id=o.id+'|'+it.produto_id;return {k:id,op_id:o.id,numero:vxNumero(o),status:o.status,produto_id:it.produto_id,sku:it.sku||'',desc:it.descricao||'',
      opPks:(M.vxOpPks||{})[id]?.op||it.op_pks||'',opPksk:!!(M.vxOpPks||{})[id]?.op,qtd:+it.qtd||0,entregue:+it.entregue||0,prod:it.produzido||null,env:(M.vxProd||{})[id],etq:it.etiqueta_liberada_em||(o.emitida_em&&String(o.emitida_em).slice(0,10)<ETQ_CORTE?'antes':null)}});
    const ped=itens.reduce((a,r)=>a+r.qtd,0),feito=itens.reduce((a,r)=>a+(r.prod?r.prod.qtd:0),0);
    return {id:o.id,numero:vxNumero(o),emitida:o.emitida_em||'',prevista:o.prevista_em||'',status:o.status,obs:o.obs||'',itens,ped,feito,pct:ped?Math.min(100,feito/ped*100):0}})
    .sort((a,b)=>a.emitida.localeCompare(b.emitida)||String(a.numero).localeCompare(String(b.numero),'pt-BR',{numeric:true}));
}
/* Etiquetas (pedido do Chai, 02/12/2026): ordens emitidas antes de 01/12/2026 já contam como liberadas; dali em diante, pendentes até Liberar etiquetas. */
const ETQ_CORTE='2026-12-01';
/* Romaneios de coleta da Vaeso (02/12/2026): a função pks-vaeso grava em vaeso_rom; o novo (sem visto_em) fica em alerta em Ordens até alguém dar Visto. */
const hora=d=>d&&!isNaN(new Date(d))?new Date(d).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'–';
function romItens(r){const I=r.itens||[];if(!I.length)return '<p class="small muted">Sem itens.</p>';
  return `<div class="scroll"><table class="compacto fit"><thead><tr><th>SKU</th><th>Descrição</th><th class="num">Pallets</th><th class="num">Pç/pallet</th><th class="num">Peças</th></tr></thead><tbody>${I.map(i=>`<tr><td class="mono">${esc(i.sku||'')}</td><td class="trunca"><span title="${esc(i.descricao||'')}">${esc(i.descricao||'')}</span></td><td class="num">${i.pallets!=null&&i.pallets!==''?n0(i.pallets):'–'}</td><td class="num">${i.por_pallet?n0(i.por_pallet):'–'}</td><td class="num">${n0(i.pecas||0)}</td></tr>`).join('')}<tr class="tot"><td colspan="2"><b>Total</b></td><td class="num"><b>${r.pallets!=null&&r.pallets!==''?n0(r.pallets):'–'}</b></td><td></td><td class="num"><b>${n0(r.pecas||0)}</b></td></tr></tbody></table></div>`}
/* PCP › Romaneios (pedido do Chai, 04/12/2026): aba própria ao lado de Protheus, com todos os romaneios de coleta.
   Em Ordens fica só um aviso de romaneio novo, que leva para esta aba. */
const romLista=()=>Object.values(M.vxRom||{}).sort((a,b)=>String(b.finalizado_em||'').localeCompare(String(a.finalizado_em||'')));
function telaRomaneios(site){
  const R=romLista(),ab=ui('vx_rom','');
  if(!R.length)return esperando('Nenhum romaneio de coleta recebido da Vaeso ainda.');
  const novos=R.filter(r=>!r.visto_em).length;
  let h=`<div class="cards3">${cardK('Romaneios',n0(R.length),'recebidos da Vaeso','ord')}${cardK('Novos',n0(novos),'sem visto','alerta')}${cardK('Peças',n0(R.reduce((s,r)=>s+(+r.pecas||0),0)),'em todos os romaneios','pecas')}</div>`;
  h+=`<section class="nfa-painel"><div class="scroll"><table class="compacto fit vx-romtab"><thead><tr><th>Nº</th><th>Finalizado em</th><th>Por</th><th class="num">Pallets</th><th class="num">Peças</th><th>Situação</th><th></th></tr></thead><tbody>${R.map(r=>{const id=String(r.id),aberto=ab===id;
    return `<tr${aberto?' class="vx-romab"':''}><td><b>${esc(r.numero)}</b></td><td>${hora(r.finalizado_em)}</td><td>${esc(r.finalizado_por||'–')}</td><td class="num">${r.pallets!=null&&r.pallets!==''?n0(r.pallets):'–'}</td><td class="num">${n0(r.pecas||0)}</td><td>${r.visto_em?`<span class="pill p-done">Visto</span> <span class="small muted">${hora(r.visto_em)}${r.visto_por?' · '+esc(r.visto_por):''}</span>`:'<span class="pill p-stop">Novo</span>'}</td><td class="vx-romac"><button type="button" class="lnk" data-uiset="vx_rom" data-v="${aberto?'':esc(id)}" aria-expanded="${aberto}">${aberto?'Ocultar itens':'Ver itens'}</button>${!r.visto_em&&site?` <button type="button" class="bt bt-red vx-bt" data-romvisto="${esc(id)}" ${M.vxOcupado?'disabled':''}>Visto</button>`:''}</td></tr>${aberto?`<tr class="vx-romdet"><td colspan="7">${romItens(r)}</td></tr>`:''}`}).join('')}</tbody></table></div></section>`;
  if(!site)h+=`<p class="small muted">Dar o romaneio como visto só pelo site do PKS.</p>`;
  return h}
function avisoRomaneios(){const n=romLista().filter(r=>!r.visto_em).length;if(!n)return '';
  return `<p class="vx-rom-aviso"><span class="pill p-stop">Novo</span> ${n===1?'1 romaneio de coleta novo':n+' romaneios de coleta novos'} <button type="button" class="lnk" data-uiset="vx_tela" data-v="romaneios">Ver em Romaneios</button></p>`}
async function romVisto(id){
  if(!window.pksFuncao){toast('Dar o romaneio como visto só pelo site do PKS.');return}if(M.vxOcupado)return;
  M.vxOcupado=true;rerender();
  try{const r=await window.pksFuncao('pks-vaeso',{acao:'visto',id});if(r?.romaneio)M.vxRom={...(M.vxRom||{}),[String(id)]:r.romaneio};toast('Romaneio dado como visto. O alerta saiu aqui e na Vaeso.')}
  catch(e){toast(e.message||'Não foi possível marcar como visto.')}
  M.vxOcupado=false;rerender();
}
const vxLinhas=()=>vxOrdens().flatMap(o=>o.itens);
/* Linha dada como produzida só na PKS (pcp_linhas semApontar, 27/11/2026): sem apontamento, sem estoque e sem ir à Vaeso */
const vxManual=r=>!!(M.vxLin||{})[r.k]?.semApontar;
const vxProduzida=o=>o.status==='aberta'&&o.itens.length>0&&o.itens.some(vxManual)&&o.itens.every(r=>vxManual(r)||r.prod&&(r.prod.conferencia==='igual'||r.prod.conferencia==='mais'||+r.prod.qtd>=Math.round(r.qtd)||((M.vxLin||{})[r.k]?.encerrada&&+M.vxLin[r.k].qtd===+r.prod.qtd)));
/* Produzidos nos últimos 7 dias (pedido do Chai, 25/11/2026, como na Visão PKS do Gestão): por produto e por dia de São Paulo.
   A PKS guarda só a última confirmação de cada item: o total apontado conta no dia dessa confirmação. */
const diaSP=d=>new Date(d).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
function produzidosNosDias(ops,hoje){
  const dias=Array.from({length:7},(_,i)=>{const d=new Date(hoje+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-6+i);return d.toISOString().slice(0,10)});
  const porDia=Object.fromEntries(dias.map(d=>[d,0])),g=new Map();let total=0;
  for(const o of Object.values(ops||{}))for(const it of o.itens||[]){const p=it.produzido,q=+p?.qtd||0;if(!q||!p.em||isNaN(new Date(p.em)))continue;
    const d=/^\d{4}-\d{2}-\d{2}$/.test(p.em)?p.em:diaSP(p.em);if(!(d in porDia))continue;
    const k=it.sku||it.descricao||String(it.produto_id),l=g.get(k)||{sku:it.sku||'',desc:it.descricao||'',dias:{},total:0};
    l.dias[d]=(l.dias[d]||0)+q;l.total+=q;porDia[d]+=q;total+=q;g.set(k,l)}
  return {dias,porDia,total,linhas:[...g.values()].sort((a,b)=>{for(let i=dias.length-1;i>=0;i--){const x=(b.dias[dias[i]]||0)-(a.dias[dias[i]]||0);if(x)return x}return b.total-a.total||a.sku.localeCompare(b.sku)})};
  /* Ordem (pedido do Chai, 01/12/2026): primeiro o que foi produzido hoje (maior quantidade antes), depois ontem e assim por diante. */
}
const diaCurto=d=>['dom','seg','ter','qua','qui','sex','sáb'][new Date(d+'T12:00:00Z').getUTCDay()]+' '+ddmm(d);
function quadroProduzidos(){
  const hoje=diaSP(Date.now()),r=produzidosNosDias(M.vxOps,hoje),ab=ui('vx_prodz','aberto')==='aberto',rot=d=>d===hoje?'hoje':diaCurto(d);
  return `<section class="nfa-painel vx-prodz" aria-label="Produzidos nos últimos 7 dias"><div class="vx-pz-t"><h3>Produzidos <small class="muted">últimos 7 dias</small></h3><b>${n0(r.total)} pç</b>${r.linhas.length?`<button type="button" class="bt vx-bt" data-uiset="vx_prodz" data-v="${ab?'fechado':'aberto'}" aria-expanded="${ab}">${ab?'Ocultar produtos':'Ver por produto'}</button>`:''}</div>
  <div class="vx-pz-d">${r.dias.map(d=>`<div class="${d===hoje?'hoje':''}"><span>${rot(d)}</span><b>${n0(r.porDia[d])}</b></div>`).join('')}</div>
  ${!r.linhas.length?'<p class="small muted">Nenhuma produção apontada nos últimos 7 dias.</p>':ab?`<div class="scroll"><table class="compacto fit"><thead><tr><th>SKU</th><th>Descrição do produto</th>${r.dias.map(d=>`<th class="num">${diaCurto(d)}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>${r.linhas.map(l=>`<tr><td class="mono">${esc(l.sku)}</td><td>${esc(l.desc)}</td>${r.dias.map(d=>`<td class="num">${l.dias[d]?n0(l.dias[d]):'<span class="muted">–</span>'}</td>`).join('')}<td class="num"><b>${n0(l.total)}</b></td></tr>`).join('')}<tr class="tot"><td colspan="2"><b>Total · ${r.linhas.length} produto${r.linhas.length===1?'':'s'}</b></td>${r.dias.map(d=>`<td class="num"><b>${n0(r.porDia[d])}</b></td>`).join('')}<td class="num"><b>${n0(r.total)}</b></td></tr></tbody></table></div>`:''}</section>`;
}
/* PCP › Protheus (pedido do Chai, 26/11/2026): os apontamentos feitos aqui, um por linha e por data, para outra pessoa lançar no
   Protheus. Marcar "Apontado" grava em protheus_apont/<id do apontamento> e a linha sai dos pendentes. Só no site: sem Vaeso e sem painel. */
function apontamentosPks(ops,logs,dia){
  const porItem={},out=[];
  for(const [id,l] of Object.entries(logs||{})){const k=l.op_id+'|'+l.produto_id;(porItem[k]=porItem[k]||[]).push({...l,_id:id})}
  for(const p of Object.values(ops||{}))for(const it of p.itens||[]){const k=p.id+'|'+it.produto_id;
    for(const e of entradasDoItem(+it.produzido?.qtd||0,it.produzido?.em||'',porItem[k]||[],()=>true,dia))
      out.push({id:k+'|'+e.id,data:e.data,em:e.em,q:e.q,oc:vxNumero(p),op:(M.vxOpPks||{})[k]?.op||it.op_pks||'',sku:it.sku||'',desc:it.descricao||'',total:+it.qtd||0})}
  return out;
}
function renderProtheus(box,topo){
  if(!M.movPronto||!M.prtPronto){box.innerHTML=topo+esperando('Carregando os apontamentos…');return}
  const A=apontamentosPks(M.vxOps,M.estMov,diaSP),feito=M.prtApont||{},f=ui('prt_f','pendentes'),q=ui('b_prt','');
  const pend=A.filter(a=>!feito[a.id]),fim=A.filter(a=>feito[a.id]);
  const R=(f==='pendentes'?pend:fim).filter(a=>casa(`${a.op} ${a.sku} ${a.desc} ${a.oc}`,q));
  const cols=[{k:'data',l:'Data',v:a=>a.em,f:a=>dt(a.data)},{k:'op',l:'OP PKS',cls:()=>'mono',f:a=>a.op?esc(a.op):'<span class="muted">sem OP</span>'},{k:'sku',l:'Código',cls:()=>'mono'},
    {k:'desc',l:'Descrição',cls:()=>'trunca',f:a=>`<span title="${esc(a.desc)}">${esc(a.desc)}</span><small class="muted vx-quem">${esc(a.oc)}</small>`},{k:'total',l:'Total OP',num:1,f:a=>num(a.total,2)},
    {k:'q',l:'Produção apontada',num:1,f:a=>`<b class="${a.q<0?'txt-stop':''}">${a.q<0?'−'+num(-a.q,2)+' <small>(estorno)</small>':num(a.q,2)}</b>`},
    f==='pendentes'?{k:'_ap',l:'Apontar no Protheus',v:()=>0,f:a=>`<button type="button" class="bt vx-bt" data-prt="${esc(a.id)}" ${M.prtOcup?'disabled':''}>Apontado</button>`}
      :{k:'_ap',l:'Apontado no Protheus',v:a=>feito[a.id]?.em||'',f:a=>`<span class="pill p-done">Produzido</span><small class="muted vx-quem">${dt(String(feito[a.id]?.em||'').slice(0,10))}${feito[a.id]?.por?' · '+esc(feito[a.id].por):''}</small> <button type="button" class="lnk" data-prtvolta="${esc(a.id)}">voltar</button>`}];
  box.innerHTML=topo+`<nav class="nfa-tabs vx-abas" aria-label="Situação no Protheus">${[['pendentes','Pendentes',pend.length],['apontados','Apontados',fim.length]].map(([k,l,n])=>`<button data-uiset="prt_f" data-v="${k}" aria-pressed="${f===k}">${l} <span class="small">${n}</span></button>`).join('')}</nav>
  <div class="tools filtros">${buscaUI('prt','OP, código, descrição ou OC')}</div>`+
  tabela('prt_'+f,cols,R,{ordem:'data',desc:f!=='pendentes',porPagina:50,cls:'compacto fit',vazio:f==='pendentes'?'Nenhum apontamento pendente no Protheus.':'Nenhum apontamento marcado ainda.'});
}
async function marcaProtheus(id,on){
  if(!S.db){toast('Sem conexão com a base. Nada foi gravado.');return}
  M.prtOcup=true;rerender();
  try{if(on)await S.db.doc('protheus_apont/'+id).set({em:new Date().toISOString(),por:S.perfil||''});else await S.db.doc('protheus_apont/'+id).delete();
    const s=await S.db.collection('protheus_apont').get();const o={};s.docs.forEach(d=>o[d.id]=d.data());M.prtApont=o;toast(on?'Marcado como apontado no Protheus.':'Voltou para pendentes.')}
  catch{toast('Não foi possível gravar. Tente de novo.')}
  M.prtOcup=false;rerender();
}
/* OP da PKS (Protheus) amarrada à linha da ordem Vaeso (pedido do Chai, 04/12/2026): pcp_op/<oc>|<produto_id> {op, oc, sku, origem, em, por}.
   Vale sobre o op_pks que vem da Vaeso. Entra pela planilha do Protheus (Numero da OP, Produto, Observacao "OC nnn") ou digitada na linha. */
function vxOpCel(r,site){
  if(M.vxOpEd===r.k)return `<input class="vx-op-in" data-vxopin="${esc(r.k)}" value="${esc(r.opPks)}" inputmode="numeric" maxlength="12" aria-label="OP da PKS para ${esc(r.sku)}" placeholder="OP">`;
  const pode=site&&podeVer('pcpvaeso');
  if(!r.opPks)return pode?`<button type="button" class="bt vx-bt vx-op-bt" data-vxopk="${esc(r.k)}" title="Informar a OP do Protheus">+ OP</button>`:'<span class="muted">–</span>';
  return pode&&r.opPksk?`<button type="button" class="lk vx-op-lk" data-vxopk="${esc(r.k)}" title="Trocar a OP (amarrada na PKS)">${esc(r.opPks)}</button>`:esc(r.opPks);
}
async function vxGravaOp(k,op,extra={}){op=String(op||'').trim();
  if(!op){await S.db.doc('pcp_op/'+k).delete();return}
  await S.db.doc('pcp_op/'+k).set({op,em:new Date().toISOString(),por:S.perfil||'',...extra})}
/* Leitura de .xlsx no navegador (zip + XML), sem biblioteca: primeira planilha, linhas como listas de texto. */
async function lerXlsx(buf){const b=new Uint8Array(buf),dv=new DataView(buf);let e=-1;
  for(let i=b.length-22;i>=Math.max(0,b.length-70000);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('Arquivo .xlsx inválido.');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const arq={};
  for(let i=0;i<n;i++){const met=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
    const nome=new TextDecoder().decode(b.subarray(p+46,p+46+nl));arq[nome]={met,cs,lo};p+=46+nl+xl+cl}
  const ler=async nome=>{const a=arq[nome];if(!a)return null;const ini=a.lo+30+dv.getUint16(a.lo+26,true)+dv.getUint16(a.lo+28,true),dado=b.subarray(ini,ini+a.cs);
    if(a.met===0)return new TextDecoder().decode(dado);
    return await new Response(new Blob([dado]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()};
  const xml=t=>new DOMParser().parseFromString(t,'application/xml');
  const ss=await ler('xl/sharedStrings.xml');const SS=ss?[...xml(ss).getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent).join('')):[];
  const folha=Object.keys(arq).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a,c)=>COLL.compare(a,c))[0];if(!folha)throw new Error('Planilha vazia.');
  const col=ref=>{let c=0;for(const ch of ref.replace(/\d+/g,''))c=c*26+ch.charCodeAt(0)-64;return c-1};
  return [...xml(await ler(folha)).getElementsByTagName('row')].map(row=>{const L=[];for(const c of row.getElementsByTagName('c')){const t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0]?.textContent??'';
    L[col(c.getAttribute('r')||'A')]=t==='s'?SS[+v]??'':t==='inlineStr'?[...c.getElementsByTagName('t')].map(x=>x.textContent).join(''):v}return Array.from(L,x=>x??'')})}
function lerCsvTexto(t){const lin=t.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim());const sep=(lin[0].match(/;/g)||[]).length>=(lin[0].match(/,/g)||[]).length?';':',';
  return lin.map(l=>{const o=[];let cur='',q=false;for(const ch of l){if(ch==='"'){q=!q;continue}if(ch===sep&&!q){o.push(cur);cur='';continue}cur+=ch}o.push(cur);return o})}
async function vxImportaOps(f){
  const nm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const L=/\.xlsx$/i.test(f.name)?await lerXlsx(await f.arrayBuffer()):lerCsvTexto(await f.text());
  const hi=L.findIndex(r=>r.some(c=>nm(c)==='numerodaop'));if(hi<0)throw new Error('Não achei a coluna "Numero da OP" na planilha.');
  const H=L[hi].map(nm),iOp=H.indexOf('numerodaop'),iPr=H.indexOf('produto'),iOb=H.indexOf('observacao');
  if(iPr<0||iOb<0)throw new Error('A planilha precisa das colunas Produto e Observacao (OC).');
  const porNum={};for(const o of Object.values(M.vxOps||{}))porNum[String(o.numero)]=o;
  const res={novas:0,iguais:0,trocadas:0,fora:[]};
  for(const row of L.slice(hi+1)){const op=String(row[iOp]||'').trim(),sku=String(row[iPr]||'').trim().toUpperCase(),oc=(/OC\s*(\d+)/i.exec(row[iOb]||'')||[])[1];
    if(!op||!sku)continue;const o=oc&&porNum[oc],it=o&&(o.itens||[]).find(x=>String(x.sku||'').trim().toUpperCase()===sku);
    if(!it){res.fora.push(`OP ${op} (${sku}${oc?', OC '+oc:', sem OC'})`);continue}
    const k=o.id+'|'+it.produto_id,atual=(M.vxOpPks||{})[k]?.op||it.op_pks||'';
    if(atual===op){res.iguais++;continue}
    await vxGravaOp(k,op,{oc:String(o.numero),sku,origem:'planilha'});atual?res.trocadas++:res.novas++}
  return res}
document.addEventListener('change',async e=>{const t=e.target;if(!t.matches?.('[data-vximp]'))return;const f=t.files[0];t.value='';if(!f)return;
  try{toast('Lendo a planilha…');const r=await vxImportaOps(f);
    toast(`${r.novas} OP${r.novas===1?'':'s'} amarrada${r.novas===1?'':'s'}${r.trocadas?`, ${r.trocadas} trocada${r.trocadas===1?'':'s'}`:''}${r.iguais?`, ${r.iguais} já estava${r.iguais===1?'':'m'} certa${r.iguais===1?'':'s'}`:''}${r.fora.length?`. Sem linha na ordem: ${r.fora.join('; ')}`:''}.`)}
  catch(err){toast(err.message||'Não foi possível ler a planilha.')}});
document.addEventListener('click',e=>{if(e.target.closest('[data-vxopin]')){e.stopImmediatePropagation();return}const b=e.target.closest('[data-vxopk]');if(!b)return;e.stopImmediatePropagation();M.vxOpEd=b.dataset.vxopk;rerender();setTimeout(()=>{const i=document.querySelector('[data-vxopin]');i?.focus();i?.select()},0)});
document.addEventListener('keydown',async e=>{const i=e.target.closest?.('[data-vxopin]');if(!i)return;e.stopImmediatePropagation();
  if(e.key==='Escape'){M.vxOpEd=null;rerender();return}
  if(e.key!=='Enter')return;e.preventDefault();const k=i.dataset.vxopin,v=i.value.trim();
  if(v&&!/^\d{1,12}$/.test(v)){toast('A OP tem só números (ex.: 059898).');return}
  try{await vxGravaOp(k,v,{origem:'manual'});M.vxOpEd=null;if(M.vxOpPks)v?M.vxOpPks[k]={...(M.vxOpPks[k]||{}),op:v}:delete M.vxOpPks[k];rerender();toast(v?'OP '+v+' amarrada.':'OP retirada.')}catch{toast('Não foi possível gravar. Tente de novo.')}});
document.addEventListener('focusout',e=>{if(e.target.matches?.('[data-vxopin]'))setTimeout(()=>{if(M.vxOpEd&&!document.querySelector('[data-vxopin]:focus')){M.vxOpEd=null;rerender()}},150)});
function renderPcpVaeso(){
  const box=$('v-pcpvaeso');
  if(!M.vxPronto){box.innerHTML=esperando('Carregando as ordens de produção da Vaeso…');return}
  const tela=ui('vx_tela','ordens'),navTela=`<nav class="nfa-tabs vx-telas" aria-label="Telas do PCP">${[['ordens','Ordens'],['produzidos','Produzidos'],['protheus','Protheus'],['romaneios','Romaneios']].map(([k,l])=>{const nv=k==='romaneios'?romLista().filter(r=>!r.visto_em).length:0;return `<button data-uiset="vx_tela" data-v="${k}" aria-pressed="${tela===k}">${l}${nv?` <span class="vx-romn" title="Romaneios novos">${nv}</span>`:''}</button>`}).join('')}</nav>`;
  if(tela==='protheus'){renderProtheus(box,navTela);return}
  if(tela==='romaneios'){box.innerHTML=navTela+telaRomaneios(!!window.pksFuncao);return}
  /* PCP › Produzidos (pedido do Chai, 02/12/2026): o quadro dos últimos 7 dias saiu de Ordens e ganhou aba própria. */
  if(tela==='produzidos'){box.innerHTML=navTela+quadroProduzidos();return}
  const O=vxOrdens(),q=ui('b_vx',''),aba=ui('vx_aba','abertas'),aberto=ui('vx_open',()=>new Set()),ordAb=ui('vx_ord',()=>new Set()),site=!!window.pksFuncao;
  /* Liberar etiquetas só para quem tem a permissão pcpetiq (PCP/Compras; Logística não), 02/12/2026 */
  const etq=site&&typeof podeVer==='function'&&podeVer('pcpetiq');
  const abertas=O.filter(o=>o.status==='aberta'&&!vxProduzida(o)),fin=O.filter(o=>o.status!=='aberta'||vxProduzida(o));
  const casaO=o=>casa(`${o.numero} ${o.obs} ${o.itens.map(r=>r.sku+' '+r.desc+' '+r.opPks).join(' ')}`,q);
  const lista=(aba==='abertas'?abertas:fin).filter(casaO),meta=M.vxMeta||{},itAb=abertas.flatMap(o=>o.itens).filter(r=>!vxManual(r));
  const kpi=(t,v,s,i)=>cardK(t,v,s,i);
  const quando=meta.ultimoPuxar||meta.em?new Date(meta.ultimoPuxar||meta.em).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'–';
  let h=navTela+`<p class="vx-busca">Última busca na Vaeso: ${quando} · a cada 10 minutos${meta.erro?` · <span class="txt-stop">Erro: ${esc(meta.erro)}</span>`:''}</p>${avisoRomaneios()}<div class="cards3">${kpi('Ordens em aberto',n0(abertas.length),n0(itAb.length)+' itens','ord')}${kpi('Itens sem confirmação',n0(itAb.filter(r=>!r.prod).length),'produção ainda não informada','alerta')}${kpi('Peças pedidas em aberto',n0(itAb.reduce((a,r)=>a+r.qtd,0)),'','pecas')}</div>
  <nav class="nfa-tabs vx-abas" aria-label="Situação das ordens">${[['abertas','Em aberto',abertas.length],['finalizadas','Finalizadas',fin.length]].map(([k,l,n])=>`<button data-uiset="vx_aba" data-v="${k}" aria-pressed="${aba===k}">${l} <span class="small">${n}</span></button>`).join('')}</nav>
  <div class="tools filtros">${buscaUI('vx','OC, OP da PKS, SKU ou descrição')}${site&&podeVer('pcpvaeso')?`<label class="bt vx-imp" title="Planilha do Protheus com Numero da OP, Produto e Observacao (OC nnn)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V9M7 14l5-5 5 5M5 5h14"/></svg>Importar OPs do Protheus<input type="file" accept=".xlsx,.csv,.txt" data-vximp hidden></label>`:''}</div>`;
  if(!site)h+=`<p class="small muted">A confirmação do produzido é feita no site do PKS (pks-gestao.github.io). Aqui a lista é só para consulta.</p>`;
  if(!lista.length)h+=esperando(O.length?(aba==='abertas'?'Nenhuma ordem em aberto com esse filtro.':'Nenhuma ordem finalizada com esse filtro.'):'Nenhuma ordem recebida da Vaeso ainda.');
  const chip=r=>{if(!r.prod)return '<span class="muted">–</span>';const d=r.prod.qtd-r.qtd;
    return `${n0(r.prod.qtd)} ${Math.abs(d)<1?'<span class="pill p-done">igual</span>':d<0?`<span class="pill p-stop">−${n0(-d)}</span>`:`<span class="pill p-info">+${n0(d)}</span>`}<span class="small muted vx-quem">${dt(String(r.prod.em||'').slice(0,10))} · ${esc(r.prod.por||'')}</span>`};
  /* Linha finalizada (02/12/2026, pedido do Chai): fica em cinza. Etiqueta liberada = a Vaeso recebeu a liberação
     (etiqueta_liberada_em, vindo do Gestão Vaeso); até lá aparece o botão Liberar etiquetas, mesmo na linha finalizada. */
  const linOk=r=>r.status==='aberta'&&r.prod&&(r.prod.conferencia==='igual'||r.prod.conferencia==='mais'||+r.prod.qtd>=Math.round(r.qtd)||((M.vxLin||{})[r.k]?.encerrada&&+M.vxLin[r.k].qtd===+r.prod.qtd));
  const linFim=r=>r.status==='aberta'?vxManual(r)||linOk(r):r.status!=='cancelada';
  const etqOk='<span class="pill vx-etq-ok" title="Liberada para Etiquetas da produção no Gestão Vaeso">Etiqueta liberada</span>';
  const etqBt=(o,r)=>`<button type="button" class="bt vx-bt" data-vxetq="${esc(o.id)}" data-vxetqk="${esc(r.k)}" ${M.vxOcupado?'disabled':''} title="Liberar as etiquetas deste produto">Liberar etiquetas</button>`;
  const finLin=r=>r.status==='aberta'&&vxManual(r)?' <span class="pill p-done" title="Dada como produzida na PKS, sem apontamento">Produzida</span>':linOk(r)?' <span class="pill p-done" title="Linha finalizada">Finalizada</span>':'';
  /* Linha finalizada compacta (02/12/2026, pedido do Chai): uma linha só, com quantidade e Finalizada, sem botões.
     Clicar abre os detalhes (quando e quem apontou, envio, etiqueta) e, no site, o Alterar. */
  const fimAb=ui('vx_fimab',()=>new Set());
  const vxFimLinha=(o,r)=>{const ab=fimAb.has(r.k),pq=r.prod?n0(r.prod.qtd):'–';
    let t=`<tr class="vx-fim vx-fim-c" data-vxfim="${esc(r.k)}" role="button" tabindex="0" aria-expanded="${ab}"><td class="mono">${vxOpCel(r,site)}</td><td class="mono">${esc(r.sku)}</td><td class="trunca"><span title="${esc(r.desc)}">${esc(r.desc)}</span></td><td class="num">${num(r.qtd,2)}</td><td class="num">${num(r.entregue,2)}</td><td class="vx-acoes"><b>${pq}</b> ${finLin(r).trim()||'<span class="pill p-done">Finalizada</span>'}</td><td class="vx-seta" aria-hidden="true">${ab?'▾':'›'}</td></tr>`;
    if(ab)t+=`<tr class="vx-fim vx-fim-d"><td colspan="7"><div class="vx-fim-det"><span>${chip(r)}</span>${envio(r)?`<span>${envio(r)}</span>`:''}${!etq||r.status==='cancelada'?'':`<span>${r.etq?etqOk:etqBt(o,r)}</span>`}${site&&o.status==='aberta'&&!vxManual(r)?`<button type="button" class="bt vx-bt" data-vxopen="${esc(r.k)}" aria-expanded="${aberto.has(r.k)}">Alterar</button>`:''}</div></td></tr>`;
    if(aberto.has(r.k)&&site&&o.status==='aberta')t+=vxPainel(r);
    return t};
  const envio=r=>!r.env||r.env.acao==='desfazer'&&r.env.envio==='enviado'?'':r.env.envio==='enviado'?'<span class="small vx-ok" title="Recebido pela Vaeso">✓ enviado</span>':`<span class="small txt-stop" title="${esc(r.env.erro||'')}">a enviar</span>`;
  const stPill=o=>vxProduzida(o)?'<span class="pill p-done">Produzida</span>':o.status==='aberta'?(o.feito>0?'<span class="pill p-ready">Parcial</span>':'<span class="pill p-open">Em aberto</span>'):o.status==='cancelada'?'<span class="pill p-stop">Cancelada</span>':'<span class="pill p-done">Concluída</span>';
  for(const o of lista){const oa=ordAb.has(String(o.id));
    h+=`<section class="vx-ordem${oa?' aberta':''}"><header class="vx-cab" data-vxord="${esc(o.id)}" role="button" tabindex="0" aria-expanded="${oa}"><span class="seta" aria-hidden="true">${oa?'▾':'›'}</span><div class="vx-tit"><b>${esc(o.numero)}</b> ${stPill(o)}<span class="small muted">Emissão ${dt(o.emitida)}${o.prevista?' · prevista '+dt(o.prevista):''}${o.obs?' · '+esc(o.obs):''}</span></div>
      <div class="vx-prog" title="${num(o.pct,0)}% confirmado como produzido"><span class="small"><b>${n0(o.feito)}</b> de ${n0(o.ped)} pç</span><span class="pcp-bar"><i style="width:${o.pct}%"></i></span></div>
      ${!etq||o.status==='cancelada'?'':o.itens.length&&o.itens.every(r=>r.etq)?etqOk.replace('Etiqueta liberada','Etiquetas liberadas'):`<button type="button" class="bt vx-bt" data-vxetq="${esc(o.id)}" ${M.vxOcupado?'disabled':''} title="Liberar as etiquetas de todos os produtos da ordem">Liberar etiquetas</button>`}
      ${site&&o.status==='aberta'&&!vxProduzida(o)?`<button type="button" class="bt vx-bt" data-vxenc="${esc(o.id)}" ${M.vxOcupado?'disabled':''}>Encerrar</button>`:''}</header>
      ${!oa?'':`<div class="scroll"><table class="compacto fit vx-itens"><thead><tr><th>OP PKS</th><th>SKU</th><th>Descrição</th><th class="num">Pedido</th><th class="num">Entregue</th><th>Produzido PKS</th><th></th></tr></thead><tbody>${o.itens.map(r=>
      (linFim(r)?vxFimLinha(o,r):`<tr${linFim(r)?' class="vx-fim"':''}><td class="mono">${vxOpCel(r,site)}</td><td class="mono">${esc(r.sku)}</td><td class="trunca"><span title="${esc(r.desc)}">${esc(r.desc)}</span></td><td class="num">${num(r.qtd,2)}</td><td class="num">${num(r.entregue,2)}</td><td>${chip(r)}${finLin(r)} ${envio(r)}</td>
       <td class="vx-acoes">${site&&o.status==='aberta'&&!vxManual(r)?`<button type="button" class="bt vx-bt" data-vxopen="${esc(r.k)}" aria-expanded="${aberto.has(r.k)}">${r.prod?'Alterar':'Produzido'}</button>`:''}${!etq||r.status==='cancelada'?'':' '+(r.etq?etqOk:etqBt(o,r))}</td></tr>${aberto.has(r.k)&&site&&o.status==='aberta'?vxPainel(r):''}`)).join('')}</tbody></table></div>`}</section>`;
  }
  box.innerHTML=h;
  const inp=document.getElementById('vxQtd');if(inp&&M.vxFoco){inp.focus();M.vxFoco=false}
}
/* Liberar etiquetas (02/12/2026): sem k libera a ordem inteira; com k, só aquele produto. Não tem volta. */
async function vxLiberar(id,k){
  const o=vxOrdens().find(x=>String(x.id)===String(id));if(!o||M.vxOcupado)return;
  if(!window.pksFuncao){toast('Liberar etiquetas só pelo site do PKS.');return}
  const r=k?o.itens.find(x=>x.k===k):null;
  if(k&&(!r||r.produto_id==null||r.produto_id==='')){toast('Produto sem código na Vaeso. Libere pela ordem inteira.');return}
  if(!confirm(r?`Liberar as etiquetas de ${r.sku} da ${o.numero}? Elas passam a aparecer em Etiquetas da produção no Gestão Vaeso.`
    :`Liberar as etiquetas de todos os produtos da ${o.numero}? Elas passam a aparecer em Etiquetas da produção no Gestão Vaeso.`))return;
  M.vxOcupado=true;rerender();
  try{const res=await window.pksFuncao('pks-vaeso',r?{acao:'liberar',op_id:o.id,produto_id:r.produto_id}:{acao:'liberar',op_id:o.id});
    if(res?.op)M.vxOps={...(M.vxOps||{}),[String(o.id)]:res.op};
    toast(r?`Etiquetas de ${r.sku} liberadas para a Vaeso.`:`Etiquetas da ${o.numero} liberadas para a Vaeso.`)}
  catch(e){toast(e.message||'Não foi possível liberar as etiquetas.')}
  M.vxOcupado=false;rerender();
}
async function vxEncerrar(id){
  const o=vxOrdens().find(x=>String(x.id)===String(id));if(!o||!window.pksFuncao)return;
  if(!confirm(`Encerrar a ${o.numero}? Foram confirmadas ${n0(o.feito)} de ${n0(o.ped)} peças. A ordem sai da lista em aberto, aqui e na Vaeso.`))return;
  M.vxOcupado=true;rerender();
  try{const r=await window.pksFuncao('pks-vaeso',{acao:'encerrar',op_id:o.id});toast(r?.repetido?'Essa ordem já estava encerrada.':`${o.numero} encerrada na Vaeso.`)}
  catch(e){toast(e.message||'Não foi possível encerrar.')}
  M.vxOcupado=false;rerender();
}
function vxPainel(r){
  const m=ui('vx_modo',''),ocup=M.vxOcupado;
  return `<tr class="vx-painel"><td colspan="7"><div class="vx-conf"><b>${esc(r.numero)} · ${esc(r.sku)}: quanto foi produzido?</b>
    <div class="vx-opts"><button type="button" class="bt bt-red" data-vxok="${esc(r.k)}" data-conf="igual" ${ocup?'disabled':''}>Igual · ${n0(Math.round(r.qtd))}</button>
    <button type="button" class="bt" data-vxmodo="menos" aria-pressed="${m==='menos'}">Menos</button><button type="button" class="bt" data-vxmodo="mais" aria-pressed="${m==='mais'}">Mais</button>
    ${r.prod?`<button type="button" class="bt" data-vxdesf="${esc(r.k)}" ${ocup?'disabled':''}>Desfazer</button>`:''}</div>
    ${m?`<div class="vx-in"><label for="vxQtd">Quantidade produzida (${m==='menos'?'menor':'maior'} que ${n0(r.qtd)})</label><div class="vx-opts"><input id="vxQtd" type="number" inputmode="numeric" min="1" step="1" value="${esc(M.vxVal||'')}">
      <button type="button" class="bt bt-red" data-vxok="${esc(r.k)}" data-conf="${m}" ${ocup?'disabled':''}>Confirmar</button></div></div>`:''}
    ${M.vxErro?`<p class="small txt-stop" role="alert">${esc(M.vxErro)}</p>`:''}</div></td></tr>`}
async function vxEnviar(k,acao,conf){
  const r=vxLinhas().find(x=>x.k===k);if(!r||!window.pksFuncao)return;
  const corpo={acao,op_id:r.op_id,produto_id:r.produto_id};
  if(acao==='confirmar'){corpo.conferencia=conf;if(conf!=='igual'){const v=Math.round(+String(document.getElementById('vxQtd')?.value||'').replace(',','.'));
    if(!(v>0)){M.vxErro='Informe a quantidade produzida.';rerender();return}if(conf==='menos'&&v>=r.qtd||conf==='mais'&&v<=r.qtd){M.vxErro=`A quantidade precisa ser ${conf==='menos'?'menor':'maior'} que ${n0(r.qtd)}.`;rerender();return}corpo.qtd=v}}
  const antes=r.prod?+r.prod.qtd||0:0,antesEm=r.prod?.em||'',depois=acao==='desfazer'?0:conf==='igual'?Math.round(r.qtd):corpo.qtd;
  M.vxOcupado=true;M.vxErro='';rerender();
  try{const res=await window.pksFuncao('pks-vaeso',corpo);if(res?.enviado)await registraMov(S.db,r,antes,antesEm,depois);ui('vx_open',()=>new Set()).clear();M.ui.vx_modo='';M.vxVal='';
    toast(res?.enviado?(acao==='desfazer'?'Confirmação desfeita na Vaeso.':'Produção enviada à Vaeso.'):'Gravado. Será enviado à Vaeso na próxima tentativa.')}
  catch(e){M.vxErro=e.message||'Não foi possível concluir.'}
  M.vxOcupado=false;rerender();
}

/* ---------- Estruturas e custo ---------- */
function custoComp(c){
  const man=M.custosManuais[c];if(man&&man.valor!==undefined&&man.valor!==null&&man.valor!=='')return {v:+man.valor,origem:'manual',info:man};
  const k=M.dados.estruturas.custos[c];if(k)return {v:k.unit,origem:'compra',info:k};
  return null;
}
/* Vaeso: componentes de caixa (CAIXA, CX) e master entram com custo 0,00 nos produtos faturados para ela. */
const ehVaeso=n=>/VAESO/i.test(n||'');
const zeraVaeso=c=>/^\s*(CAIXA|CX\b|MASTER)/i.test(M.dados.estruturas.descricoes[c]||M.dados.estruturas.produtos[c]?.desc||'');
function custoPeca(cod,vis=new Set(),vae=false){
  const E=M.dados.estruturas;const arv=E.arvore[cod];
  if(!arv){if(vae&&zeraVaeso(cod))return {v:0,falta:0};const c=custoComp(cod);return {v:c?c.v:0,falta:c?0:1}}
  if(vis.has(cod))return {v:0,falta:0};
  const nv=new Set(vis);nv.add(cod);let v=0,falta=0;
  for(const [comp,q,perda] of arv){const qq=q*(1+(perda||0)/100);const r=E.arvore[comp]?custoPeca(comp,nv,vae):(()=>{if(vae&&zeraVaeso(comp))return {v:0,falta:0};const c=custoComp(comp);return {v:c?c.v:0,falta:c?0:1}})();v+=qq*r.v;falta+=r.falta}
  return {v,falta};
}
function arvoreLinhas(cod,nivel,mult,acc,vis,vae=false){
  const E=M.dados.estruturas;
  for(const [comp,q,perda] of E.arvore[cod]||[]){
    const qq=q*(1+(perda||0)/100);const temE=!!E.arvore[comp];
    const zv=!temE&&vae&&zeraVaeso(comp);const c=temE?null:custoComp(comp);const cp=temE?custoPeca(comp,new Set(),vae):null;
    acc.push({nivel,comp,desc:E.descricoes[comp]||E.produtos[comp]?.desc||'',q:qq,perda,temE,zv,custo:temE?cp.v:zv?0:(c?c.v:null),c,falta:temE?cp.falta:zv?0:(c?0:1),pai:cod,mult});
    if(temE&&!vis.has(comp)){const nv=new Set(vis);nv.add(comp);arvoreLinhas(comp,nivel+1,mult*qq,acc,nv,vae)}
  }
  return acc;
}
function renderEstrutura(){
  const box=$('v-estrutura');const E=M.dados.estruturas;
  if(!E||!fatLinhas()){box.innerHTML=esperando('Carregando as estruturas…');Promise.all([carregar('estruturas'),carregar('faturamento')]).then(()=>{if(M.atual==='estrutura')renderEstrutura()}).catch(()=>box.innerHTML=esperando('Não foi possível carregar as estruturas.'));return}
  const q=ui('b_est',''),so=ui('est_falta','todos'),cliF=ui('est_cli','todos');
  const vaeDe=p=>ehVaeso(cliF)||(p.clientes.length>0&&p.clientes.every(ehVaeso));
  const R=Object.entries(E.produtos).filter(([,p])=>!p.intermediario).map(([cod,p])=>{const vae=vaeDe(p);const c=custoPeca(cod,new Set(),vae);return {cod,...p,custo:c.v,falta:c.falta,cli:p.clientes.join(', '),prim:[...new Set(p.clientes.map(c=>c.split(/[\s,.\/-]+/)[0]))].join(', '),margem:p.q?(p.valor/p.q-c.v):null}}).filter(r=>noCadastro(r.cod)).filter(r=>(ui('est_atv','ativos')==='todos'||(ui('est_atv','ativos')==='ativos')===(linhaProd(r.cod)!=='fora'))&&casa(`${r.cod} ${r.desc} ${r.cli}`,q)&&(so==='todos'||(so==='falta'?r.falta>0:r.falta===0))&&(cliF==='todos'||r.clientes.includes(cliF)));
  const aberto=ui('est_open',()=>new Set());
  const totFalta=new Set();for(const [p] of Object.entries(E.arvore))for(const [comp] of E.arvore[p])if(!E.arvore[comp]&&!custoComp(comp))totFalta.add(comp);
  let h=`<div class="tools filtros">${selUI('est_atv',ATIVOS,'Produtos','ativos')}${selUI('est_cli',[['todos','Todos os clientes'],...listaClientesEst().map(c=>[c,c])],'Cliente')}${buscaUI('est','Produto, descrição ou cliente')}${selUI('est_falta',[['todos','Todos'],['falta','Com custo faltando'],['ok','Com custo completo']],'Custo')}<span class="small muted">${R.length} produtos faturados no ano com estrutura. <b class="txt-stop">${totFalta.size} componentes sem custo</b>: preencha nas células em vermelho. Valor digitado fica salvo.</span></div>`;
  const meses=Math.max(1,new Date().getMonth()+1);
  h+=tabela('est',[{k:'cod',l:'Produto',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:r=>`<span title="${esc(r.desc)}">${esc(r.desc)}</span>`},{k:'cli',l:'Cliente',cls:()=>'estreita',v:r=>r.prim,f:r=>`<span class="small" title="${esc(r.cli)}">${esc(r.prim)}</span>`},{k:'q',l:'Qtd. ano',num:1,cls:()=>'estreita',f:r=>num(r.q,0)},{k:'media',l:'Média mês',num:1,cls:()=>'estreita',v:r=>r.q/meses,f:r=>num(r.q/meses,0)},{k:'custo',l:'Custo MP',num:1,f:r=>num(r.custo,2)},{k:'falta',l:'Faltam',num:1,cls:()=>'estreita',f:r=>r.falta?`<span class="pill p-stop">${r.falta}</span>`:'<span class="pill p-done">0</span>'},{k:'preco',l:'Preço',num:1,cls:()=>'estreita',v:r=>r.q?r.valor/r.q:null,f:r=>r.q?num(r.valor/r.q,2):'–'}],R,{ordem:'falta',desc:true,cls:'compacto fit',linha:r=>` class="row" data-est="${esc(r.cod)}" tabindex="0" aria-expanded="${aberto.has(r.cod)}"`,depois:r=>aberto.has(r.cod)?`<tr><td colspan="8" class="detail est-det">${estDetalhe(r.cod,ehVaeso(cliF)||(r.clientes.length>0&&r.clientes.every(ehVaeso)),r)}</td></tr>`:''});
  if(E.semEstrutura?.length)h+=`<details class="small"><summary>${E.semEstrutura.length} produtos faturados como venda ou industrialização sem estrutura na planilha</summary><p>${E.semEstrutura.map(([c,d])=>`<span class="mono">${esc(c)}</span> ${esc(d)}`).join(' · ')}</p></details>`;
  box.innerHTML=h;
}
/* Estrutura do produto (pedido do Chai, 04/12/2026, modelo do anexo com a identidade da PKS): cartões no topo, tabela com cabeçalho grafite,
   nível 0 = produto acabado, 1 = componente direto (injetado, comprado), 2 = matéria-prima do injetado...; código e descrição recuam pelo nível.
   Componente com estrutura abre e fecha (seta). Quantidade e custo por 1 peça do produto acabado; MP em gramas. */
const EST_TIPO=(c,temE)=>{if(temE)return ['Injetado','est-b-inj'];const d=descDe(c),u=umDe(c);if(u==='KG'||(!u&&/^701/.test(c)))return ['Matéria-prima','est-b-mp'];if(EMB_RE.test(d))return ['Embalagem','est-b-emb'];return ['Comprado','est-b-comp']};
function estQtd(c,q){const u=umDe(c);if(u==='KG'||(!u&&/^701/.test(c)))return num(q*1000)+' <small>g</small>';return num(q)+' <small>'+esc((u||'un').toLowerCase())+'</small>'}
function estDetalhe(cod,vae=false,r=null){
  const E=M.dados.estruturas,tot=custoPeca(cod,new Set(),vae),fech=ui('est_fech',()=>new Set());
  const rows=[];
  const anda=(c,nivel,mult,path,vis)=>{(E.arvore[c]||[]).forEach(([comp,q,perda],i)=>{const qPai=q;const qq=q*(1+(perda||0)/100)*mult,temE=!!E.arvore[comp],key=path+'/'+i;
    const zv=!temE&&vae&&zeraVaeso(comp),k=temE?null:custoComp(comp),cp=temE?custoPeca(comp,new Set(),vae):null;
    const unit=temE?cp.v:zv?0:(k?k.v:null);
    rows.push({nivel,key,comp,desc:descDe(comp),q:qq,temE,zv,c:k,unit,falta:temE?cp.falta:zv?0:(k?0:1),perda,pai:c,qPai});
    if(temE&&!vis.has(comp)){const nv=new Set(vis);nv.add(comp);anda(comp,nivel+1,qq,key,nv)}})};
  anda(cod,1,1,cod,new Set([cod]));
  const vis=rows.filter(x=>![...fech].some(f=>x.key.startsWith(f+'/')));
  const niveis=rows.reduce((m,x)=>Math.max(m,x.nivel),0),faltam=rows.filter(x=>!x.temE&&x.falta).length;
  const pct=v=>tot.v?(v/tot.v*100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%':'–';
  const ico={cx:'<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',cam:'<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',bar:'<path d="M5 20V10M12 20V4M19 20v-7"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h8"/>'};
  const card=(i,t,v,cls='')=>`<div class="est-card ${cls}"><span class="est-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${ico[i]}</svg></span><div><span>${t}</span><b>${v}</b></div></div>`;
  const edita=M.ui.est_edit===cod,acoes=l=>edita?`<td class="est-ac"><button type="button" class="lnk" data-estalt="${esc(l.pai)}|${esc(l.comp)}">Alterar</button> <button type="button" class="lnk txt-stop" data-estexc="${esc(l.pai)}|${esc(l.comp)}">Excluir</button></td>`:'';
  let h=`<div class="est-in"><div class="est-edbar">${edita?`<b>Editando a estrutura</b><button type="button" class="bt bt-red" data-estinc="${esc(cod)}">+ Incluir item</button><button type="button" class="bt" data-estedit="">Concluir edição</button>`:`<button type="button" class="bt" data-estedit="${esc(cod)}">Editar estrutura</button>`}<a class="lnk" href="#estrhist">Histórico da estrutura</a></div>`;
  if(edita&&M.ui.est_form&&M.ui.est_form.raiz===cod)h+=estForm(cod);
  h+=`<div class="est-tab-box"><table class="est-tab"><thead><tr><th class="est-niv">Nível</th><th>Código</th><th>Componente / Descrição</th><th class="num">Consumo por peça</th><th class="num">% no custo</th><th class="num">Custo unit. (R$)</th><th class="num">Custo total (R$)</th><th>Última compra</th>${edita?'<th></th>':''}</tr></thead><tbody>
    <tr class="est-n0"><td class="est-niv"><span class="est-nv">0</span></td><td class="est-cod"><b>${esc(cod)}</b></td><td class="est-desc" title="${esc(descDe(cod))}"><b>${esc(descDe(cod))}</b></td><td class="num"><b>1</b> <small>un</small></td><td class="num"><b>100,00%</b></td><td class="num">–</td><td class="num"><b>${brl(tot.v)}</b></td><td></td>${edita?'<td></td>':''}</tr>
    ${vis.map(l=>{const ind=`style="padding-left:${12+(l.nivel)*22}px"`,[bt,bc]=EST_TIPO(l.comp,l.temE),fe=fech.has(l.key);
      let cel;if(l.temE)cel=brl(l.unit);else if(l.zv)cel=`<span title="Caixa e master não têm custo nos produtos da Vaeso">0,00</span>`;
      else{const v=l.c?l.c.v:'',man=l.c?.origem==='manual';cel=`<input class="custo ${l.c?'':'falta'} ${man?'manual':''}" type="text" inputmode="decimal" data-custo="${esc(l.comp)}" value="${v===''?'':num(v,2)}" placeholder="preencher" aria-label="Custo unitário de ${esc(l.comp)}">`}
      const info=l.c?.origem==='compra'?`${dt(l.c.info.data)} · NF ${esc(l.c.info.doc)}`:l.c?.origem==='manual'?`Manual ${dt(String(l.c.info.em||'').slice(0,10))}`:l.temE?'<span class="muted">estrutura</span>':l.zv?'':'<span class="txt-stop">Sem compra</span>';
      const ct=l.unit==null?null:l.q*l.unit;
      return `<tr class="est-n${Math.min(l.nivel,3)} ${!l.temE&&!l.c&&!l.zv?'linha-falta':''}"><td class="est-niv">${l.temE?`<button type="button" class="est-seta" data-estfech="${esc(l.key)}" aria-expanded="${!fe}" aria-label="${fe?'Abrir':'Fechar'} ${esc(l.comp)}">${fe?'›':'⌄'}</button>`:''}<span class="est-nv">${l.nivel}</span></td>
        <td class="est-cod" ${ind}>${esc(l.comp)}</td><td class="est-desc" ${ind} title="${esc(l.desc)}">${esc(l.desc)}</td>
        <td class="num">${estQtd(l.comp,l.q)}</td><td class="num">${ct==null?'–':pct(ct)}</td><td class="num">${cel}</td><td class="num">${ct==null?'–':brl(ct)}</td><td class="small est-ult">${info}</td>${acoes(l)}</tr>`}).join('')}</tbody></table>
    <div class="est-rodape"><span>Total de itens: <b>${rows.length}</b></span><span>Níveis: <b>${niveis}</b></span>${faltam?`<span class="txt-stop">${faltam} sem custo: preencha nas células em vermelho</span>`:''}<span class="est-rod-tot">Custo MP por peça: <b>R$ ${brl(tot.v)}</b></span></div></div>
    <p class="small muted">Consumo e custo por 1 peça do produto acabado, com a perda da estrutura. Custo de compra da última NF na aba ENTRADAS (por data de digitação): valor sem IPI, menos ICMS, PIS 1,65% e COFINS 7,6%. Componente com estrutura própria soma os custos dele.</p>`;
  return h+'</div>'}

/* Edição da estrutura (pedido do Chai, 09/12/2026): incluir, trocar (Alterar com outro código), excluir item e mudar consumo e perda.
   Grava em estr_item/<pai>|<componente> {pai, comp, compDesc, un, q (por 1 unidade do pai, sem perda; MP em kg), perda, excluido, em, por}
   e cada alteração em estr_mov (Histórico da estrutura). O item precisa estar no cadastro de produtos. */
const ehMP=c=>{const u=umDe(c);return u==='KG'||(!u&&/^701/.test(c))};
function estCadastro(){const E=M.dados.estruturas,m=new Map(),poe=(c,d,u)=>{c=String(c||'').trim();if(c&&!m.has(c.toUpperCase()))m.set(c.toUpperCase(),{c,d:d||'',u:u||''})};
  for(const [c,d] of Object.entries(E.descricoes||{}))poe(c,d,E.custos[c]?.um);for(const [c,p] of Object.entries(E.produtos||{}))poe(c,p.desc);
  for(const l of fatLinhas()||[])poe(l.cod,l.desc,l.un);
  const j=M.dados.entradas;if(j){const C=j.colunas,ip=C.indexOf('Produto'),id=C.indexOf('Desc.Produto'),iu=C.indexOf('Unidade');for(const r of j.linhas)poe(r[ip],r[id],r[iu])}
  return m}
/* Estruturas que dá para editar dentro de um produto: o próprio e os componentes com estrutura */
function estPais(raiz){const E=M.dados.estruturas,out=[raiz],vis=new Set([raiz]),anda=c=>{for(const [comp] of E.arvore[c]||[])if(E.arvore[comp]&&!vis.has(comp)){vis.add(comp);out.push(comp);anda(comp)}};anda(raiz);return out}
function estForm(raiz){const f=M.ui.est_form,E=M.dados.estruturas,alt=f.modo==='alterar',it=alt?(E.arvore[f.pai]||[]).find(a=>String(a[0])===f.comp):null;
  const cad=estCadastro(),comp=alt?f.comp:'',mp=alt&&ehMP(comp),qv=it?(mp?it[1]*1000:it[1]):'';
  return `<form class="est-form" id="estForm" data-estsalva="${esc(raiz)}"><b>${alt?'Alterar item':'Incluir item'}</b>
    <label class="campo"><span>Na estrutura de</span><select id="est_f_pai" ${alt?'disabled':''}>${estPais(raiz).map(p=>`<option value="${esc(p)}" ${p===f.pai?'selected':''}>${esc(p)} · ${esc(descDe(p))}</option>`).join('')}</select></label>
    <label class="campo cresce"><span>Item (código do cadastro)</span><input id="est_f_comp" list="estProdList" value="${esc(comp)}" autocomplete="off" required placeholder="Digite o código ou a descrição"></label>
    <label class="campo"><span>Consumo por unidade (g para MP)</span><input id="est_f_q" inputmode="decimal" value="${qv===''?'':(+qv).toLocaleString('pt-BR',{maximumFractionDigits:6,useGrouping:false})}" required></label>
    <label class="campo"><span>Perda %</span><input id="est_f_perda" inputmode="decimal" value="${it?(+it[2]||0).toLocaleString('pt-BR',{maximumFractionDigits:6,useGrouping:false}):'0'}"></label>
    <button type="submit" class="bt bt-red">Salvar</button><button type="button" class="bt" data-estfcancela>Cancelar</button>
    <datalist id="estProdList">${[...cad.values()].map(o=>`<option value="${esc(o.c)}">${esc(o.d)}</option>`).join('')}</datalist>
    ${alt?'<p class="small muted">Trocar o código troca o item; o consumo vale para 1 unidade do item de cima. Matéria-prima em gramas, os outros na unidade do item.</p>':'<p class="small muted">Consumo para 1 unidade do item de cima. Matéria-prima em gramas, os outros na unidade do item.</p>'}</form>`}
const estQtxt=(c,q)=>q==null?'':ehMP(c)?num(q*1000,2)+' g':num(q,2)+' '+(umDe(c)||'un').toLowerCase();
async function estGrava(itens,movs){const em=new Date().toISOString(),por=S.nome||S.perfil||'';
  M.estrItem={...(M.estrItem||{})};const ids=[];
  for(const o of itens){o.em=em;o.por=por;M.estrItem[o.pai+'|'+o.comp]=o}
  M.estrMov={...(M.estrMov||{})};for(const m of movs){const mid=em.replace(/\D/g,'')+'-'+Math.random().toString(36).slice(2,7);Object.assign(m,{em,por,origem:'Estrutura do produto'});M.estrMov[mid]=m;ids.push(mid)}
  estrAplica();M.ui.est_form=null;rerender();
  if(!S.db){toast('Sem conexão com a base. A alteração não foi salva.');return}
  try{for(const o of itens)await S.db.doc('estr_item/'+o.pai+'|'+o.comp).set(o);for(let i=0;i<movs.length;i++)await S.db.doc('estr_mov/'+ids[i]).set(movs[i]);toast('Estrutura alterada. Histórico atualizado.')}
  catch{toast('Não foi possível gravar a alteração. Tente de novo.')}}
async function estSalvaForm(form){const E=M.dados.estruturas,f=M.ui.est_form;if(!f)return;
  const pai=f.modo==='alterar'?f.pai:$('est_f_pai').value,cad=estCadastro(),achado=cad.get($('est_f_comp').value.trim().toUpperCase());
  if(!achado){toast('Item não está no cadastro de produtos. Escolha um código da lista.');return}
  const comp=achado.c,qIn=prgDec($('est_f_q').value),perda=$('est_f_perda').value.trim()===''?0:prgDec($('est_f_perda').value);
  if(!(isFinite(qIn)&&qIn>0)){toast('Consumo inválido: use um número maior que zero.');return}
  if(!(isFinite(perda)&&perda>=0&&perda<100)){toast('Perda inválida.');return}
  if(comp===pai){toast('O item não pode estar na própria estrutura.');return}
  const contem=(a,b,v=new Set())=>{if(a===b)return true;if(v.has(a))return false;v.add(a);return (E.arvore[a]||[]).some(([c])=>contem(String(c),b,v))};
  if(contem(comp,pai)){toast('Esse item já usa '+pai+' na estrutura dele.');return}
  if(!umDe(comp)&&achado.u)(M.unExtra=M.unExtra||{})[comp]=String(achado.u).toUpperCase();
  const mp=ehMP(comp),q=mp?qIn/1000:qIn,un=umDe(comp)||String(achado.u||'').toUpperCase(),ex=(E.arvore[pai]||[]).find(a=>String(a[0])===comp);
  const base={pai,comp,compDesc:achado.d||descDe(comp),un,q,perda,excluido:false},mv=o=>({peca:pai,pecaDesc:descDe(pai),produto:f.raiz,produtoDesc:descDe(f.raiz),...o});
  if(f.modo==='incluir'){if(ex){toast(comp+' já está nessa estrutura. Use Alterar.');return}
    return estGrava([base],[mv({campo:'Item incluído',comp,compDesc:base.compDesc,antesTxt:'',depoisTxt:estQtxt(comp,q)+(perda?' · perda '+num(perda,2)+'%':'')})])}
  const old=(E.arvore[pai]||[]).find(a=>String(a[0])===f.comp);if(!old){toast('Item não encontrado na estrutura.');return}
  if(comp!==f.comp){if(ex){toast(comp+' já está nessa estrutura.');return}
    return estGrava([{pai,comp:f.comp,compDesc:descDe(f.comp),un:umDe(f.comp),q:old[1],perda:old[2]||0,excluido:true},base],
      [mv({campo:'Item trocado',comp:f.comp,compDesc:descDe(f.comp),antesTxt:f.comp+' · '+estQtxt(f.comp,old[1]),depoisTxt:comp+' · '+estQtxt(comp,q)})])}
  const movs=[];if(Math.abs(old[1]-q)>Math.max(1e-12,Math.abs(old[1])*1e-6))movs.push(mv({campo:'Consumo',comp,compDesc:base.compDesc,antesTxt:estQtxt(comp,old[1]),depoisTxt:estQtxt(comp,q)}));
  if(Math.abs((+old[2]||0)-perda)>1e-9)movs.push(mv({campo:'Perda (%)',comp,compDesc:base.compDesc,antes:+old[2]||0,depois:perda}));
  if(!movs.length){M.ui.est_form=null;rerender();return}
  return estGrava([base],movs)}
document.addEventListener('submit',e=>{if(e.target.id==='estForm'){e.preventDefault();estSalvaForm(e.target)}});
document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
  const ed=t.closest('[data-estedit]');if(ed){M.ui.est_edit=ed.dataset.estedit||null;M.ui.est_form=null;if(ed.dataset.estedit)carregar('entradas').then(()=>{if(M.atual==='estrutura'&&M.ui.est_form)rerender()}).catch(()=>{});rerender();return}
  const inc=t.closest('[data-estinc]');if(inc){M.ui.est_form={modo:'incluir',raiz:inc.dataset.estinc,pai:inc.dataset.estinc};rerender();$('est_f_comp')?.focus();return}
  const al=t.closest('[data-estalt]');if(al){const [pai,comp]=al.dataset.estalt.split('|');M.ui.est_form={modo:'alterar',raiz:M.ui.est_edit,pai,comp};rerender();$('est_f_q')?.focus();return}
  if(t.closest('[data-estfcancela]')){M.ui.est_form=null;rerender();return}
  const ex=t.closest('[data-estexc]');if(ex){const [pai,comp]=ex.dataset.estexc.split('|'),E=M.dados.estruturas,old=(E.arvore[pai]||[]).find(a=>String(a[0])===comp);if(!old)return;
    if(!confirm(`Excluir ${comp} (${descDe(comp)}) da estrutura de ${pai}?`))return;
    estGrava([{pai,comp,compDesc:descDe(comp),un:umDe(comp),q:old[1],perda:old[2]||0,excluido:true}],[{campo:'Item excluído',peca:pai,pecaDesc:descDe(pai),produto:M.ui.est_edit,produtoDesc:descDe(M.ui.est_edit),comp,compDesc:descDe(comp),antesTxt:estQtxt(comp,old[1]),depoisTxt:''}])}});

/* ---------- Roteiro ---------- */
/* Clientes de cada produto: os do produto faturado e, descendo a estrutura, os dos produtos que usam o componente. */
function clientesPorProduto(){
  if(M._cliProd)return M._cliProd;const E=M.dados.estruturas;const m=new Map();
  const desce=(cod,cls,vis)=>{if(vis.has(cod))return;vis.add(cod);const s=m.get(cod)||new Set();cls.forEach(c=>s.add(c));m.set(cod,s);for(const [comp] of (E.arvore[cod]||[]))desce(comp,cls,vis)};
  for(const [cod,p] of Object.entries(E.produtos))if(p.clientes?.length)desce(cod,p.clientes,new Set());
  M._cliProd=m;return m;
}
const listaClientesEst=()=>[...new Set(Object.values(M.dados.estruturas.produtos).flatMap(p=>p.clientes||[]))].sort(COLL.compare);
function rotLinhas(){const j=M.dados.roteiro;if(!j)return null;if(!M.rot){const P=M.estrProc||{};M.rot=linhasDe(j).map(r=>{const o={...r,pecasHora:r['Tempo Padrao']?r['Lote Padrao']/r['Tempo Padrao']:null};
  const v=P[String(r.Produto)];if(v&&/INJE/i.test(r.Descricao||'')&&(+v.cav>0||+v.ciclo>0)){const c0=+r.CAVIDADES,t0=+r.CICLO,cav=+v.cav>0?+v.cav:c0,ci=+v.ciclo>0?+v.ciclo:t0;
    o.CAVIDADES=cav;o.CICLO=ci;o.pecasHora=o.pecasHora&&c0>0&&t0>0?o.pecasHora*(cav/c0)*(t0/ci):(cav>0&&ci>0?cav*3600/ci:o.pecasHora);o.alterado=true}
  return o})}return M.rot}
/* Peso, cavidades e ciclo alterados no "ver cálculo" da Programação (pedido do Chai, 04/12/2026): valem sobre a estrutura e o roteiro
   publicados em todas as telas (Estrutura do produto, Roteiro, Formação de preço, MC, Programação).
   estr_peso/<pai>|<componente> {q: kg por unidade do pai, sem perda, em, por}; estr_proc/<peça> {cav, ciclo, em, por};
   histórico em estr_mov (Estruturas › Histórico da estrutura). */
function estrAplica(){const E=M.dados.estruturas;
  if(E){if(!M._arvBase)M._arvBase=JSON.parse(JSON.stringify(E.arvore));
    const A=JSON.parse(JSON.stringify(M._arvBase)),P=M.estrPeso||{},ach=(pai,comp)=>(A[pai]||[]).find(a=>String(a[0])===String(comp));
    for(const [k,o] of Object.entries(P)){const [pai,comp]=k.split('|'),e=ach(pai,comp);if(e&&+o.q>0)e[1]=+o.q}
    /* Itens alterados na Estrutura do produto (estr_item): o peso mais recente (Programação ou Estrutura) vale */
    M.unExtra={};
    for(const [k,o] of Object.entries(M.estrItem||{})){const pai=String(o.pai||k.split('|')[0]),comp=String(o.comp||k.split('|')[1]);
      if(o.compDesc&&!E.descricoes[comp]&&!E.produtos[comp])E.descricoes[comp]=o.compDesc;if(o.un)M.unExtra[comp]=String(o.un).toUpperCase();
      if(o.excluido){if(A[pai]){A[pai]=A[pai].filter(a=>String(a[0])!==comp);if(!A[pai].length)delete A[pai]}continue}
      let e=ach(pai,comp);if(!e){e=[comp,0,0];(A[pai]=A[pai]||[]).push(e)}
      const pe=P[k];if(+o.q>0&&!(pe&&+pe.q>0&&String(pe.em)>String(o.em)))e[1]=+o.q;if(o.perda!=null&&o.perda!=='')e[2]=+o.perda}
    E.arvore=A}
  M.rot=null;M._prg={};M._cliProd=null}
function renderRoteiro(){
  const box=$('v-roteiro');const R=rotLinhas();
  if(!R||!M.dados.estruturas){box.innerHTML=esperando('Carregando o roteiro…');Promise.all([carregar('roteiro'),carregar('estruturas')]).then(renderRoteiro).catch(()=>box.innerHTML=esperando('Não foi possível carregar o roteiro.'));return}
  const E=M.dados.estruturas;const q=ui('b_rot',''),rec=ui('rot_rec','todos'),cliF=ui('rot_cli','todos');const CP=clientesPorProduto();
  const recursos=[...new Set(R.map(r=>r.Descricao))].sort(COLL.compare);
  const F=R.filter(r=>(rec==='todos'||r.Descricao===rec)&&(cliF==='todos'||CP.get(String(r.Produto))?.has(cliF))&&casa(`${r.Produto} ${E.produtos[r.Produto]?.desc||''} ${r.Ferramenta} ${r.Descricao}`,q));
  box.innerHTML=`<div class="tools filtros">${selUI('rot_cli',[['todos','Todos os clientes'],...listaClientesEst().map(c=>[c,c])],'Cliente')}${buscaUI('rot','Produto ou molde')}</div>`+
  tabela('rot',[{k:'Produto',l:'Produto',cls:()=>'mono'},{k:'_d',l:'Descrição',cls:()=>'trunca',v:r=>E.produtos[r.Produto]?.desc||'',f:r=>`<span title="${esc(E.produtos[r.Produto]?.desc||'')}">${esc(E.produtos[r.Produto]?.desc||'')}</span>`},{k:'Operacao',l:'Op.'},{k:'Descr. Oper.',l:'Operação'},{k:'Ferramenta',l:'Molde',cls:()=>'mono'},{k:'CAVIDADES',l:'Cavidades',num:1,f:r=>num(r.CAVIDADES,0)},{k:'CICLO',l:'Ciclo (s)',num:1,f:r=>num(r.CICLO,1)},{k:'pecasHora',l:'Peças/hora',num:1,f:r=>r.pecasHora===null?'–':num(r.pecasHora,1)},{k:'Setup (Hs)',l:'Setup (h)',num:1,f:r=>num(r['Setup (Hs)'],2)},{k:'Mao-de-Obra',l:'Mão de obra',num:1,f:r=>num(r['Mao-de-Obra'],2)}],F,{ordem:'Produto',cls:'compacto fit'});
}

/* ---------- Contabilidade ---------- */
const HORA_MAQ=70,EMB=0.05;
const MESES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const brl0=v=>(v<0?'−':'')+'R$ '+Math.abs(+v||0).toLocaleString('pt-BR',{maximumFractionDigits:0});
function horasPorPeca(cod,vis=new Set()){
  const R=rotLinhas()||[];const E=M.dados.estruturas;
  if(vis.has(cod))return 0;const nv=new Set(vis);nv.add(cod);
  let h=0;for(const r of R)if(r.Produto===cod&&/INJE/i.test(r.Descricao)&&r.pecasHora)h+=1/r.pecasHora;
  for(const [comp,q,perda] of (E?.arvore[cod]||[]))if(E.arvore[comp])h+=q*(1+(perda||0)/100)*horasPorPeca(comp,nv);
  return h;
}
/* Período por mês ou ano inteiro: vale para MC e DRE. */
function periodoMes(){
  const L=fatLinhas();const meses=[...new Set(L.map(l=>l.data.slice(0,7)))].sort().reverse();
  const v=ui('fech_per',()=>meses[0]||'ano');
  return {v,meses,de:v==='ano'?ano+'-01-01':v+'-01',ate:v==='ano'?hojeISO:v+'-31'};
}
function seletorPeriodo(){const p=periodoMes();
  return `<label class="per-sel"><span>Período</span><select data-mf="fech_per">${[['ano','Ano de '+ano],...p.meses.map(m=>[m,MESES[+m.slice(5)-1]+'/'+m.slice(0,4)])].map(([k,l])=>`<option value="${k}" ${p.v===k?'selected':''}>${l}</option>`).join('')}</select></label>`}
const cfg=()=>M.config||{};
function mcLinhas(cli='todos'){
  const L=fatLinhas();const E=M.dados.estruturas;const p=periodoMes();
  const com=(+cfg().comissaoPct||0)/100,fre=(+cfg().fretePct||0)/100;
  const g=new Map();
  for(const l of L){if(l.data<p.de||l.data>p.ate||tipoCfop(l.cfop).t!=='Receita'||(cli!=='todos'&&l.destNome!==cli))continue;
    const o=g.get(l.cod)||{cod:l.cod,desc:l.desc,cli:new Set(),q:0,fat:0,icms:0,piscof:0,ipi:0,mp:0,emb:0,inj:0,horas:0,semE:false,semR:false};
    o.q+=l.q;o.fat+=l.total;o.icms+=l.icms;o.piscof+=l.pis+l.cofins;o.ipi+=l.ipi;
    const temE=!!E.arvore[l.cod];o.mp+=temE?l.q*custoPeca(l.cod,new Set(),ehVaeso(l.destNome)).v:0;o.emb+=l.total*EMB;
    const hp=horasPorPeca(l.cod);o.horas+=l.q*hp;o.inj+=l.q*hp*HORA_MAQ;if(!temE)o.semE=true;if(!hp)o.semR=true;o.cli.add(l.destNome);g.set(l.cod,o)}
  return [...g.values()].map(o=>{const imp=o.icms+o.piscof;const liq=o.fat-imp;const comV=o.fat*com,freV=o.fat*fre;const cv=o.mp+o.inj+o.emb+comV+freV;const mc=liq-cv;
    return {...o,imp,liq,com:comV,frete:freV,mc,mcp:liq?mc/liq:0,custoUnit:o.q?cv/o.q:0,mpUnit:o.q?o.mp/o.q:0,preco:o.q?o.fat/o.q:0,cliTxt:[...o.cli].join(', ')}});
}
/* MC e DRE: valores em reais sem centavos. Preço e custo por peça ficam com duas casas. */
const MC_COLS=[
  {k:'cod',l:'Código',fixa:1,cls:()=>'mono'},
  {k:'desc',l:'Descrição',fixa:1,cls:()=>'trunca',f:r=>`<span title="${esc(r.desc)}">${esc(r.desc)}</span>`},
  {k:'q',l:'Qtde',num:1,f:r=>n0(r.q)},
  {k:'qMes',l:'Qtd/mês',num:1,f:r=>n0(r.qMes)},
  {k:'custoUnit',l:'Custo unit.',num:1,f:r=>num(r.custoUnit,2)},
  {k:'preco',l:'Preço',num:1,f:r=>num(r.preco,2)},
  {k:'fat',l:'Faturamento',num:1,f:r=>n0(r.fat)},
  {k:'fatMes',l:'Fat/mês',num:1,f:r=>n0(r.fatMes)},
  {k:'cliTxt',l:'Clientes',oculta:1,f:r=>`<span class="small">${esc(r.cliTxt)}</span>`},
  {k:'icms',l:'ICMS',num:1,oculta:1,f:r=>n0(r.icms)},
  {k:'piscof',l:'PIS/COFINS',num:1,oculta:1,f:r=>n0(r.piscof)},
  {k:'liq',l:'Receita líquida',num:1,oculta:1,f:r=>n0(r.liq)},
  {k:'mpUnit',l:'MP unit.',num:1,oculta:1,f:r=>num(r.mpUnit,2)},
  {k:'mp',l:'Matéria-prima',num:1,oculta:1,f:r=>n0(r.mp)+(r.semE?' <span class="pill p-warn" title="Sem estrutura: custo MP zerado">sem estrutura</span>':'')},
  {k:'inj',l:'Injeção',num:1,oculta:1,f:r=>n0(r.inj)+(r.semR?' <span class="pill p-warn" title="Sem roteiro de injeção">sem roteiro</span>':'')},
  {k:'horas',l:'Horas máquina',num:1,oculta:1,f:r=>n0(r.horas)},
  {k:'emb',l:'Embalagem',num:1,oculta:1,f:r=>n0(r.emb)},
  {k:'com',l:'Comissão',num:1,oculta:1,f:r=>n0(r.com)},
  {k:'mc',l:'MC R$',num:1,cls:()=>'destaque',f:r=>`<b class="${r.mc<0?'txt-stop':''}">${n0(r.mc)}</b>`},
  {k:'mcp',l:'MC %',num:1,cls:()=>'destaque',f:r=>`<b>${pct(r.mcp)}</b>`,csv:r=>(r.mcp*100).toFixed(1).replace('.',',')}];
function renderMC(){
  const box=$('v-mc');
  if(!fatLinhas()||!M.dados.estruturas||!rotLinhas()){box.innerHTML=esperando('Carregando faturamento, estruturas e roteiro…');Promise.all([carregar('faturamento'),carregar('estruturas'),carregar('roteiro')]).then(renderMC).catch(()=>box.innerHTML=esperando('Não foi possível carregar os dados.'));return}
  const q=ui('b_mc','');const vis=ui('mc_cols',()=>new Set(MC_COLS.filter(c=>!c.oculta).map(c=>c.k)));for(const k of ['cod','desc'])vis.add(k);if(!M.ui.mc_cols_v2){vis.add('qMes');vis.add('fatMes');M.ui.mc_cols_v2=1}
  const clientes=[...new Set(fatLinhas().filter(l=>tipoCfop(l.cfop).t==='Receita').map(l=>l.destNome))].sort(COLL.compare);let cli=ui('mc_cli','todos');if(cli!=='todos'&&!clientes.includes(cli))cli=M.ui.mc_cli='todos';
  const pm=periodoMes(),nMes=pm.v==='ano'?Math.max(1,pm.meses.filter(m=>m.startsWith(String(ano))).length):1;
  const todas=mcLinhas(cli).map(r=>({...r,qMes:r.q/nMes,fatMes:r.fat/nMes}));const R=todas.filter(r=>casa(`${r.cod} ${r.desc} ${r.cliTxt}`,q));
  const fat=todas.reduce((a,r)=>a+r.fat,0),liq=todas.reduce((a,r)=>a+r.liq,0),mc=todas.reduce((a,r)=>a+r.mc,0);
  const ocultas=MC_COLS.filter(c=>!vis.has(c.k)).length;
  M._mcExport=()=>({cols:MC_COLS.filter(c=>vis.has(c.k)),R});
  let h=`<div class="fech-topo">${seletorPeriodo()}</div>
  <div class="cards3">${cardK('Faturamento',brl0(fat),'','fat')}${cardK('MC R$',brl0(mc),'','mc')}${cardK('MC %',pct(liq?mc/liq:0),'','pct')}</div>
  <div class="tools barra"><label class="busca"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg><input type="search" id="mb_mc" data-mb="mc" placeholder="Buscar produto ou cliente…" value="${esc(q)}" aria-label="Buscar produto ou cliente"></label>
  <label class="per-sel cli-sel"><span>Cliente</span><select data-mf="mc_cli" aria-label="Cliente">${[['todos','Todos os clientes'],...PRINCIPAIS.map(([k,l])=>[clientes.find(c=>c.includes(k))||'',`★ ${l}`]).filter(x=>x[0]),...clientes.map(c=>[c,c])].map(([k,l])=>`<option value="${esc(k)}" ${cli===k?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
  <span class="cresce"></span><button type="button" class="bt" id="mcExport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14"/></svg>Exportar Excel</button>
  <details class="colsel"><summary>Colunas <span class="small muted">${ocultas} oculta${ocultas===1?'':'s'}</span></summary><div class="colsel-menu">${MC_COLS.filter(c=>!c.fixa).map(c=>`<label><input type="checkbox" data-mccol="${c.k}" ${vis.has(c.k)?'checked':''}> ${esc(c.l)}</label>`).join('')}</div></details></div>`;
  h+=tabela('mc',MC_COLS.filter(c=>vis.has(c.k)),R,{ordem:'mcp',desc:true,cls:'compacto fech'});
  h+=`<p class="small muted">Só CFOP de receita (venda e industrialização). Faturamento = valor dos produtos. Impostos = ICMS + PIS + COFINS do XML. MC % = MC ÷ receita líquida. Qtd/mês e Fat/mês = média por mês do período. Valores em reais sem centavos. Custo unit. = matéria-prima da estrutura + injeção (horas do roteiro × R$ 70) + embalagem (5%) + comissão e frete (% definidos no DRE), por peça.</p>`;
  box.innerHTML=h;
}
/* DRE geral no formato do fechamento. Linhas automáticas vêm do faturamento e da MC. */
function renderDRE(){
  const box=$('v-dre');
  if(!fatLinhas()||!M.dados.estruturas||!rotLinhas()){box.innerHTML=esperando('Carregando os dados…');Promise.all([carregar('faturamento'),carregar('estruturas'),carregar('roteiro')]).then(renderDRE).catch(()=>box.innerHTML=esperando('Não foi possível carregar os dados.'));return}
  const R=mcLinhas();const s=k=>R.reduce((a,r)=>a+r[k],0);const p=periodoMes();const chave=p.v;const man=M.dreValores[chave]||{};const mv=k=>-Math.abs(+man[k]||0);
  const fat=s('fat'),icms=s('icms'),pc=s('piscof'),liq=fat-icms-pc,mp=s('mp'),inj=s('inj'),emb=s('emb'),com=s('com'),fre=s('frete'),mc=liq-mp-inj-emb-com-fre;
  const cf=mv('cf'),lb=mc+cf,adm=mv('dadm'),comr=mv('dcom'),pes=mv('dpes'),ebitda=lb+adm+comr+pes,dep=mv('dep'),fin=+man.rfin||0,lair=ebitda+dep+fin,ir=mv('ir'),ll=lair+ir;
  const ic='<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="12" height="16" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg></span>';
  const P=v=>fat?pct(v/fat).replace('-','−'):'–';
  const L=(t,v,o={})=>`<tr class="${o.cl||''}"><td class="${o.sub?'sub':''}">${o.icon?ic:''}${t}</td><td class="num">${o.input||brl0(v)}</td><td class="num muted">${P(v)}</td></tr>`;
  const inp=k=>`<input class="custo dre-in" type="text" inputmode="decimal" data-dre="${k}" data-dch="${chave}" value="${man[k]!==undefined&&man[k]!==''?String(man[k]).replace('.',','):''}" placeholder="a validar">`;
  const pin=k=>`<span class="pct-in"><input class="custo" type="text" inputmode="decimal" data-cfg="${k}" value="${cfg()[k]!==undefined&&cfg()[k]!==''?String(cfg()[k]).replace('.',','):''}" placeholder="0"> %</span>`;
  let h=`<div class="fech-topo">${seletorPeriodo()}</div><div class="dre-card"><table class="dre2"><thead><tr><th>DRE</th><th class="num">Valor</th><th class="num">% Fat.</th></tr></thead><tbody>`+
    L('Faturamento bruto',fat,{cl:'forte'})+L('(−) Impostos',-(icms+pc))+L('ICMS',-icms,{sub:1,icon:1})+L('PIS/COFINS',-pc,{sub:1,icon:1})+
    L('= Receita líquida',liq,{cl:'forte'})+L('(−) Matéria-prima',-mp,{icon:1})+L('(−) Injeção',-inj,{icon:1})+L('(−) Embalagem',-emb)+
    `<tr><td>${ic}(−) Comissão ${pin('comissaoPct')}</td><td class="num">${brl0(-com)}</td><td class="num muted">${P(-com)}</td></tr>`+
    `<tr><td>${ic}(−) Frete ${pin('fretePct')}</td><td class="num">${brl0(-fre)}</td><td class="num muted">${P(-fre)}</td></tr>`+
    L('= Margem de contribuição',mc,{cl:'total'})+
    `<tr class="sep"><td colspan="3">Despesas e resultado (preencher e validar)</td></tr>`+
    L('(−) Custos fixos de produção',cf,{input:inp('cf')})+L('= Lucro bruto',lb,{cl:'forte'})+L('(−) Despesas administrativas',adm,{input:inp('dadm')})+L('(−) Despesas comerciais',comr,{input:inp('dcom')})+L('(−) Despesas com pessoal',pes,{input:inp('dpes')})+
    L('= EBITDA',ebitda,{cl:'forte'})+L('(−) Depreciação e amortização',dep,{input:inp('dep')})+L('(+/−) Resultado financeiro',fin,{input:inp('rfin')})+L('= Lucro antes do IR e CSLL',lair,{cl:'forte'})+L('(−) IR e CSLL',ir,{input:inp('ir')})+L('= Lucro líquido',ll,{cl:'total'})+
    `</tbody></table></div><p class="small muted">Comissão e frete em % do faturamento valem para todos os períodos e entram na MC. As despesas abaixo da margem ficam salvas para o período escolhido: digite o valor positivo. No resultado financeiro, use negativo para despesa.</p>`;
  box.innerHTML=h;
}

/* Planilha (CSV que abre no Excel): na página publicada o download passa pela confirmação do Claude. */
async function baixaCsv(nome,texto){
  let dl=null;try{dl=await window.claude?.use?.('downloads')}catch{}
  if(dl){try{await dl.save({filename:nome,data:texto});toast('Planilha salva.')}catch(e){const c=e?.code;if(c==='declined')return;toast(c==='rate_limited'?'Já existe um download aguardando confirmação.':'Não foi possível salvar a planilha aqui.')}return}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([texto],{type:'text/csv;charset=utf-8'}));a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);toast('Planilha gerada.')}
/* Exporta a MC como planilha (CSV com ponto e vírgula, abre no Excel). */
function exportaMC(){const x=M._mcExport&&M._mcExport();if(!x)return;
  const lin=[x.cols.map(c=>c.l).join(';'),...x.R.map(r=>x.cols.map(c=>{const v=c.csv?c.csv(r):r[c.k];return typeof v==='number'?String(Math.round(v*100)/100).replace('.',','):'"'+String(v??'').replace(/"/g,'""')+'"'}).join(';'))];
  baixaCsv('margem-contribuicao-'+ui('fech_per','ano')+(ui('mc_cli','todos')!=='todos'?'-'+ui('mc_cli','todos').split(' ')[0].toLowerCase():'')+'.csv',String.fromCharCode(65279)+lin.join(String.fromCharCode(13,10)))}

/* ---------- Polenta: novidades da aba aberta (pedido do Chai, 26/11/2026) ---------- */
/* Quando chamado, o Polenta conta o que aconteceu por último na tela aberta, em tom animado. Cada novidade: {t (texto), mais (lista)}.
   Só lê o que a tela já tem; o que ainda não carregou fica para a próxima vez que ele for chamado. */
const quemFoi=id=>{const s=String(id||'');const n=(M.pessoas||{})[s.toLowerCase()]?.nome;if(n)return n.split(/\s+/)[0];const p=s.split('@')[0].split(/[._-]/)[0];return p?p[0].toUpperCase()+p.slice(1):'Alguém'};
function quandoFoi(d,hoje){if(d===hoje)return 'hoje';const o=new Date(hoje+'T12:00:00Z');o.setUTCDate(o.getUTCDate()-1);if(d===o.toISOString().slice(0,10))return 'ontem';return 'em '+dt(d)}
const plN=(n,a,b)=>n.toLocaleString('pt-BR')+' '+(n===1?a:b);
function novApontamentos(hoje){
  const L=[];for(const p of Object.values(M.vxOps||{}))for(const it of p.itens||[]){const x=it.produzido;if(!x?.em||!+x.qtd)continue;L.push({dia:diaSP(x.em),por:x.por||'',sku:it.sku||'',desc:it.descricao||'',q:+x.qtd,oc:vxNumero(p)})}
  if(!L.length)return [];const dia=L.reduce((m,x)=>x.dia>m?x.dia:m,''),D=L.filter(x=>x.dia===dia),g=new Map();
  for(const x of D){const k=x.por||'?';(g.get(k)||g.set(k,[]).get(k)).push(x)}
  return [...g.entries()].sort((a,b)=>b[1].length-a[1].length).map(([por,l])=>({t:`Sabia que ${por==='?'?'alguém':quemFoi(por)} apontou ${plN(l.length,'produto','produtos')} ${quandoFoi(dia,hoje)}? Foram ${n0(l.reduce((a,x)=>a+x.q,0))} peças!`,
    pergunta:'Quer saber quais são?',mais:l.map(x=>`${x.sku} · ${x.desc} · ${n0(x.q)} pç (${x.oc})`)}));
}
function novPcp(hoje){
  const out=novApontamentos(hoje),O=vxOrdens().filter(o=>o.status==='aberta'),at=O.filter(o=>o.prevista&&o.prevista<hoje);
  if(at.length)out.push({t:`Olha só: ${plN(at.length,'ordem está atrasada','ordens estão atrasadas')} na Vaeso. Bora dar um gás?`,pergunta:'Quer ver quais?',mais:at.map(o=>`${o.numero} · prevista ${dt(o.prevista)} · ${n0(o.feito)} de ${n0(o.ped)} pç`)});
  const prox=O.filter(o=>o.prevista&&o.prevista>=hoje).sort((a,b)=>a.prevista.localeCompare(b.prevista))[0];
  if(prox)out.push({t:`A próxima entrega é a ${prox.numero}, prevista para ${quandoFoi(prox.prevista,hoje).replace(/^em /,'')}. Já tem ${Math.round(prox.pct)}% produzido!`});
  if(M.movPronto&&M.prtPronto){const p=apontamentosPks(M.vxOps,M.estMov,diaSP).filter(a=>!(M.prtApont||{})[a.id]);
    if(p.length)out.push({t:`Psiu! Tem ${plN(p.length,'apontamento esperando','apontamentos esperando')} para lançar no Protheus.`,pergunta:'Quer ver a lista?',mais:p.slice(0,12).map(a=>`${a.op||'sem OP'} · ${a.sku} · ${n0(a.q)} pç`)})}
  return out;
}
function novFaturamento(hoje){
  const L=fatLinhas();if(!L){carregar('faturamento').then(()=>{if(typeof renderPolenta==='function')renderPolenta()}).catch(()=>{});return []}
  const R=L.filter(l=>tipoCfop(l.cfop).t==='Receita');if(!R.length)return [];
  const dia=R.reduce((m,l)=>l.data>m?l.data:m,''),D=R.filter(l=>l.data===dia),g=new Map();
  for(const l of D){const o=g.get(l.chave)||{n:+l.nota||l.nota,c:l.destNome,v:0};o.v+=l.total;g.set(l.chave,o)}
  const N=[...g.values()].sort((a,b)=>b.v-a.v),tot=N.reduce((a,n)=>a+n.v,0),mes=dia.slice(0,7),fm=R.filter(l=>l.data.startsWith(mes)).reduce((a,l)=>a+l.total,0);
  return [{t:`${N.length===1?'Saiu':'Saíram'} ${plN(N.length,'nota','notas')} ${quandoFoi(dia,hoje)}, somando ${brl0(tot)}! A maior foi para ${nomeCurtoCli(N[0].c)}.`,pergunta:'Quer saber quais foram?',mais:N.map(n=>`NF ${n.n} · ${nomeCurtoCli(n.c)} · ${brl0(n.v)}`)},
    {t:`No mês, o faturamento já está em ${brl0(fm)}. Vamos que vamos!`}];
}
const nomeCurtoCli=s=>String(s||'').split(/\s+/).slice(0,2).join(' ');
function novEstoque(hoje){
  if(!fatLinhas()||!M.vxPronto||!M.movPronto)return [];
  const T=estoquePks(fatLinhas(),M.vxOps,M.estMov,ESTOQUE_ZERO,c=>tipoCfop(c).t==='Receita',ehVaeso,diaSP),V=T.flatMap(r=>r.mov),out=[];
  if(V.length){const dia=V.reduce((m,x)=>x.data>m?x.data:m,''),D=V.filter(x=>x.data===dia),e=D.filter(x=>x.q>0),s=D.filter(x=>x.q<0);
    out.push({t:`${quandoFoi(dia,hoje)[0].toUpperCase()+quandoFoi(dia,hoje).slice(1)} o estoque da Vaeso teve ${plN(e.length,'entrada','entradas')} e ${plN(s.length,'saída','saídas')}!`,pergunta:'Quer ver as movimentações?',mais:D.map(x=>`${x.q>0?'+':'−'}${n0(Math.abs(x.q))} ${x.cod} · ${x.doc}`)})}
  const neg=T.filter(r=>r.saldo<0);if(neg.length)out.push({t:`Atenção: ${plN(neg.length,'produto está','produtos estão')} com saldo negativo. Saiu na nota mais do que foi apontado.`,pergunta:'Quer saber quais?',mais:neg.map(r=>`${r.cod} · ${n0(r.saldo)}`)});
  const pos=T.filter(r=>r.saldo>0);if(pos.length)out.push({t:`Tem ${plN(pos.length,'produto','produtos')} com saldo na PKS esperando a nota para a Vaeso.`,pergunta:'Quer ver quais?',mais:pos.sort((a,b)=>b.saldo-a.saldo).map(r=>`${r.cod} · ${n0(r.saldo)} pç`)});
  return out;
}
function novCusto(hoje){
  const E=M.dados.entradas;if(!E){carregar('entradas').then(()=>{if(typeof renderPolenta==='function')renderPolenta()}).catch(()=>{});return []}
  const it=comprasItens();if(!it.length)return [];const dia=it.reduce((m,x)=>x.data>m?x.data:m,''),D=it.filter(x=>x.data===dia);
  return [{t:`${new Set(D.map(x=>x.doc+'|'+x.forn)).size===1?'Chegou':'Chegaram'} ${plN(new Set(D.map(x=>x.doc+'|'+x.forn)).size,'nota de compra','notas de compra')} ${quandoFoi(dia,hoje)}, com ${plN(new Set(D.map(x=>x.key)).size,'material','materiais')}!`,pergunta:'Quer saber quais?',mais:D.map(x=>`${x.desc} · ${nomeCurtoCli(x.forn)} · R$ ${brl(x.custo)}/${String(x.un||'un').toLowerCase()}`)}];
}
M.novidades=tab=>{
  const hoje=diaSP(Date.now()),f={pcpvaeso:novPcp,estoque:novEstoque,estmov:novEstoque,faturamento:novFaturamento,fpvenda:novFaturamento,custonf:novCusto,nfe:novCusto}[tab];
  try{if(f)return f(hoje);if(tab==='home')return [...novApontamentos(hoje).slice(0,1),...novFaturamento(hoje).slice(0,1),...novEstoque(hoje).slice(0,1)]}catch(e){console.error(e)}
  return [];
};
M.carregarPessoas=db=>db.collection('pessoas').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id.toLowerCase()]=d.data());M.pessoas=o},()=>{});

/* ---------- eventos ---------- */
/* ---------- PCP › Programação (pedido do Chai, 04/12/2026, modelo da Programação do Gestão Vaeso) ----------
   Um produto por linha (produtos com estrutura na PKS), cliente Vaeso por padrão. A quantidade digitada calcula matéria-prima
   (kg, pela estrutura, com perda) e horas de máquina (roteiro: peças/hora de cada peça injetada; injetora pela descrição da operação).
   As quantidades ficam só na tela (M.ui) e zeram ao sair. A aba Necessidades produção junta o que foi programado e pode salvar
   em pcp_prog/<id> {em, por, nome, itens, mp, inj, linhas, kg, h}. Tipo de matéria-prima (colunas do consumo): pcp_mptipo/<código da MP> {tipo},
   com padrão pela descrição. */
const PRG_TIPOS=['HOMO','RANDOM','PP','PP RECICLADO','PS','SAN','ABS','PC','PE','PA','POM','PBT','PMMA','TPE','MASTER','OUTROS'];
function prgTipoPadrao(d){d=String(d||'').toUpperCase();
  if(/^MB\b|\bMASTER\b/.test(d))return 'MASTER';if(/RANDOM/.test(d))return 'RANDOM';if(/HOMO/.test(d))return 'HOMO';
  if(/RECICLAD/.test(d)&&/POLIPROP|\bPP\b/.test(d))return 'PP RECICLADO';if(/POLIPROP|\bPP\b/.test(d))return 'PP';
  if(/\bSAN\b/.test(d))return 'SAN';if(/POLIESTIRENO|\bPS\b|\bGPPS\b|\bHIPS\b/.test(d))return 'PS';if(/\bABS\b/.test(d))return 'ABS';
  if(/\bPC\b|POLICARB|MAKROLON/.test(d))return 'PC';if(/PEBD|PEAD|POLIETILENO|\bPE\b/.test(d))return 'PE';if(/\bPA6|\bPA66|\bPA\b|NYLON|TECHNYL/.test(d))return 'PA';
  if(/\bPOM\b|POLIACETAL|CELCON/.test(d))return 'POM';if(/\bPBT\b/.test(d))return 'PBT';if(/PMMA|ACRIL/.test(d))return 'PMMA';if(/\bTPE\b|\bTPU\b|FORTIPRENE|SHORE/.test(d))return 'TPE';return 'OUTROS'}
const prgTipo=c=>(M.prgTipos||{})[c]?.tipo||prgTipoPadrao(descDe(c));
const PRG_CLI=[['vaeso','Vaeso'],['docol','Docol'],['alliage','Alliage'],['outros','Outros clientes'],['todos','Todos']];
function prgProdutos(){if(M._prgP)return M._prgP;const E=M.dados.estruturas;
  return M._prgP=Object.entries(E.produtos).filter(([c])=>E.arvore[c]).map(([cod,p])=>{const cl=(p.clientes||[]).join(' ').toUpperCase();
    const g=/VAESO/.test(cl)?'vaeso':/DOCOL/.test(cl)?'docol':/ALLIAGE/.test(cl)?'alliage':'outros';
    return {cod,desc:p.desc||descDe(cod),g,tipo:(String(cod).match(/^[A-Z]+/i)||[''])[0].toUpperCase()}}).sort(fpvOrdem)}
/* Matéria-prima: unidade KG no cadastro; sem unidade cadastrada, os códigos 701 (resinas e masters). */
const prgEhMp=l=>{const u=umDe(l.mp)||umDe(l.c);return u?u==='KG':/^701/.test(String(l.mp))};
/* Cálculo por peça do produto: matéria-prima em kg (folhas KG da estrutura) e horas de cada peça injetada. */
function prgCalc(cod){M._prg=M._prg||{};if(M._prg[cod])return M._prg[cod];
  const f=ficha(cod,false),mps=[],E=M.dados.estruturas,mpOv=(M.form[cod]||{}).mp||{};
  /* cada MP fica com a peça que a usa diretamente (a sobretampa dentro do conjunto da tampa tem a dela), com a perda */
  const anda=(c,mult,vis)=>{for(const [x,q,pr] of E.arvore[c]||[]){const qq=q*(1+(pr||0)/100)*mult;
    if(E.arvore[x]&&!vis.has(x)){const nv=new Set(vis);nv.add(x);anda(x,qq,nv)}
    else{const mp=mpOv[c+'>'+x]||x;if(prgEhMp({mp,c:x}))mps.push({item:descDe(c),peca:c,cod:mp,desc:descDe(mp),kg:qq,pai:c,comp:x,fat:q>0?qq/q:0})}}};
  anda(cod,1,new Set([cod]));
  const inj=formacao(cod,false).inj.filter(r=>r.injeta).map(r=>({peca:r.peca,desc:r.desc,mult:r.mult,molde:r.molde||'',inj:procDe(r.peca)?.inj||'',cav:r.cav,ciclo:r.ciclo,ph:r.ph,h:r.h}));
  return M._prg[cod]={mps,inj,pcsCx:f.pcsCx,pcsPallet:f.pcsPallet,hPc:inj.reduce((a,r)=>a+r.h,0)}}
const prgQ=()=>ui('prg_q',()=>({}));
/* Fora de linha (Cadastros › Produtos) não aparece na Programação (pedido do Chai, 04/12/2026) */
const prgAtivos=()=>prgProdutos().filter(p=>linhaProd(p.cod)!=='fora');
const prgNum=s=>{const v=+String(s||'').replace(/\s/g,'').replace(/\./g,'').replace(',','.');return isFinite(v)&&v>0?Math.round(v):0};
const n1=v=>(+v||0).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
/* Necessidades de uma lista de itens {cod,desc,q}. */
function prgNecessidades(itens){
  const mp=new Map(),inj=new Map(),linhas=[];let kg=0,h=0;
  for(const it of itens){const c=prgCalc(it.cod);
    for(const m of c.mps){const o=mp.get(m.cod)||{cod:m.cod,desc:m.desc,tipo:prgTipo(m.cod),kg:0};o.kg+=m.kg*it.q;kg+=m.kg*it.q;mp.set(m.cod,o)}
    for(const r of c.inj){const hh=r.h*it.q,k=r.inj||'Sem injetora';const o=inj.get(k)||{inj:k,h:0,pecas:0};o.h+=hh;o.pecas+=r.mult*it.q;inj.set(k,o);h+=hh;
      linhas.push({cod:it.cod,peca:r.peca,pdesc:r.desc,molde:r.molde,inj:r.inj,q:r.mult*it.q,ph:r.ph,h:hh})}}
  const ordT=t=>{const i=PRG_TIPOS.indexOf(t);return i<0?99:i};
  return {itens:itens.map(i=>({cod:i.cod,desc:i.desc,q:i.q})),mp:[...mp.values()].sort((a,b)=>ordT(a.tipo)-ordT(b.tipo)||b.kg-a.kg),inj:[...inj.values()].sort((a,b)=>COLL.compare(a.inj,b.inj)),linhas,kg,h}}
function prgItensAtuais(){const Q=prgQ(),P=new Map(prgAtivos().map(p=>[p.cod,p]));
  return Object.entries(Q).filter(([c,q])=>q>0&&P.has(c)).map(([c,q])=>({cod:c,desc:P.get(c).desc,q})).sort((a,b)=>fpvOrdem(a,b))}
function renderPcpProg(){
  const box=$('v-pcpprog');
  if(!M.dados.estruturas||!rotLinhas()){box.innerHTML=esperando('Carregando estruturas e roteiro…');Promise.all([carregar('estruturas'),carregar('roteiro')]).then(renderPcpProg).catch(()=>box.innerHTML=esperando('Não foi possível carregar estruturas e roteiro.'));return}
  const tela=ui('prg_tela','prog'),atuais=prgItensAtuais();
  const nav=`<nav class="nfa-tabs vx-telas" aria-label="Telas da programação">${[['prog','Programação'],['nec','Necessidades produção']].map(([k,l])=>`<button data-uiset="prg_tela" data-v="${k}" aria-pressed="${tela===k}">${l}${k==='nec'&&atuais.length?` <span class="vx-romn" title="Itens programados">${atuais.length}</span>`:''}</button>`).join('')}</nav>`;
  M._prgModal='';box.innerHTML=nav+(tela==='nec'?prgTelaNec(atuais):prgTelaProg(atuais));
  /* a janela do cálculo fica no body: dentro da tela, um ancestral com transform prende o position:fixed */
  let mb=$('prgModalBox');if(!mb){mb=document.createElement('div');mb.id='prgModalBox';document.body.appendChild(mb)}mb.innerHTML=M._prgModal||'';
  const md=mb.querySelector('.prg-modal');if(md&&!md.contains(document.activeElement))md.querySelector('.prg-modal-x')?.focus();
}
function prgTelaProg(atuais){
  const Q=prgQ(),cli=ui('prg_cli','vaeso'),vis=ui('prg_vis','todos'),q=ui('b_prg',''),ab=ui('prg_ab','');
  const P=prgAtivos().filter(p=>cli==='todos'||p.g===cli),progr=P.filter(p=>Q[p.cod]>0);
  const L=(vis==='prog'?progr:P).filter(p=>casa(`${p.cod} ${p.tipo} ${p.desc}`,q));
  const nec=prgNecessidades(atuais);
  /* Colunas de consumo: tipos de MP usados pelos produtos do cliente escolhido. */
  const usados=new Set();for(const p of P)for(const m of prgCalc(p.cod).mps)usados.add(prgTipo(m.cod));
  const tipos=PRG_TIPOS.filter(t=>usados.has(t));
  const vz='<span class="muted">–</span>';
  let h=`<div class="cards3">${cardK('Itens programados',n0(atuais.length),atuais.length?n0(atuais.reduce((a,i)=>a+i.q,0))+' peças':'nenhuma quantidade','ord')}${cardK('Matéria-prima',num(nec.kg)+' <small>kg</small>','pela estrutura','pecas')}${cardK('Horas máquina',n1(nec.h)+' <small>h</small>','pelo roteiro','alerta')}</div>`;
  h+=`<div class="tools filtros prg-filtros"><label class="campo"><span>Cliente</span><select data-prgcli>${PRG_CLI.map(([k,l])=>`<option value="${k}"${cli===k?' selected':''}>${l}</option>`).join('')}</select></label>
    <div class="seg" role="group" aria-label="Mostrar">${[['todos','Todos',P.length],['prog','Programados',progr.length]].map(([k,l,n])=>`<button type="button" data-uiset="prg_vis" data-v="${k}" aria-pressed="${vis===k}">${l} <span class="small">${n}</span></button>`).join('')}</div>
    ${buscaUI('prg','SKU, tipo ou descrição')}
    <div class="prg-bts"><button type="button" class="bt" data-prg="limpar" ${atuais.length?'':'disabled'}>Limpar</button><button type="button" class="bt" data-prg="csv">Baixar Excel</button><button type="button" class="bt bt-red" data-uiset="prg_tela" data-v="nec" ${atuais.length?'':'disabled'}>Ver necessidades</button></div></div>`;
  if(!L.length)return h+esperando(vis==='prog'?'Nenhum item programado. Digite a quantidade na lista Todos.':'Nenhum produto com esse filtro.');
  /* Visual da Programação do Gestão Vaeso (pedido do Chai, 04/12/2026), nas cores da PKS: SKU, Descrição e Quantidade ordenam pelo cabeçalho. */
  const ord=ui('prg_ord','sku'),dir=ui('prg_dir','asc'),sg=dir==='asc'?1:-1;
  const Lo=[...L].sort((a,b)=>sg*(ord==='desc'?COLL.compare(a.desc,b.desc):ord==='qtd'?((+Q[a.cod]||0)-(+Q[b.cod]||0))||fpvOrdem(a,b):fpvOrdem(a,b)));
  const thO=(k,l,cls='')=>`<th rowspan="2" class="prg-ord ${cls}" data-prgord="${k}" aria-sort="${ord===k?(dir==='asc'?'ascending':'descending'):'none'}">${l}${ord===k?(dir==='asc'?' ▲':' ▼'):''}</th>`;
  h+=`<section class="nfa-painel prg-painel"><div class="scroll"><table class="prg-tab"><thead><tr><th rowspan="2">Tipo</th>${thO('sku','SKU')}${thO('desc','Descrição')}${thO('qtd','Quantidade','num')}<th rowspan="2" class="num prg-quebra">% Pallet</th>${tipos.length?`<th colspan="${tipos.length}" class="prg-mpcab">Consumo MP (kg)</th>`:''}<th rowspan="2" class="num prg-quebra">Horas máquina</th><th rowspan="2"></th></tr><tr>${tipos.map(t=>`<th class="num prg-mp">${esc(t)}</th>`).join('')}</tr></thead><tbody>${Lo.map(p=>{
    const c=prgCalc(p.cod),qq=+Q[p.cod]||0,porT={};for(const m of c.mps){const t=prgTipo(m.cod);porT[t]=(porT[t]||0)+m.kg*qq}
    const aviso=!c.mps.length?' <span class="pill p-warn" title="Estrutura sem matéria-prima em kg">sem MP</span>':!c.inj.length?' <span class="pill p-warn" title="Sem roteiro de injeção">sem roteiro</span>':'';
    return `<tr class="${qq>0?'prg-on':''}"><td class="prg-tipo">${esc(p.tipo||'–')}</td><td class="prg-sku">${esc(p.cod)}</td><td class="prg-desc"><span title="${esc(p.desc)}">${esc(p.desc)}</span>${aviso}</td>
      <td class="num"><input class="prg-q" id="prgq_${esc(p.cod)}" data-prgq="${esc(p.cod)}" inputmode="numeric" autocomplete="off" value="${qq?n0(qq):''}" placeholder="0" aria-label="Quantidade de ${esc(p.cod)}"></td>
      <td class="num">${c.pcsPallet?n1(qq/c.pcsPallet*100):vz}</td>${tipos.map(t=>`<td class="num prg-mp">${qq&&porT[t]?num(porT[t]):vz}</td>`).join('')}<td class="num">${c.hPc?n1(c.hPc*qq):vz}</td>
      <td class="prg-acao"><button type="button" class="prg-ver" data-uiset="prg_ab" data-v="${esc(p.cod)}">ver cálculo</button></td></tr>`}).join('')}</tbody></table></div></section>`;
  M._prgModal='';if(ab){const p=prgAtivos().find(x=>x.cod===ab);if(p)M._prgModal=prgModal(p,+Q[p.cod]||0)}
  return h}
/* Janela do cálculo (como a do Gestão Vaeso): uma linha por peça com a MP dela, peso, consumo, R$/kg, custo e injeção; masters juntos no fim. */
function prgModal(p,qq){const c=prgCalc(p.cod),qn=qq||1,f2=v=>v==null?'—':num(v),RS=v=>v==null?'—':'R$ '+brl(v);
  const kgV=cod=>{const k=custoComp(cod);return k?k.v:null};
  const ehMaster=m=>prgTipo(m.cod)==='MASTER';
  const pecas=[];const pz=k=>{let o=pecas.find(x=>x.peca===k);if(!o){o={peca:k,mps:[],inj:c.inj.find(r=>String(r.peca)===String(k))||null};pecas.push(o)}return o};
  for(const m of c.mps)if(!ehMaster(m))pz(m.peca).mps.push(m);
  for(const r of c.inj)pz(r.peca);
  const mast=new Map();for(const m of c.mps)if(ehMaster(m)){const o=mast.get(m.cod)||{...m,kg:0,n:0};o.kg+=m.kg;o.n++;mast.set(m.cod,o)}
  /* peso, cavidades e ciclo editáveis: gravam no cadastro (estr_peso, estr_proc) e no histórico (estr_mov) */
  const ed=(tipo,v,attrs,rot,casas)=>`<input class="prg-ed" data-prged="${tipo}" ${attrs} data-antes="${v==null?'':v}" value="${v==null?'':num(v,casas)}" inputmode="decimal" autocomplete="off" aria-label="${esc(rot)}">`;
  const linhas=[];let tot=0,totH=0;
  const lin=(comp,m,inj,primeira)=>{const g=m?m.kg*1000:null,cons=m?m.kg*qn:null,rk=m?kgV(m.cod):null,cu=cons!=null&&rk!=null?cons*rk:null;if(cu)tot+=cu;
    const hh=inj&&primeira?inj.h*qn:null;if(hh)totH+=hh;
    const gEd=m&&m.fat>0&&!(m.n>1)?ed('peso',g==null?null:Math.round(g*100)/100,`data-pai="${esc(m.pai)}" data-comp="${esc(m.comp)}" data-fat="${m.fat}" data-peca="${esc(comp)}"`,'Peso em gramas de '+descDe(m.cod)+' em '+comp,2):f2(g);
    const pEd=(k,rot)=>inj&&primeira?ed(k,inj[k]!=null&&inj[k]!==''?+inj[k]:null,`data-peca="${esc(inj.peca)}"`,rot+' de '+comp,k==='cav'?0:2):'—';
    linhas.push(`<tr><td>${esc(comp)}</td><td>${m?esc(prgTipo(m.cod)):'—'}</td><td class="num">${gEd}</td><td class="num">${f2(cons)}</td><td class="num">${rk==null?'—':num(rk)}</td><td class="num">${RS(cu)}</td>
      <td class="num">${pEd('cav','Cavidades')}</td><td class="num">${pEd('ciclo','Ciclo em segundos')}</td><td class="num">${inj&&primeira&&inj.ph?n0(inj.ph):'—'}</td><td class="num">${hh!=null?n1(hh):'—'}</td></tr>`)};
  for(const o of pecas){const nome=String(o.peca)===String(p.cod)?descDe(p.cod):descDe(o.peca);
    if(!o.mps.length)lin(nome,null,o.inj,true);else o.mps.forEach((m,i)=>lin(nome,m,o.inj,i===0))}
  for(const m of mast.values())lin('Master',m,null,false);
  const sug=c.pcsCx&&qq?Math.ceil(qq/c.pcsCx)*c.pcsCx:null;
  return `<div class="prg-modal-fundo" data-prgfecha><div class="prg-modal" role="dialog" aria-modal="true" aria-labelledby="prgModalT">
    <button type="button" class="prg-modal-x" data-prgfecha aria-label="Fechar">×</button>
    <h2 id="prgModalT">Cálculo — ${esc(p.cod)} (${esc(p.desc)})</h2>
    <p class="prg-modal-res">Quantidade programada: <b>${n0(qq)}</b> · Sugerida (caixas completas): <b>${sug!=null?n0(sug):'—'}</b> · % Pallet: <b>${c.pcsPallet?n1(qq/c.pcsPallet*100):'—'}</b>${qq?'':' <span class="muted">· valores para 1 peça</span>'}</p>
    ${linhas.length?`<div class="prg-modal-tab"><table><thead><tr><th>Componente</th><th>MP</th><th class="num">Peso (g)</th><th class="num">Consumo (kg)</th><th class="num">R$/kg</th><th class="num">Custo</th><th class="num">Cavidades</th><th class="num">Ciclo (s)</th><th class="num">Peças/h</th><th class="num">Horas</th></tr></thead><tbody>${linhas.join('')}<tr class="prg-modal-tot"><td>Total</td><td></td><td></td><td></td><td></td><td class="num">R$ ${brl(tot)}</td><td></td><td></td><td></td><td class="num">${n1(totH)}</td></tr></tbody></table></div>`:'<p class="muted">A estrutura não tem matéria-prima nem roteiro de injeção.</p>'}
    ${!c.pcsCx?'<p class="small muted">Sem peças por caixa na estrutura ou na Formação de preço.</p>':''}
    ${linhas.length?'<p class="small muted prg-modal-nota">Peso, cavidades e ciclo alterados aqui mudam o cadastro (Estruturas) e ficam no Histórico da estrutura.</p>':''}</div></div>`}
const prgDec=s=>{let t=String(s??'').trim().replace(/\s/g,'');if(!t)return NaN;if(t.includes(','))t=t.replace(/\./g,'').replace(',','.');return +t};
async function prgEdita(t){const tipo=t.dataset.prged,v=prgDec(t.value),antes=t.dataset.antes===''?null:+t.dataset.antes;
  if(!(isFinite(v)&&v>0)){toast('Valor inválido: use um número maior que zero.');t.value=antes==null?'':num(antes);return}
  if(antes!=null&&Math.abs(v-antes)<1e-9)return;
  const em=new Date().toISOString(),por=S.nome||S.perfil||'',prod=ui('prg_ab','');let doc,id,mov;
  if(tipo==='peso'){const k=t.dataset.pai+'|'+t.dataset.comp,q=v/1000/(+t.dataset.fat||1);
    M.estrPeso={...(M.estrPeso||{}),[k]:{q,em,por}};doc='estr_peso';id=k;
    mov={campo:'Peso (g)',peca:t.dataset.pai,pecaDesc:descDe(t.dataset.pai),comp:t.dataset.comp,compDesc:descDe(t.dataset.comp)}}
  else{const pc=t.dataset.peca,o={...((M.estrProc||{})[pc]||{}),[tipo]:v,em,por};M.estrProc={...(M.estrProc||{}),[pc]:o};doc='estr_proc';id=pc;
    mov={campo:tipo==='cav'?'Cavidades':'Ciclo (s)',peca:pc,pecaDesc:descDe(pc),comp:'',compDesc:''}}
  mov={...mov,antes,depois:v,produto:prod,produtoDesc:prod?descDe(prod):'',origem:'Programação › ver cálculo',em,por};
  const mid=em.replace(/\D/g,'')+'-'+Math.random().toString(36).slice(2,7);M.estrMov={...(M.estrMov||{}),[mid]:mov};
  estrAplica();rerender();
  if(!S.db){toast('Sem conexão com a base. A alteração não foi salva.');return}
  try{await S.db.doc(doc+'/'+id).set(doc==='estr_peso'?M.estrPeso[id]:M.estrProc[id]);await S.db.doc('estr_mov/'+mid).set(mov);toast(mov.campo+' alterado. Cadastro e histórico atualizados.')}
  catch{toast('Não foi possível gravar a alteração. Tente de novo.')}}
document.addEventListener('change',e=>{const t=e.target;if(t.dataset?.prged)prgEdita(t)});
document.addEventListener('keydown',e=>{const t=e.target;if(e.key==='Enter'&&t.dataset?.prged){e.preventDefault();t.blur()}});
/* ---------- Estruturas › Histórico da estrutura: itens incluídos, trocados e excluídos, consumo, perda, peso, cavidades e ciclo ---------- */
function estrHistLinhas(){const q=ui('b_eh',''),campo=ui('eh_campo','todos');
  return Object.entries(M.estrMov||{}).map(([id,o])=>({id,...o})).filter(o=>(campo==='todos'||o.campo===campo)&&casa(`${o.peca} ${o.pecaDesc} ${o.comp} ${o.compDesc} ${o.por} ${o.produto} ${o.produtoDesc}`,q)).sort((a,b)=>String(b.em).localeCompare(String(a.em)))}
const ehData=v=>{const d=new Date(v);return isNaN(d)?'':d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})};
function renderEstrHist(){const box=$('v-estrhist');
  if(!M.estrMovPronto){box.innerHTML=esperando('Carregando as movimentações…');return}
  const todos=Object.values(M.estrMov||{}),L=estrHistLinhas(),ult=todos.map(o=>o.em).sort().pop();
  let h=`<div class="cards3">${cardK('Alterações',n0(todos.length),'itens, consumo, peso, cavidades e ciclo','ord')}${cardK('Peças alteradas',n0(new Set(todos.map(o=>o.peca)).size),'na estrutura e no roteiro','pecas')}${cardK('Última alteração',ult?ehData(ult).slice(0,10):'–',ult?'por '+esc((todos.find(o=>o.em===ult)||{}).por||''):'nenhuma ainda','ok')}</div>
  <div class="tools filtros">${selUI('eh_campo',[['todos','Todos'],...['Item incluído','Item trocado','Item excluído','Consumo','Perda (%)','Peso (g)','Cavidades','Ciclo (s)'].map(c=>[c,c])],'Campo')}${buscaUI('eh','Peça, componente, produto ou usuário')}<button type="button" class="bt" data-ehcsv ${L.length?'':'disabled'}>Baixar Excel</button></div>`;
  if(!L.length)return box.innerHTML=h+esperando(todos.length?'Nenhuma movimentação com esse filtro.':'Nenhuma alteração ainda. Itens e consumo se alteram em Estrutura do produto (Editar estrutura); peso, cavidades e ciclo também no "ver cálculo" da PCP › Programação.');
  const v=(x,c)=>x==null||x===''?'–':num(x,c==='Cavidades'?0:2),vt=(o,k)=>o[k+'Txt']!=null?(o[k+'Txt']?esc(o[k+'Txt']):'–'):v(o[k],o.campo);
  h+=`<section class="nfa-painel"><div class="scroll"><table class="eh-tab"><thead><tr><th>Data e hora</th><th>Usuário</th><th>Campo</th><th>Peça</th><th>Componente</th><th class="num">Antes</th><th class="num">Depois</th><th>Produto</th><th>Origem</th></tr></thead><tbody>${L.map(o=>`<tr>
    <td class="nowrap">${ehData(o.em)}</td><td>${esc(o.por||'–')}</td><td><span class="pill p-info">${esc(o.campo)}</span></td>
    <td><span class="mono">${esc(o.peca)}</span> <span class="small muted">${esc(o.pecaDesc||'')}</span></td><td>${o.comp?`<span class="mono">${esc(o.comp)}</span> <span class="small muted">${esc(o.compDesc||'')}</span>`:'<span class="muted">–</span>'}</td>
    <td class="num">${vt(o,'antes')}</td><td class="num"><b>${vt(o,'depois')}</b></td><td>${o.produto?`<span class="mono">${esc(o.produto)}</span>`:'–'}</td><td class="small">${esc(o.origem||'')}</td></tr>`).join('')}</tbody></table></div></section>`;
  box.innerHTML=h}
document.addEventListener('click',e=>{if(!e.target.closest?.('[data-ehcsv]'))return;
  const L=[['Data e hora','Usuário','Campo','Peça','Descrição da peça','Componente','Descrição do componente','Antes','Depois','Produto','Origem'].map(prgCsvV).join(';')];
  for(const o of estrHistLinhas())L.push([ehData(o.em),o.por||'',o.campo,o.peca,o.pecaDesc||'',o.comp||'',o.compDesc||'',o.antesTxt??o.antes??'',o.depoisTxt??o.depois??'',o.produto||'',o.origem||''].map(prgCsvV).join(';'));
  baixaCsv('movimentacoes-estruturas.csv','\ufeff'+L.join('\r\n'))});
const prgVazio={itens:[],mp:[],inj:[],linhas:[],kg:0,h:0};
function prgTabelasNec(N,editTipo){
  const porT={};for(const m of N.mp)porT[m.tipo]=(porT[m.tipo]||0)+m.kg;
  let h=`<div class="cards3">${cardK('Itens',n0(N.itens.length),n0(N.itens.reduce((a,i)=>a+i.q,0))+' peças','ord')}${cardK('Matéria-prima',num(N.kg)+' <small>kg</small>',Object.keys(porT).length+' tipo'+(Object.keys(porT).length===1?'':'s'),'pecas')}${cardK('Horas máquina',n1(N.h)+' <small>h</small>',N.inj.length+' injetora'+(N.inj.length===1?'':'s'),'alerta')}</div>`;
  h+=`<div class="prg-nec"><section class="nfa-painel"><h3>Matéria-prima por tipo</h3><table class="compacto fit"><thead><tr><th>Tipo</th><th class="num">kg</th></tr></thead><tbody>${Object.entries(porT).map(([t,v])=>`<tr><td>${esc(t)}</td><td class="num">${num(v)}</td></tr>`).join('')}<tr class="tot"><td><b>Total</b></td><td class="num"><b>${num(N.kg)}</b></td></tr></tbody></table></section>
    <section class="nfa-painel"><h3>Horas por injetora</h3><table class="compacto fit"><thead><tr><th>Injetora</th><th class="num">Peças</th><th class="num">Horas</th></tr></thead><tbody>${N.inj.map(r=>`<tr><td>${esc(r.inj)}</td><td class="num">${n0(r.pecas)}</td><td class="num">${n1(r.h)}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">Sem roteiro de injeção.</td></tr>'}<tr class="tot"><td><b>Total</b></td><td></td><td class="num"><b>${n1(N.h)}</b></td></tr></tbody></table></section></div>`;
  h+=`<section class="nfa-painel"><h3>Matéria-prima</h3><div class="scroll"><table class="compacto fit"><thead><tr><th>Tipo</th><th>Código</th><th>Descrição</th><th class="num">kg</th></tr></thead><tbody>${N.mp.map(m=>`<tr><td>${editTipo?`<select data-prgtipo="${esc(m.cod)}" aria-label="Tipo de ${esc(m.cod)}" title="Tipo da matéria-prima (cadastro da PKS)">${PRG_TIPOS.map(t=>`<option${t===m.tipo?' selected':''}>${t}</option>`).join('')}</select>`:esc(m.tipo)}</td><td class="mono">${esc(m.cod)}</td><td>${esc(m.desc)}</td><td class="num">${num(m.kg)}</td></tr>`).join('')||'<tr><td colspan="4" class="muted">Sem matéria-prima em kg.</td></tr>'}</tbody></table></div></section>`;
  h+=`<section class="nfa-painel"><h3>Programação por item</h3><div class="scroll"><table class="compacto fit"><thead><tr><th>SKU</th><th>Descrição</th><th class="num">Quantidade</th><th>Peça</th><th>Molde</th><th>Injetora</th><th class="num">Pç/h</th><th class="num">Horas</th></tr></thead><tbody>${N.itens.map(i=>{const ls=N.linhas.filter(l=>l.cod===i.cod);
    if(!ls.length)return `<tr><td class="mono">${esc(i.cod)}</td><td class="trunca"><span title="${esc(i.desc)}">${esc(i.desc)}</span></td><td class="num">${n0(i.q)}</td><td colspan="5" class="muted">sem roteiro de injeção</td></tr>`;
    return ls.map((l,j)=>`<tr><td class="mono">${j?'':esc(i.cod)}</td><td class="trunca">${j?'':`<span title="${esc(i.desc)}">${esc(i.desc)}</span>`}</td><td class="num">${j?'':n0(i.q)}</td><td class="mono" title="${esc(l.pdesc||'')}">${esc(l.peca)}</td><td>${esc(l.molde||'–')}</td><td>${esc(l.inj||'–')}</td><td class="num">${l.ph?n0(l.ph):'–'}</td><td class="num">${n1(l.h)}</td></tr>`).join('')}).join('')}</tbody></table></div></section>`;
  return h}
function prgTelaNec(atuais){
  const SV=Object.entries(M.prgSalvas||{}).map(([id,d])=>({id,...d})).sort((a,b)=>String(b.em||'').localeCompare(String(a.em||''))),ab=ui('prg_sab',''),conf=ui('prg_conf','');
  let h='';
  if(atuais.length){const N=prgNecessidades(atuais);
    h+=`<section class="nfa-painel prg-salvar"><div class="prg-salvar-t"><b>Programação atual</b><span class="small muted">${n0(atuais.length)} ite${atuais.length===1?'m':'ns'} da aba Programação. As quantidades zeram ao sair da tela; para guardar, salve aqui.</span></div><label class="campo cresce"><span>Descrição (opcional)</span><input id="prg_nome" maxlength="80" placeholder="Ex.: Programação semana 50" value="${esc(ui('prg_nome',''))}"></label><button type="button" class="bt" data-prg="csvnec">Baixar Excel</button><button type="button" class="bt bt-red" data-prg="salvar" ${M.prgOcupado?'disabled':''}>Salvar em Necessidades</button></section>`+prgTabelasNec(N,true)}
  else h+=esperando('Nenhuma quantidade na aba Programação. Digite as quantidades lá e volte aqui.');
  h+=`<section class="nfa-painel prg-salvas"><h3>Necessidades salvas</h3>${SV.length?`<div class="scroll"><table class="compacto fit"><thead><tr><th>Salva em</th><th>Por</th><th>Descrição</th><th class="num">Itens</th><th class="num">MP (kg)</th><th class="num">Horas</th><th></th></tr></thead><tbody>${SV.map(s=>{const aberto=ab===s.id;
    return `<tr${aberto?' class="vx-romab"':''}><td>${hora(s.em)}</td><td>${esc(s.por||'')}</td><td>${esc(s.nome||'–')}</td><td class="num">${n0((s.itens||[]).length)}</td><td class="num">${num(s.kg)}</td><td class="num">${n1(s.h)}</td><td class="vx-romac"><button type="button" class="lnk" data-uiset="prg_sab" data-v="${aberto?'':esc(s.id)}" aria-expanded="${aberto}">${aberto?'Fechar':'Ver'}</button> ${conf===s.id?`<span class="orc-conf"><b>Excluir?</b><button type="button" class="bt bt-red" data-prgdel="${esc(s.id)}">Sim</button><button type="button" class="bt" data-uiset="prg_conf" data-v="">Não</button></span>`:`<button type="button" class="lnk" data-uiset="prg_conf" data-v="${esc(s.id)}">Excluir</button>`}</td></tr>${aberto?`<tr class="prg-det"><td colspan="7">${prgTabelasNec({...prgVazio,...s},false)}<p><button type="button" class="bt" data-prgcsv="${esc(s.id)}">Baixar Excel</button></p></td></tr>`:''}`}).join('')}</tbody></table></div>`:'<p class="small muted">Nenhuma necessidade salva ainda.</p>'}</section>`;
  return h}
const prgCsvV=v=>typeof v==='number'?String(Math.round(v*100)/100).replace('.',','):'"'+String(v??'').replace(/"/g,'""')+'"';
function prgCsvNec(N,nome){const L=[],lin=a=>L.push(a.map(prgCsvV).join(';'));
  lin(['Necessidades produção',nome||'']);lin([]);lin(['Itens']);lin(['SKU','Descrição','Quantidade']);for(const i of N.itens)lin([i.cod,i.desc,i.q]);
  lin([]);lin(['Matéria-prima']);lin(['Tipo','Código','Descrição','kg']);for(const m of N.mp)lin([m.tipo,m.cod,m.desc,m.kg]);lin(['Total','','',N.kg]);
  lin([]);lin(['Horas por injetora']);lin(['Injetora','Peças','Horas']);for(const r of N.inj)lin([r.inj,r.pecas,r.h]);lin(['Total','',N.h]);
  lin([]);lin(['Por item']);lin(['SKU','Peça','Molde','Injetora','Peças','Pç/h','Horas']);for(const l of N.linhas)lin([l.cod,l.peca,l.molde,l.inj,l.q,l.ph||'',l.h]);
  baixaCsv('necessidades-producao.csv',String.fromCharCode(65279)+L.join(String.fromCharCode(13,10)))}
function prgCsvProg(){const Q=prgQ(),cli=ui('prg_cli','vaeso');const P=prgAtivos().filter(p=>cli==='todos'||p.g===cli);
  const L=[['Tipo','SKU','Descrição','Quantidade','Pallets','MP (kg)','Horas'].map(prgCsvV).join(';')];
  for(const p of P){const c=prgCalc(p.cod),q=+Q[p.cod]||0;L.push([p.tipo,p.cod,p.desc,q,q&&c.pcsPallet?q/c.pcsPallet:'',c.mps.reduce((a,m)=>a+m.kg*q,0),c.hPc*q].map(prgCsvV).join(';'))}
  baixaCsv('programacao.csv',String.fromCharCode(65279)+L.join(String.fromCharCode(13,10)))}
async function prgSalvar(){const it=prgItensAtuais();if(!it.length||M.prgOcupado)return;if(!S.db){toast('Sem conexão com a base. Não foi salvo.');return}
  const N=prgNecessidades(it),em=new Date().toISOString(),id=em.replace(/\D/g,'').slice(0,17),doc={em,por:S.nome||S.perfil||'',nome:String(M.ui.prg_nome||'').trim(),...N};
  M.prgOcupado=true;rerender();
  try{await S.db.doc('pcp_prog/'+id).set(doc);M.prgSalvas={...(M.prgSalvas||{}),[id]:doc};M.ui.prg_sab=id;toast('Necessidades salvas.')}
  catch{toast('Não foi possível salvar. Tente de novo.')}
  M.prgOcupado=false;rerender()}
let prgT=null;
document.addEventListener('input',e=>{const t=e.target;
  if(t.dataset?.prgq){const v=prgNum(t.value),Q=prgQ();if(v>0)Q[t.dataset.prgq]=v;else delete Q[t.dataset.prgq];clearTimeout(prgT);prgT=setTimeout(rerender,500);return}
  if(t.id==='prg_nome')M.ui.prg_nome=t.value});
/* Enter na quantidade vai para a linha de baixo. */
document.addEventListener('keydown',e=>{const t=e.target;if(e.key!=='Enter'||!t.dataset?.prgq)return;e.preventDefault();clearTimeout(prgT);
  const ins=[...document.querySelectorAll('[data-prgq]')],prox=ins[ins.indexOf(t)+1]?.id;rerender();if(prox){const n=document.getElementById(prox);n?.focus();n?.select()}});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.dataset?.prgcli!==undefined&&t.matches('[data-prgcli]')){M.ui.prg_cli=t.value;M.ui.prg_ab='';rerender();return}
  if(t.dataset?.prgtipo){const c=t.dataset.prgtipo;M.prgTipos={...(M.prgTipos||{}),[c]:{tipo:t.value}};rerender();
    if(S.db)try{await S.db.doc('pcp_mptipo/'+c).set({tipo:t.value,em:new Date().toISOString(),por:S.nome||S.perfil||''});toast('Tipo de '+c+' gravado: '+t.value+'.')}catch{toast('Não foi possível gravar o tipo.')}}});
document.addEventListener('click',e=>{const o=e.target.closest?.('[data-prgord]');if(o){const k=o.dataset.prgord;if(M.ui.prg_ord===k||(!M.ui.prg_ord&&k==='sku'))M.ui.prg_dir=M.ui.prg_dir==='desc'?'asc':'desc';else{M.ui.prg_ord=k;M.ui.prg_dir=k==='qtd'?'desc':'asc'}rerender();return}
  const f=e.target.closest?.('[data-prgfecha]');if(f&&(e.target===f||f.classList.contains('prg-modal-x'))){M.ui.prg_ab='';rerender()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&M.atual==='pcpprog'&&M.ui.prg_ab){M.ui.prg_ab='';rerender()}});
document.addEventListener('click',async e=>{const t=e.target.closest?.('[data-prg],[data-prgdel],[data-prgcsv]');if(!t)return;
  if(t.dataset.prg==='limpar'){M.ui.prg_q={};M.ui.prg_vis='todos';M.ui.prg_ab='';rerender();return}
  if(t.dataset.prg==='csv'){prgCsvProg();return}
  if(t.dataset.prg==='csvnec'){prgCsvNec(prgNecessidades(prgItensAtuais()),M.ui.prg_nome);return}
  if(t.dataset.prg==='salvar'){prgSalvar();return}
  if(t.dataset.prgcsv){const s=(M.prgSalvas||{})[t.dataset.prgcsv];if(s)prgCsvNec({...prgVazio,...s},s.nome);return}
  if(t.dataset.prgdel){const id=t.dataset.prgdel;try{await S.db.doc('pcp_prog/'+id).delete();const o={...(M.prgSalvas||{})};delete o[id];M.prgSalvas=o;M.ui.prg_conf='';M.ui.prg_sab='';toast('Necessidade excluída.');rerender()}catch{toast('Não foi possível excluir.')}}});
/* ---------- PCP › MAPA PKS (pedido do Chai, 04/12/2026): a fábrica em 3D, cópia do Mapa PKS do Gestão Vaeso (mapa3d.js, three.js do jsDelivr).
   Sem a carga do orçamento da Vaeso. Clicar numa injetora abre a ficha com os moldes do roteiro da PKS na tonelagem dela.
   O 3D é montado uma vez por visita: rerender não refaz o palco; ao sair da tela o mapa é destruído (M.mostrar). */
const MAPA_JS='mapa3d.js?v=34d3d05243';
function mapaFicha(){const box=$('mapaFicha');if(!box)return;const id=M.mapaSel,q=(M.mapaMaqs||[]).find(m=>m.id===id);
  if(!q){box.hidden=true;box.innerHTML='';return}
  const ton=q.ton?q.ton+'T':'',R=(rotLinhas()||[]).filter(r=>/INJE/i.test(r.Descricao||'')&&ton&&injetora(r.Descricao)===ton);
  const mol=new Map();for(const r of R){const k=r.Ferramenta||'Sem molde';const o=mol.get(k)||{molde:k,prods:new Set()};o.prods.add(String(r.Produto));mol.set(k,o)}
  const L=[...mol.values()].sort((a,b)=>COLL.compare(a.molde,b.molde));
  box.hidden=false;box.innerHTML=`<button type="button" class="cm-fechar" data-mapa="fechar" aria-label="Fechar">×</button><h2>${esc(q.nome)}</h2><div class="cm-marca">Injetora ${esc(q.marca)}${q.ton?' · '+n0(q.ton)+' toneladas':''}</div>
    <h3>Moldes do roteiro em ${esc(ton||'–')}</h3>${!M.dados.roteiro?'<p class="small muted">Carregando o roteiro…</p>':L.length?`<ul class="cm-seq">${L.map(o=>`<li><b>${esc(o.molde)}</b><small>${[...o.prods].slice(0,8).map(esc).join(', ')}${o.prods.size>8?' e mais '+(o.prods.size-8):''}</small></li>`).join('')}</ul>`:'<p class="small muted">Nenhuma peça do roteiro com injetora dessa tonelagem.</p>'}
    <p class="small muted">As outras injetoras de ${esc(ton)} também podem rodar esses moldes.</p>`}
function mapaLista(){const box=$('mapaLista');if(!box)return;box.hidden=!M.mapaListaAb;
  box.innerHTML=(M.mapaMaqs||[]).map(q=>`<button type="button" data-mapasel="${esc(q.id)}" class="${M.mapaSel===q.id?'cm-sel':''}"><b>${esc(q.nome)}</b><small>${esc(q.marca)}${q.ton?' · '+n0(q.ton)+' t':''}</small></button>`).join('');
  document.querySelector('[data-mapa="lista"]')?.setAttribute('aria-expanded',!!M.mapaListaAb)}
function renderPcpMapa(){
  const box=$('v-pcpmapa');
  if(M.mapa&&box.querySelector('.cm-palco canvas'))return;
  M.mapaTg={nomes:true,ponte:false,avatares:false};M.mapaSel=null;M.mapaListaAb=false;
  box.innerHTML=`<div class="cm-raiz"><div class="cm-mapa"><div class="cm-palco" id="mapaPalco"></div><div class="cm-aviso3d" id="mapaAviso">Montando a fábrica em 3D…</div>
    <div class="cm-barra3d" id="mapaBarra" hidden><button type="button" class="cm-bt cm-bt--inj" data-mapa="lista" aria-expanded="false">Injetoras</button><span class="cm-gal" role="group" aria-label="Galpão"><button type="button" class="cm-bt" data-mapagal="inteiro" aria-pressed="true">Galpão inteiro</button><button type="button" class="cm-bt" data-mapagal="fabrica" aria-pressed="false">Fábrica</button><button type="button" class="cm-bt" data-mapagal="estoque" aria-pressed="false">Estoque</button></span><button type="button" class="cm-bt" data-mapa="geral">Visão geral</button><button type="button" class="cm-bt" data-mapa="reuniao">Da sala de reunião</button><span class="cm-sep"></span>
      <button type="button" class="cm-bt" data-mapatg="nomes" aria-pressed="true">Nomes</button><button type="button" class="cm-bt" data-mapatg="ponte" aria-pressed="false">Mover a ponte</button><button type="button" class="cm-bt" data-mapatg="avatares" aria-pressed="false">Avatares</button>
      <button type="button" class="cm-bt cm-bt--zoom" data-mapa="mais" aria-label="Aproximar">+</button><button type="button" class="cm-bt cm-bt--zoom" data-mapa="menos" aria-label="Afastar">−</button></div>
    <div class="cm-teclas" id="mapaTeclas" hidden>Setas ou W A S D para andar · + e − para o zoom · arraste para girar</div>
    <div class="cm-inj-lista" id="mapaLista" hidden></div><aside class="cm-ficha" id="mapaFicha" hidden aria-label="Injetora"></aside></div></div>`;
  carregar('roteiro').then(()=>mapaFicha()).catch(()=>{});
  const vez=M.mapaVez=(M.mapaVez||0)+1;
  import('./'+MAPA_JS).then(({criarMapa,maquinasDaPlanta})=>{
    const palco=$('mapaPalco');if(vez!==M.mapaVez||!palco||M.atual!=='pcpmapa')return;
    M.mapaMaqs=maquinasDaPlanta([]);
    try{M.mapa=criarMapa(palco,{maquinas:M.mapaMaqs,aoEscolher:id=>{M.mapaSel=id;M.mapaListaAb=false;mapaLista();mapaFicha()}});
      $('mapaAviso').remove();$('mapaBarra').hidden=false;$('mapaTeclas').hidden=false;mapaLista()}
    catch(e){$('mapaAviso').textContent='Este navegador não conseguiu abrir o 3D.'}
  }).catch(()=>{const a=$('mapaAviso');if(a)a.textContent='Não foi possível carregar o 3D. Confira a internet e abra a tela de novo.'});
}
function mapaGal(){const g=M.mapa?.modo?.()||'inteiro';document.querySelectorAll('[data-mapagal]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mapagal===g))}
function mapaFechar(){if(M.mapa){try{M.mapa.destruir()}catch{}M.mapa=null}M.mapaVez=(M.mapaVez||0)+1}
document.addEventListener('click',e=>{const t=e.target.closest?.('[data-mapa],[data-mapatg],[data-mapasel],[data-mapagal]');if(!t||!M.mapa&&!t.dataset.mapa)return;const m=M.mapa;
  if(t.dataset.mapagal){m.galpao(t.dataset.mapagal);if(t.dataset.mapagal==='estoque'){M.mapaSel=null;M.mapaListaAb=false;mapaLista();mapaFicha()}mapaGal();return}
  if(t.dataset.mapasel){M.mapaSel=t.dataset.mapasel;M.mapaListaAb=false;m.escolher(M.mapaSel);mapaLista();mapaFicha();mapaGal();return}
  if(t.dataset.mapatg){const k=t.dataset.mapatg,v=!M.mapaTg[k];M.mapaTg[k]=v;t.setAttribute('aria-pressed',v);m[k](v);mapaGal();return}
  const a=t.dataset.mapa;if(!m)return;
  if(a==='lista'){M.mapaListaAb=!M.mapaListaAb;mapaLista()}else if(a==='geral'||a==='reuniao'){m.vista(a);mapaGal()}else if(a==='mais')m.zoom(0.7);else if(a==='menos')m.zoom(1.4);
  else if(a==='fechar'){M.mapaSel=null;m.escolher(null);mapaLista();mapaFicha()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&M.mapaListaAb){M.mapaListaAb=false;mapaLista()}});
/* ---------- Módulo Qualidade (pedido do Chai, 14/12/2026; 2ª versão no mesmo dia) ----------
   Apontamentos da planilha de qualidade da injeção ("Inpeção Final - PKS", app AppSheet). O Apps Script do Chai
   (pks-web/qualidade/sincronizar.gs) envia a cada 10 min para pks.qual_receber: qual_mes/<AAAA-MM> {linhas} e qual_cad/{cadastros,sync}.
   Produção = peças boas (aprovadas) + refugo. Refugo do apontamento = soma dos refugos por tipo; sem refugo lançado, as Peças Reprovadas.
   % boas = boas ÷ produção; % refugo = refugo ÷ produção. Meta de refugo em config/qualidade.metaRefugo (fração; padrão 2%, pedido do Chai):
   acima dela, o número fica em vermelho em todas as telas.
   Item = Código do Produto da planilha (o mesmo código da PKS); descrição e clientes das estruturas (produto acabado e componentes,
   com os clientes do produto acabado) e do faturamento (CFOP de receita). Sem código conhecido, o cliente vem da OP
   (pcp_op/ordens Vaeso e pcp_ops.json; os 6 primeiros dígitos da OP de 11 dígitos da planilha).
   Telas: Indicadores (qualind), Produção (qualprod), Defeitos (qualdef) e Apontamentos (pcpqual, o id da primeira versão no PCP).
   Toda linha agrupada abre o detalhe ao clicar (uma por vez); gráficos e painéis do Indicadores levam à tela com o detalhe aberto. */
const QUAL_TELAS=['qualind','qualprod','qualdef','pcpqual'];
const qualFoco=()=>!!document.activeElement?.dataset?.qmeta;
function qualSub(){if(M.qualSub||!S.db)return;M.qualSub=true;
  const re=()=>{M._qlCache=null;if(QUAL_TELAS.includes(M.atual)&&!qualFoco())rerender()};
  S.db.collection('qual_mes').onSnapshot(s=>{const L=[];s.docs.forEach(d=>(d.data().linhas||[]).forEach(r=>L.push(r)));M.qualLin=L;M.qualPronto=true;re()},()=>{M.qualPronto=true;re()});
  S.db.collection('qual_cad').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.qualCad=o;re()},()=>{});
  S.db.doc('config/qualidade').onSnapshot(s=>{M.qualCfg=s.exists?s.data():{};if(QUAL_TELAS.includes(M.atual)&&!qualFoco())rerender()},()=>{});
  for(const n of ['pcp_ops','estruturas','faturamento'])carregar(n).then(re).catch(()=>{M.qualSemArq=true;re()})}
const qualMeta=()=>{const v=+(M.qualCfg?.metaRefugo);return isFinite(v)&&v>0&&v<1?v:0.02};
const qualRuim=pr=>isFinite(pr)&&pr>qualMeta();
const qualOp6=op=>{const s=String(op||'').replace(/\D/g,'');return s.length>=9?s.slice(0,6):s};
const qualNk=c=>String(c||'').toUpperCase().replace(/[^0-9A-Z]/g,'');
/* Cadastro de itens: código normalizado -> {cod, desc, cli:Set} */
function qualItens(){const E=M.dados.estruturas,F=fatLinhas(),m={};
  const put=(c,d,clis)=>{const k=qualNk(c);if(!k)return;const x=m[k]=m[k]||{cod:String(c),desc:'',cli:new Set()};if(!x.desc&&d)x.desc=d;for(const z of clis||[])if(z)x.cli.add(z)};
  if(E){const P=E.produtos||{},A=E.arvore||{},D=E.descricoes||{};
    for(const [c,p] of Object.entries(P))put(c,p.desc,p.clientes);
    for(const top of Object.keys(P)){const vis=(p,n,seen)=>{if(n>6)return;for(const [c] of A[p]||[]){if(seen.has(c))continue;seen.add(c);put(c,D[c]||P[c]?.desc,P[top].clientes);vis(c,n+1,seen)}};vis(top,0,new Set([top]))}}
  if(F)for(const l of F)if(tipoCfop(l.cfop).t==='Receita')put(l.cod,l.desc,[l.destNome]);
  return m}
function qualOps(){const m={};
  for(const o of (M.dados.pcp_ops?.ops||[]))m[o.numero]={cod:o.produto||'',desc:o.descricao||'',cli:o.cliente||''};
  for(const o of Object.values(M.vxOps||{}))for(const it of o.itens||[]){const op=(M.vxOpPks||{})[o.id+'|'+it.produto_id]?.op||it.op_pks;if(!op)continue;
    const k=qualOp6(op);m[k]={...(m[k]||{}),cod:it.sku||m[k]?.cod||'',desc:it.descricao||m[k]?.desc||'',cli:'Vaeso',oc:vxNumero(o)}}
  return m}
function qualLinhas(){
  const chave=[M.qualLin,M.qualCad,M.dados.estruturas,fatLinhas(),M.dados.pcp_ops,M.vxOps,M.vxOpPks];
  if(M._qlCache&&M._qlCache.k.every((v,i)=>v===chave[i]))return M._qlCache.v;
  const C=M.qualCad?.cadastros||{},maq=C.maquinas||{},ops=qualOps(),I=qualItens();
  const todos=new Set();for(const x of Object.values(I))x.cli.forEach(c=>todos.add(c));const nomes=[...todos];
  const cheio=c=>{if(!c)return '';const u=c.toUpperCase();return nomes.find(n=>n.toUpperCase().includes(u))||c};
  const v=(M.qualLin||[]).map(r=>{const refq=(r.ref||[]).reduce((a,x)=>a+(+x[1]||0),0),perda=refq||(+r.rp||0),ap=+r.ap||0,op6=qualOp6(r.op),o=ops[op6]||{};
    const cod=r.cod||o.cod||'',it=I[qualNk(cod)];const clis=it&&it.cli.size?[...it.cli]:o.cli?[cheio(o.cli)]:[];
    return {...r,ap,perda,prod:ap+perda,semTipo:!refq&&perda>0,semQtd:!(ap+perda),nok:[r.vis,r.fun,r.est,r.pnp].some(x=>/^NOK$/i.test(String(x||'').trim())),
      op6,maqN:maq[r.maq]?'Máquina '+maq[r.maq]:(r.maq||'–'),cod,desc:it?.desc||o.desc||'',clis,cli:clis[0]||'',oc:o.oc||''}});
  M._qlCache={k:chave,v};return v}
const qualPc=(a,b)=>b>0?a/b:NaN;
const qN=v=>num(v,0),qP=v=>isFinite(v)?pct(v):'–';
const qPc=v=>isFinite(v)?(v*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'';
const qMil=v=>!v?'0':v>=1e6?(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mi':v>=1e4?Math.round(v/1000).toLocaleString('pt-BR')+' mil':qN(v);
const qualDia=d=>`${DIAS_SEM[isoDe(d).getDay()]}, ${dt(d)}`;
const QTURNO={'Manhã':1,'Tarde':2,'Noite':3};
const qualRefTxt=r=>{const T=M.qualCad?.cadastros?.refugos||{};return (r.ref||[]).map(([c,q])=>`${T[c]||'Cód. '+c}: ${num(q,0)}`).join(' · ')||(r.semTipo?'Reprovadas: '+num(r.perda,0):'')};
const qualSoma=L=>{let ap=0,pe=0,semq=0;for(const r of L){ap+=r.ap;pe+=r.perda;if(r.semQtd)semq++}return {n:L.length,ap,pe,prod:ap+pe,pb:qualPc(ap,ap+pe),pr:qualPc(pe,ap+pe),semq}};
/* Defeitos de uma lista de apontamentos, do maior para o menor (Pareto). */
function qualDefs(L){const Tp=M.qualCad?.cadastros?.refugos||{},g=new Map();
  for(const r of L){const add=(c,nome,q)=>{let x=g.get(c);if(!x)g.set(c,x={cod:c,nome,q:0,n:0,L:[]});x.q+=q;x.n++;x.L.push([r,q])};
    for(const [c,q] of r.ref||[])add(String(c),Tp[c]||'Cód. '+c,+q||0);if(r.semTipo)add('–','Reprovadas sem tipo de refugo',r.perda)}
  return [...g.values()].sort((a,b)=>b.q-a.q)}
const qualTop=L=>{const D=qualDefs(L);if(!D.length||!D[0].q)return null;const pe=D.reduce((a,x)=>a+x.q,0);return {...D[0],pc:qualPc(D[0].q,pe)}};
const qualTopTxt=L=>{const t=qualTop(L);return t?`${t.nome} (${qPc(t.pc)})`:'–'};
function qualAgrupa(R,chave,extra){const g=new Map();for(const r of R){const k=chave(r);if(k==null)continue;if(!g.has(k))g.set(k,{k,L:[],...(extra?extra(r):{})});g.get(k).L.push(r)}
  return [...g.values()].map(x=>({...x,...qualSoma(x.L),top:qualTopTxt(x.L)}))}
/* Filtros comuns às telas do módulo: período (padrão mês atual), máquina, cliente e busca. Também devolve o período anterior,
   do mesmo tamanho e logo antes, com os mesmos filtros (comparação dos cartões). */
function qualBase(k){
  const p=ui('per_'+k,()=>({de:hojeISO.slice(0,8)+'01',ate:hojeISO,modo:'mes'}));
  const T=qualLinhas(),maqs=[...new Set(T.map(r=>r.maqN))].sort(COLL.compare),clientes=[...new Set(T.flatMap(r=>r.clis))].sort(COLL.compare);
  const mq=ui(k+'_maq','todos'),cl=ui(k+'_cli','todos'),q=ui('b_'+k,'');
  const passa=r=>(mq==='todos'||r.maqN===mq)&&(cl==='todos'||r.clis.includes(cl))&&casa(`${r.op} ${r.cod} ${r.desc} ${r.clis.join(' ')} ${r.oc} ${r.insp} ${r.mat}`,q);
  const R=T.filter(r=>r.d&&noPeriodo(k,r.d)&&passa(r));
  const de=p.de||(T.map(r=>r.d).filter(Boolean).sort()[0]||hojeISO),ate=p.ate&&p.ate<hojeISO?p.ate:hojeISO;
  const n=Math.max(1,Math.round((isoDe(ate)-isoDe(de))/864e5)+1),aAte=somaDias(de,-1),aDe=somaDias(de,-n);
  const Rant=T.filter(r=>r.d&&r.d>=aDe&&r.d<=aAte&&passa(r));
  const sync=M.qualCad?.sync,atual=sync?.em?new Date(sync.em):null,velho=atual&&Date.now()-atual>40*6e4;
  const filtros=`<div class="tools filtros">${periodoUI(k)}${selUI(k+'_maq',[['todos','Todas'],...maqs.map(m=>[m,m])],'Máquina')}${estCliUI(k+'_cli',clientes)}${buscaUI(k,'Item, descrição, OP, inspetora ou matrícula')}</div>`;
  const lida=`<span class="small ${velho?'neg':'muted'}">${atual?'Planilha da qualidade lida em '+atual.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})+(velho?' · leitura atrasada: confira o Apps Script':''):'A planilha da qualidade ainda não foi lida.'}</span>`;
  return {T,R,Rant,ant:{de:aDe,ate:aAte},filtros,lida}}
function qualEspera(box){qualSub();if(M.qualPronto&&(M.qualSemArq||M.dados.estruturas&&fatLinhas()))return false;
  box.innerHTML=esperando(S.db?'Carregando os apontamentos da qualidade…':'Sem conexão com a base.');return true}
/* Cartões: produção, % boas, % refugo (meta e comparação com o período anterior) e principal defeito. */
function qualKpis(R,Rant,ant){const s=qualSoma(R),a=qualSoma(Rant),t=qualTop(R),meta=qualMeta(),ref=`Período anterior: ${dt(ant.de)} a ${dt(ant.ate)}`;
  const dProd=a.prod?`<span title="${ref} (${qN(a.prod)} peças)">${s.prod>=a.prod?'▲':'▼'} ${pct(Math.abs(s.prod/a.prod-1))} vs período anterior</span>`:`${qN(s.n)} apontamentos`;
  const pp=v=>(Math.abs(v)*100).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' p.p.';
  const dRef=isFinite(a.pr)&&isFinite(s.pr)?` · <span class="${s.pr>a.pr?'neg':''}" title="${ref} (${qP(a.pr)})">${s.pr>a.pr?'▲':s.pr<a.pr?'▼':'='} ${pp(s.pr-a.pr)}</span>`:'';
  return `<div class="cards3">${cardK('Produção (peças)',qN(s.prod),dProd,'pecas')}${cardK('Peças boas',qP(s.pb),qN(s.ap)+' peças aprovadas','ok')}${cardK('Refugo',qP(s.pr),`${qN(s.pe)} peças · meta ${qPc(meta)}${dRef}`,'pct','',qualRuim(s.pr)?'neg':'')}${cardK('Principal defeito',t?esc(t.nome):'–',t?`${qN(t.q)} peças · ${qP(t.pc)} do refugo`:'nenhum refugo no período','alerta','','q-txt')}</div>`}
/* Colunas de produção das tabelas agrupadas. */
const qualColsProd=(curta)=>[{k:'n',l:'Apontamentos',num:1,f:x=>qN(x.n)},...(curta?[]:[{k:'prod',l:'Produção',num:1,f:x=>qN(x.prod)}]),{k:'ap',l:'Boas',num:1,f:x=>qN(x.ap)},{k:'pe',l:'Refugo',num:1,f:x=>qN(x.pe)},
  ...(curta?[]:[{k:'pb',l:'% boas',num:1,v:x=>isFinite(x.pb)?x.pb:-1,f:x=>qP(x.pb)}]),{k:'pr',l:'% refugo',num:1,v:x=>isFinite(x.pr)?x.pr:-1,f:x=>`<span class="${qualRuim(x.pr)?'neg':''}">${qP(x.pr)}</span>`},
  {k:'top',l:'Principal defeito',cls:()=>'trunca',f:x=>`<span title="${esc(x.top)}">${esc(x.top)}</span>`}];
/* Colunas de um apontamento. */
const qualSit=r=>r.nok?'<span class="pill p-stop">Teste NOK</span>':/condicional|\(LC\)/i.test(r.st||'')?'<span class="pill p-warn">LC</span>':r.semQtd?'<span class="pill p-open">Sem quantidade</span>':`<span class="muted">${esc(r.st||'–')}</span>`;
const QC={d:{k:'d',l:'Data',v:r=>r.d+(QTURNO[r.t]||9),f:r=>dt(r.d)},t:{k:'t',l:'Turno',v:r=>QTURNO[r.t]||9},maq:{k:'maqN',l:'Máquina'},op:{k:'op',l:'OP',cls:()=>'mono'},cod:{k:'cod',l:'Item',cls:()=>'mono'},
  desc:{k:'desc',l:'Descrição',cls:()=>'trunca',f:r=>`<span title="${esc(r.desc)}">${esc(r.desc||'–')}</span>`},
  cli:{k:'cli',l:'Cliente',cls:()=>'trunca',f:r=>`<span title="${esc(r.clis.join(', '))}">${esc(r.cli||'–')}</span>`},
  ap:{k:'ap',l:'Boas',num:1,f:r=>qN(r.ap)},pe:{k:'perda',l:'Refugo',num:1,f:r=>qN(r.perda)},pr:{k:'pr',l:'% refugo',num:1,v:r=>isFinite(qualPc(r.perda,r.prod))?qualPc(r.perda,r.prod):-1,f:r=>{const v=qualPc(r.perda,r.prod);return `<span class="${qualRuim(v)?'neg':''}">${qP(v)}</span>`}},
  def:{k:'ref',l:'Defeitos',v:qualRefTxt,cls:()=>'trunca',f:r=>{const t=qualRefTxt(r);return `<span title="${esc(t)}">${esc(t||'–')}</span>`}},
  insp:{k:'insp',l:'Inspetora'},mat:{k:'mat',l:'Matrícula'},sit:{k:'st',l:'Situação',v:r=>r.nok?0:/condicional|\(LC\)/i.test(r.st||'')?1:r.semQtd?2:3,f:qualSit}};
/* Tabela simples dentro do detalhe (sem ordenação). */
function qualMini(cols,L,max=150){const V=L.slice(0,max);
  return `<div class="q-sub"><table class="compacto"><thead><tr>${cols.map(c=>`<th class="${c.num?'num':''}">${esc(c.l)}</th>`).join('')}</tr></thead><tbody>${V.map(r=>`<tr${r.nok?' class="q-nok"':''}>${cols.map(c=>`<td class="${c.num?'num':''} ${c.cls?c.cls(r):''}">${c.f?c.f(r):esc(r[c.k]??'')}</td>`).join('')}</tr>`).join('')}</tbody></table>${L.length>max?`<p class="small muted">Mostrando ${max} de ${qN(L.length)}. Use os filtros para ver menos.</p>`:''}</div>`}
const qualOrdApont=L=>[...L].sort((a,b)=>(b.d||'').localeCompare(a.d||'')||(QTURNO[a.t]||9)-(QTURNO[b.t]||9)||COLL.compare(a.maqN,b.maqN));
const qualAbre=(k,v)=>` data-qab="${k}" data-qv="${esc(v)}" class="row" tabindex="0" aria-expanded="${ui(k,'')===String(v)}" title="Clique para ver o detalhe"`;
/* Faixas do gráfico: por dia até 62 dias de período; acima disso, por mês. */
function qualFaixas(k,R){const p=ui('per_'+k,()=>({}));const de=p.de||(R.map(r=>r.d).sort()[0]||hojeISO),ate=(p.ate&&p.ate<hojeISO?p.ate:hojeISO);
  const dias=Math.round((isoDe(ate)-isoDe(de))/864e5)+1,porDia=dias<=62,F=[];
  if(porDia)for(let d=de;d<=ate;d=somaDias(d,1))F.push({de:d,ate:d,rot:String(+d.slice(8)),nome:qualDia(d)});
  else{let m=de.slice(0,7);while(m<=ate.slice(0,7)){const [a,mm]=m.split('-').map(Number);F.push({de:m+'-01',ate:isoD(new Date(a,mm,0)),rot:MESES[mm-1].slice(0,3)+(de.slice(0,4)!==ate.slice(0,4)?'/'+String(a).slice(2):''),nome:`${MESES[mm-1]}/${a}`});m=isoD(new Date(a,mm,1)).slice(0,7)}}
  return {porDia,F:F.map(f=>({...f,...qualSoma(R.filter(r=>r.d>=f.de&&r.d<=f.ate))}))}}
function qualGraf(tit,F,val,fmt,cls,barCls,nota){const max=Math.max(1e-9,...F.map(f=>isFinite(val(f))?val(f):0));
  return `<div class="nfa-painel fat-graf ${cls}"><div class="fat-graf-cab"><h3>${esc(tit)}</h3>${nota?`<span class="small muted q-nota">${nota}</span>`:''}</div><div class="nfa-barras${F.length>14?' densa':''}" role="img" aria-label="${esc(tit)}">${F.map(f=>{const v=isFinite(val(f))?val(f):0;
    return `<div class="nfa-bar ${barCls?barCls(f):''}" ${f.n?`role="button" tabindex="0" data-qdia="${f.de}|${f.ate}"`:''} title="${esc(f.nome)}: produção ${qN(f.prod)} · boas ${qN(f.ap)} (${qP(f.pb)}) · refugo ${qN(f.pe)} (${qP(f.pr)})${f.n?'. Clique para ver os apontamentos.':''}"><small>${f.n?fmt(v):''}</small><i style="height:${v?Math.max(2,v/max*100):0}%"></i><span>${esc(f.rot)}</span></div>`}).join('')}</div></div>`}
/* Lista com barra (painéis do Indicadores). Cada linha leva à tela com o detalhe aberto. */
function qualLista(tit,L,val,txt,sub,vazio,nota){const max=Math.max(1e-9,...L.map(val));
  return `<div class="nfa-painel q-painel"><h3>${esc(tit)}</h3>${nota?`<p class="small muted q-nota2">${nota}</p>`:''}${L.length?`<div class="q-lista">${L.map(x=>`<div class="q-li" role="button" tabindex="0" ${x.ir}><span class="q-nome" title="${esc(x.nome)}">${esc(x.nome)}${x.det?`<small class="muted">${esc(x.det)}</small>`:''}</span><span class="q-trilho" aria-hidden="true"><i style="width:${Math.max(1,val(x)/max*100)}%"></i></span><span class="q-val"><b class="${x.ruim?'neg':''}">${txt(x)}</b><small class="muted">${sub(x)}</small></span></div>`).join('')}</div>`:`<p class="muted small">${vazio}</p>`}</div>`}
const qualIr=(tela,vis,abk,abv,busca)=>`data-qir="${tela}" data-qvis="${vis||''}" data-qabk="${abk}" data-qabv="${esc(abv)}" data-qbusca="${esc(busca||'')}"`;
/* ---- Indicadores: como está a produção ---- */
function renderQualInd(){const box=$('v-qualind');if(qualEspera(box))return;
  const {R,Rant,ant,filtros,lida}=qualBase('qind'),{porDia,F}=qualFaixas('qind',R),s=qualSoma(R),meta=qualMeta();
  let acc=0;const D=qualDefs(R).slice(0,8).map(x=>{acc+=x.q;return {...x,pc:qualPc(x.q,s.pe),acc:qualPc(acc,s.pe),ir:qualIr('qualdef','','qdef_ab',x.cod)}});
  const MQ=qualAgrupa(R,r=>r.maqN).sort((a,b)=>b.pe-a.pe||COLL.compare(a.k,b.k)).map(x=>({...x,nome:x.k,det:qN(x.prod)+' peças produzidas',ruim:qualRuim(x.pr),ir:qualIr('qualprod','maq','qprod_ab',x.k)}));
  const IT=qualAgrupa(R,r=>r.cod||null,r=>({desc:r.desc})).filter(x=>x.pe>0).sort((a,b)=>b.pe-a.pe).slice(0,8).map(x=>({...x,nome:x.k+(x.desc?' · '+x.desc:''),det:qN(x.prod)+' produzidas',ruim:qualRuim(x.pr),ir:qualIr('qualprod','item','qprod_ab',x.k,x.k)}));
  const metaUI=`<label class="campo q-meta"><span>Meta de refugo (%)</span><input type="text" inputmode="decimal" data-qmeta="1" value="${(meta*100).toLocaleString('pt-BR',{maximumFractionDigits:2})}"></label>`;
  const un=porDia?'dia':'mês';
  box.innerHTML=qualKpis(R,Rant,ant)+filtros.replace(/<\/div>$/,metaUI+'</div>')+`<div class="tools">${lida}</div>`+
    qualGraf(`Produção por ${un}`,F,f=>f.prod,qMil,'q-prod',null,'Clique na coluna para ver os apontamentos')+
    qualGraf(`% de refugo por ${un}`,F,f=>f.pr,qPc,'q-ref',f=>qualRuim(f.pr)?'':'q-ok',`Meta ${qPc(meta)} · em vermelho, acima da meta`)+
    `<div class="q-grid">${qualLista('Defeitos (Pareto)',D,x=>x.q,x=>qN(x.q),x=>`${qPc(x.pc)} · acum. ${qPc(x.acc)}`,'Nenhum refugo no período.','Peças refugadas por defeito, do maior para o menor.')}
    ${qualLista('Refugo por máquina',MQ,x=>isFinite(x.pr)?x.pr:0,x=>qP(x.pr),x=>qN(x.pe)+' peças','Nenhum apontamento no período.','Da máquina com mais peças refugadas para a com menos.')}
    ${qualLista('Itens com mais refugo',IT,x=>x.pe,x=>qN(x.pe),x=>qP(x.pr),'Nenhum refugo no período.','Peças refugadas e % de refugo do item.')}</div>`}
/* ---- Produção: o que foi produzido, por dia, máquina, item, cliente, turno e inspetora ---- */
const QPV=[['dia','Por dia'],['maq','Por máquina'],['mapa','Máquina × dia'],['item','Por item'],['cli','Por cliente'],['turno','Por turno'],['insp','Por inspetora']];
function renderQualProd(){const box=$('v-qualprod');if(qualEspera(box))return;
  const {R,Rant,ant,filtros,lida}=qualBase('qprod'),vis=ui('qprod_vis','dia'),ab=ui('qprod_ab','');
  const itensCols=[{k:'k',l:'Item',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:x=>`<span title="${esc(x.desc)}">${esc(x.desc||'–')}</span>`}];
  const porItem=L=>qualMini([...itensCols,...qualColsProd(true)],qualAgrupa(L,r=>r.cod||'(sem código)',r=>({desc:r.desc})).sort((a,b)=>b.prod-a.prod));
  let corpo;
  if(vis==='mapa')corpo=qualMapa('qprod',R);
  else{let key,extra,cols,ordem='k',desc=false,det;
    if(vis==='dia'){key=r=>r.d;cols=[{k:'k',l:'Dia',f:x=>qualDia(x.k)}];desc=true;det=x=>qualMini([QC.t,QC.maq,QC.cod,QC.desc,QC.op,QC.ap,QC.pe,QC.pr,QC.def,QC.insp,QC.mat,QC.sit],qualOrdApont(x.L))}
    else if(vis==='maq'){key=r=>r.maqN;cols=[{k:'k',l:'Máquina'}];det=x=>porItem(x.L)}
    else if(vis==='item'){key=r=>r.cod||'(sem código)';extra=r=>({desc:r.desc,cli:r.cli});cols=[...itensCols,{k:'cli',l:'Cliente',cls:()=>'trunca',f:x=>`<span title="${esc(x.cli)}">${esc(x.cli||'–')}</span>`}];ordem='prod';desc=true;
      det=x=>qualMini([QC.d,QC.t,QC.maq,QC.op,QC.ap,QC.pe,QC.pr,QC.def,QC.insp,QC.sit],qualOrdApont(x.L))}
    else if(vis==='cli'){key=r=>r.cli||'(cliente não identificado)';cols=[{k:'k',l:'Cliente',cls:()=>'trunca',f:x=>`<span title="${esc(x.k)}">${esc(x.k)}</span>`}];ordem='prod';desc=true;det=x=>porItem(x.L)}
    else if(vis==='turno'){key=r=>r.t||'–';cols=[{k:'k',l:'Turno',v:x=>QTURNO[x.k]||9}];det=x=>qualMini([{k:'k',l:'Máquina'},...qualColsProd(true)],qualAgrupa(x.L,r=>r.maqN).sort((a,b)=>COLL.compare(a.k,b.k)))}
    else{key=r=>r.insp||'–';cols=[{k:'k',l:'Inspetora'}];det=x=>qualMini([{k:'k',l:'Dia',f:y=>qualDia(y.k)},...qualColsProd(true)],qualAgrupa(x.L,r=>r.d).sort((a,b)=>b.k.localeCompare(a.k)))}
    const rows=qualAgrupa(R,key,extra),CP=qualColsProd();cols=[...cols,...CP];const pre=cols.length-CP.length,s=qualSoma(R);
    M._qualExport={nome:'qualidade-producao-'+vis,cols,rows};
    corpo=tabela('qprod_'+vis,cols,rows,{ordem,desc,porPagina:50,cls:'compacto fit',vazio:'Nenhum apontamento com esse filtro.',
      linha:x=>qualAbre('qprod_ab',x.k),depois:x=>ab===String(x.k)?`<tr class="detail"><td colspan="${cols.length}">${det(x)}</td></tr>`:'',
      total:()=>`<td colspan="${pre}"><b>Total</b></td>${CP.map(c=>`<td class="${c.num?'num':''} ${c.cls?c.cls({}):''}"><b>${c.f({...s,top:qualTopTxt(R)})}</b></td>`).join('')}`})}
  box.innerHTML=qualKpis(R,Rant,ant)+filtros+`<div class="tools"><div class="seg" role="group" aria-label="Agrupar por">${QPV.map(([k,l])=>`<button type="button" data-uiset="qprod_vis" data-v="${k}" aria-pressed="${vis===k}">${l}</button>`).join('')}</div><button type="button" class="act" data-qualcsv="1">Excel</button>${lida}</div>`+corpo}
/* Máquina × dia: % de refugo de cada máquina em cada dia (ou mês); em vermelho, acima da meta. */
function qualMapa(k,R){const {porDia,F}=qualFaixas(k,R),maqs=[...new Set(R.map(r=>r.maqN))].sort(COLL.compare),meta=qualMeta();
  if(!maqs.length){M._qualExport=null;return `<div class="nfa-painel">${esperando('Nenhum apontamento com esse filtro.')}</div>`}
  const cel=(L,nome)=>{const s=qualSoma(L);if(!s.n)return {h:'<td class="q-c"></td>',v:''};
    return {h:`<td class="q-c ${qualRuim(s.pr)?'q-c-ruim':'q-c-bom'}" title="${esc(nome)}: produção ${qN(s.prod)} · boas ${qN(s.ap)} · refugo ${qN(s.pe)} (${qP(s.pr)}) · ${qualTopTxt(L)}">${s.prod?qPc(s.pr):'s/q'}</td>`,v:s.pr}};
  const linhas=maqs.map(m=>{const L=R.filter(r=>r.maqN===m),C=F.map(f=>cel(L.filter(r=>r.d>=f.de&&r.d<=f.ate),`${m} · ${f.nome}`)),t=qualSoma(L);return {k:m,C,t}});
  const tot=F.map(f=>cel(R.filter(r=>r.d>=f.de&&r.d<=f.ate),`Todas as máquinas · ${f.nome}`)),T=qualSoma(R);
  M._qualExport={nome:'qualidade-maquina-x-'+(porDia?'dia':'mes'),cols:[{l:'Máquina',csv:r=>r.k},...F.map((f,i)=>({l:f.nome,csv:r=>isFinite(r.C[i].v)&&r.C[i].v!==''?r.C[i].v*100:''})),{l:'% refugo no período',csv:r=>isFinite(r.t.pr)?r.t.pr*100:''},{l:'Produção no período',csv:r=>r.t.prod}],rows:linhas};
  return `<div class="nfa-painel q-mapa"><p class="small muted q-leg">% de refugo de cada máquina por ${porDia?'dia':'mês'}. Em vermelho, acima da meta (${qPc(meta)}). Passe o mouse para ver produção, refugo e principal defeito.</p><div class="scroll"><table class="compacto"><thead><tr><th>Máquina</th>${F.map(f=>`<th class="q-c" title="${esc(f.nome)}">${esc(f.rot)}</th>`).join('')}<th class="num">Período</th><th class="num">Produção</th></tr></thead><tbody>${
    linhas.map(x=>`<tr><td><b>${esc(x.k)}</b></td>${x.C.map(c=>c.h).join('')}<td class="num"><b class="${qualRuim(x.t.pr)?'neg':''}">${qP(x.t.pr)}</b></td><td class="num">${qN(x.t.prod)}</td></tr>`).join('')}
    <tr class="tot"><td><b>Total</b></td>${tot.map(c=>c.h).join('')}<td class="num"><b class="${qualRuim(T.pr)?'neg':''}">${qP(T.pr)}</b></td><td class="num"><b>${qN(T.prod)}</b></td></tr></tbody></table></div></div>`}
/* ---- Defeitos: Pareto ---- */
function renderQualDef(){const box=$('v-qualdef');if(qualEspera(box))return;
  const {R,Rant,ant,filtros,lida}=qualBase('qdef'),s=qualSoma(R),ab=ui('qdef_ab','');let acc=0;
  const rows=qualDefs(R).map(x=>{acc+=x.q;return {...x,pc:qualPc(x.q,s.pe),acc:qualPc(acc,s.pe),pp:qualPc(x.q,s.prod),maqs:new Set(x.L.map(([r])=>r.maqN)).size}});
  const cols=[{k:'cod',l:'Código',cls:()=>'mono'},{k:'nome',l:'Defeito'},{k:'q',l:'Peças',num:1,f:x=>qN(x.q)},{k:'pc',l:'% do refugo',num:1,f:x=>`<span class="q-barra" style="--w:${Math.round((x.pc||0)*100)}%">${qP(x.pc)}</span>`},
    {k:'acc',l:'% acumulado',num:1,f:x=>qP(x.acc)},{k:'pp',l:'% da produção',num:1,f:x=>qP(x.pp)},{k:'n',l:'Apontamentos',num:1,f:x=>qN(x.n)},{k:'maqs',l:'Máquinas',num:1,f:x=>qN(x.maqs)}];
  const det=x=>{const por=f=>{const m=new Map();for(const [r,q] of x.L){const k=f(r);m.set(k,(m.get(k)||0)+q)}return [...m].sort((a,b)=>b[1]-a[1]).slice(0,8)};
    const li=(t,L)=>`<div><h4>${t}</h4><table class="compacto"><tbody>${L.map(([k,q])=>`<tr><td class="trunca"><span title="${esc(k)}">${esc(k)}</span></td><td class="num">${qN(q)}</td><td class="num muted">${qPc(qualPc(q,x.q))}</td></tr>`).join('')}</tbody></table></div>`;
    return `<tr class="detail"><td colspan="${cols.length}"><div class="q-det">${li('Em que máquina',por(r=>r.maqN))}${li('Em que item',por(r=>(r.cod||'(sem código)')+(r.desc?' · '+r.desc:'')))}${li('Em que dia',por(r=>qualDia(r.d)))}</div></td></tr>`};
  M._qualExport={nome:'qualidade-defeitos',cols,rows};
  box.innerHTML=qualKpis(R,Rant,ant)+filtros+`<div class="tools"><button type="button" class="act" data-qualcsv="1">Excel</button>${lida}</div>`+
    tabela('qdef',cols,rows,{ordem:'q',desc:true,porPagina:50,cls:'compacto fit',vazio:'Nenhum refugo com esse filtro.',linha:x=>qualAbre('qdef_ab',x.cod),depois:x=>ab===String(x.cod)?det(x):'',
      total:rs=>`<td colspan="2"><b>Total</b></td><td class="num"><b>${qN(s.pe)}</b></td><td class="num"><b>100%</b></td><td></td><td class="num"><b>${qP(s.pr)}</b></td><td class="num"><b>${qN(R.filter(r=>r.perda>0).length)}</b></td><td></td>`})}
/* ---- Apontamentos: a lista da planilha, com a ficha de cada um, e a visão por OP ---- */
function qualFicha(r){const it=[['Cliente',r.clis.join(', ')],['Data de fabricação',dt(r.df)],['Lote da matéria-prima',r.lote],['Matrícula (operador)',r.mat],['Aspecto visual',r.vis],['Funcional',r.fun],
  ['Estanqueidade',r.est],['Passa / não passa',r.pnp],['Cor',r.cor],['Status',r.st],['Responsável pela LC',r.lc],['Refugo por tipo',qualRefTxt(r)],['OP completa',r.op],['ID do apontamento',r.id]];
  return `<dl class="q-ficha">${it.map(([l,v])=>`<div><dt>${esc(l)}</dt><dd class="${/^NOK$/i.test(String(v||'').trim())?'neg':''}">${esc(v||'–')}</dd></div>`).join('')}</dl>`}
function renderPcpQual(){const box=$('v-pcpqual');if(qualEspera(box))return;
  const {R,Rant,ant,filtros,lida}=qualBase('qual'),vis=ui('qual_vis','lista'),mostra=ui('qual_mostra','todos'),ab=ui('qual_ab','');
  const exc=r=>r.nok||/condicional|\(LC\)/i.test(r.st||''),nSem=R.filter(r=>r.semQtd).length,nExc=R.filter(exc).length;
  const L=mostra==='sem'?R.filter(r=>r.semQtd):mostra==='exc'?R.filter(exc):R;let cols,rows,opt;
  if(vis==='op'){rows=qualAgrupa(L,r=>r.op6||'(sem OP)',r=>({cod:r.cod,desc:r.desc,cli:r.cli,oc:r.oc})).map(x=>({...x,maqs:[...new Set(x.L.map(r=>r.maqN))].join(', '),ult:x.L.reduce((a,r)=>r.d>a?r.d:a,'')}));
    cols=[{k:'k',l:'OP',cls:()=>'mono'},{k:'cod',l:'Item',cls:()=>'mono'},{k:'desc',l:'Descrição',cls:()=>'trunca',f:x=>`<span title="${esc(x.desc)}">${esc(x.desc||'–')}</span>`},
      {k:'cli',l:'Cliente',cls:()=>'trunca',f:x=>{const t=[x.cli,x.oc].filter(Boolean).join(' · ');return `<span title="${esc(t)}">${esc(t||'–')}</span>`}},{k:'maqs',l:'Máquina'},...qualColsProd(true),{k:'ult',l:'Último',f:x=>dt(x.ult)}];
    opt={ordem:'ult',desc:true,linha:x=>qualAbre('qual_ab',x.k),depois:x=>ab!==String(x.k)?'':`<tr class="detail"><td colspan="${cols.length}">${qualMini([QC.d,QC.t,QC.maq,QC.ap,QC.pe,QC.pr,QC.def,QC.insp,QC.mat,QC.sit],qualOrdApont(x.L))}</td></tr>`}}
  else{rows=L;cols=[QC.d,QC.t,QC.maq,QC.op,QC.cod,QC.desc,QC.ap,QC.pe,QC.def,QC.insp,QC.sit];
    opt={ordem:'d',desc:true,linha:r=>qualAbre('qual_ab',r.id)+(r.nok?' data-nok="1"':''),depois:r=>ab!==String(r.id)?'':`<tr class="detail"><td colspan="${cols.length}">${qualFicha(r)}</td></tr>`}}
  M._qualExport={nome:'qualidade-'+(vis==='op'?'por-op':'apontamentos'),cols:vis==='op'?cols:[...cols,QC.mat,{k:'lote',l:'Lote MP'},{k:'cli',l:'Cliente'}],rows};
  const chip=(k,l,n)=>`<button type="button" data-uiset="qual_mostra" data-v="${k}" aria-pressed="${mostra===k}">${l}${n!=null?` <span class="small">${qN(n)}</span>`:''}</button>`;
  box.innerHTML=qualKpis(R,Rant,ant)+filtros+`<div class="tools"><div class="seg" role="group" aria-label="Visão">${[['lista','Lista'],['op','Por OP']].map(([k,l])=>`<button type="button" data-uiset="qual_vis" data-v="${k}" aria-pressed="${vis===k}">${l}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Mostrar">${chip('todos','Todos')}${chip('sem','Sem quantidade',nSem)}${chip('exc','Teste NOK ou LC',nExc)}</div><button type="button" class="act" data-qualcsv="1">Excel</button>${lida}</div>`+
    (nSem&&mostra!=='sem'?`<p class="small muted q-aviso">${qN(nSem)} apontamento${nSem===1?'':'s'} do período sem quantidade de peças: não ${nSem===1?'entra':'entram'} na produção. Confira na planilha da qualidade.</p>`:'')+
    tabela('qual_'+vis+'_'+mostra,cols,rows,{...opt,porPagina:50,cls:'compacto fit',vazio:'Nenhum apontamento com esse filtro.'})}
/* ---- Eventos do módulo ---- */
const QPREF={qualind:'qind',qualprod:'qprod',qualdef:'qdef',pcpqual:'qual'};
function qualLeva(destino,extra){const de=QPREF[M.atual],para=QPREF[destino],L={};
  if(de&&para){if(M.ui['per_'+de])L['per_'+para]={...M.ui['per_'+de]};for(const s of ['_maq','_cli'])if(M.ui[de+s]!==undefined)L[para+s]=M.ui[de+s];if(M.ui['b_'+de])L['b_'+para]=M.ui['b_'+de]}
  M._levar={...L,...extra};location.hash='#'+destino}
document.addEventListener('click',e=>{const t=e.target.closest?.('[data-qab],[data-qdia],[data-qir],[data-qualcsv]');if(!t||!QUAL_TELAS.includes(M.atual))return;
  if(t.dataset.qab){const k=t.dataset.qab,v=t.dataset.qv;M.ui[k]=M.ui[k]===v?'':v;rerender();return}
  if(t.dataset.qdia){const [de,ate]=t.dataset.qdia.split('|');qualLeva('qualprod',de===ate?{qprod_vis:'dia',qprod_ab:de}:{qprod_vis:'dia',per_qprod:{de,ate,modo:'int'}});return}
  if(t.dataset.qir){const ex={[t.dataset.qabk]:t.dataset.qabv};if(t.dataset.qvis)ex[QPREF[t.dataset.qir]+'_vis']=t.dataset.qvis;if(t.dataset.qbusca)ex['b_'+QPREF[t.dataset.qir]]=t.dataset.qbusca;qualLeva(t.dataset.qir,ex);return}
  const x=M._qualExport;if(!x)return;const tira=s=>String(s??'').replace(/<[^>]*>/g,'');
  const val=(c,r)=>c.csv?c.csv(r):c.k==='ref'?qualRefTxt(r):c.k==='d'||c.k==='ult'?dt(r[c.k]):['pb','pr','pc','pp','acc'].includes(c.k)?(isFinite(r[c.k])?r[c.k]*100:''):c.k==='k'&&/^\d{4}-\d{2}-\d{2}$/.test(r.k)?dt(r.k):c.k==='st'?(r.nok?'Teste NOK':r.st||''):r[c.k];
  const lin=[x.cols.map(c=>c.l).join(';'),...x.rows.map(r=>x.cols.map(c=>{const v=val(c,r);return typeof v==='number'?String(Math.round(v*100)/100).replace('.',','):'"'+tira(v).replace(/"/g,'""')+'"'}).join(';'))];
  baixaCsv(x.nome+'.csv',String.fromCharCode(65279)+lin.join(String.fromCharCode(13,10)))});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&QUAL_TELAS.includes(M.atual)&&e.target.matches?.('[data-qab],[data-qdia],[data-qir]')){e.preventDefault();e.target.click()}});
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset?.qmeta)return;const v=+String(t.value).replace(/\s|%/g,'').replace(',','.');
  if(!isFinite(v)||v<=0||v>=100){toast('Meta inválida. Use um número entre 0 e 100, por exemplo 1,5.');t.blur();rerender();return}
  if(!S.db){toast('Sem conexão com a base.');return}
  try{await S.db.doc('config/qualidade').set({...(M.qualCfg||{}),metaRefugo:Math.round(v*100)/10000,em:new Date().toISOString(),por:S.perfil||''});t.blur();toast('Meta de refugo salva.')}catch{toast('Não foi possível salvar a meta.')}});
const RENDER={qualind:renderQualInd,qualprod:renderQualProd,qualdef:renderQualDef,pcpqual:renderPcpQual,tabpreco:renderTabPreco,home:renderHome,estoque:renderEstoque,estmov:renderEstMov,fpvenda:renderFpVenda,pcpvaeso:renderPcpVaeso,pcpprog:renderPcpProg,pcpmapa:renderPcpMapa,estrhist:renderEstrHist,custonf:renderCustoNf,formacao:renderFormacao,forn:renderForn,cfop:renderCfop,faturamento:renderFaturamento,clientes:renderClientes,produtos:renderProdutos,nfe:renderNfe,estrutura:renderEstrutura,roteiro:renderRoteiro,mc:renderMC,dre:renderDRE};
/* Telas em arquivo próprio (ex.: comercial.js) se registram aqui e usam os mesmos utilitários. */
M.registrar=(t,f)=>{RENDER[t]=f;if(M.atual===t)f()};Object.assign(M,{cardK,KICO,brl,num,pct,COLL,esperando,baixaCsv,ui,hojeISO});
M.atual=null;
M.vxPainelAtivo=()=>document.activeElement?.id==='vxQtd';
/* Só um item aberto por vez. */
const umaSo=(s,k)=>{const a=s.has(k);s.clear();if(!a)s.add(k)};
M.mostrar=t=>{if(t!==M.atual){if(M.atual==='pcpmapa')mapaFechar();const pmb=$('prgModalBox');if(pmb)pmb.innerHTML='';const fica={};for(const k of ['fat_cols2','mc_cols','mc_cols_v2'])if(M.ui[k]!==undefined)fica[k]=M.ui[k];M.ui={...fica,...(M._levar||{})};M._levar=null}M.atual=t;if(RENDER[t])RENDER[t]()};
function perMudou(){for(const k of Object.keys(M.ui))if(k.startsWith('tb_'))M.ui[k].pag=0;rerender()}
function rerender(){if(RENDER[M.atual]){const ae=document.activeElement,id=ae?.id,ss=ae?.selectionStart;RENDER[M.atual]();if(id){const n=document.getElementById(id);if(n&&n!==ae){n.focus();try{n.setSelectionRange(ss,ss)}catch{}}}}}
document.addEventListener('click',e=>{
  const t=e.target;
  const so=t.closest('button.sort[data-mt]');if(so){const st=ui('tb_'+so.dataset.mt,()=>({}));const k=so.dataset.mk;if(st.k===k)st.desc=!st.desc;else{st.k=k;st.desc=['q','total','preco','imp','nNotas','bruto','liq','mp','emb','inj','mc','mcp','custo','falta','saldo','ent','sai','valor','pecasHora','CAVIDADES','CICLO'].includes(k)}st.pag=0;rerender();document.querySelector(`button.sort[data-mt="${so.dataset.mt}"][data-mk="${k}"]`)?.focus();return}
  const pg=t.closest('[data-mp]');if(pg){const st=ui('tb_'+pg.dataset.mp,()=>({pag:0}));st.pag=Math.max(0,(st.pag||0)+(+pg.dataset.dir));rerender();return}
  const tf=t.closest('[data-trocaforn]');if(tf){ui('forn_edit',()=>new Set()).add(tf.dataset.trocaforn+'|'+tf.dataset.campo);rerender();return}
  const ic=t.closest('[data-ircfop]');if(ic){M._levar={b_cfop:ic.dataset.ircfop,cfop_lado:'123'.includes(String(ic.dataset.ircfop)[0])?'Entrada':'Saída'};location.hash='#cfop';return}
  const po=t.closest('[data-perop]');if(po){const k=po.dataset.perop,p=ui('per_'+k,()=>({}));if(po.dataset.tipo==='dias'){const n=+po.dataset.v,d=new Date();d.setDate(d.getDate()-n+1);Object.assign(p,{modo:'dias',n,de:isoD(d),ate:hojeISO})}else Object.assign(p,{modo:'ano',de:ano+'-01-01',ate:hojeISO});perMudou();return}
  const pa=t.closest('[data-peraplica]');if(pa){const k=pa.dataset.peraplica,de=$('perDe_'+k)?.value,at=$('perAte_'+k)?.value;if(!de||!at||de>at){toast('Informe a data inicial e a final, com a inicial antes da final.');return}Object.assign(ui('per_'+k,()=>({})),{modo:'int',de,ate:at});perMudou();return}
  const ir=t.closest('[data-ir]');if(ir){location.hash='#'+ir.dataset.ir;return}
  const us=t.closest('[data-uiset]');if(us){M.ui[us.dataset.uiset]=us.dataset.v;for(const k of Object.keys(M.ui))if(k.startsWith('tb_'))M.ui[k].pag=0;rerender();return}
  if(t.closest('#nfaExport')){exportaNfa();return}
  const nc=t.closest('[data-novacat]');if(nc){const inp=$('novaCat');const v=(inp?.value||'').trim();if(!v){inp?.focus();return}
    if(categorias().some(c=>c.toLowerCase()===v.toLowerCase())){toast('Essa classificação já existe.');return}
    if(!S.db){toast('Sem conexão com a base. A classificação não foi criada.');return}
    const lista=[...categorias(),v];S.db.doc('config/categorias').set({lista,em:new Date().toISOString()}).then(()=>{M.cats=lista;toast('Classificação criada: '+v+'.');rerender()}).catch(()=>toast('A classificação não foi criada. Tente novamente.'));return}
  const fv=t.closest('[data-fv]');if(fv){M.ui.fat_vis=fv.dataset.fv;rerender();return}
  const mv=t.closest('[data-mcv]');if(mv){M.ui.mc_vis=mv.dataset.mcv;rerender();return}
  if(t.closest('#mcExport')){exportaMC();return}
  if(t.closest('#fpvExcel')){exportaFpv();return}
  if(t.closest('#fatExcel')){exportaFatExcel();return}
  if(t.closest('#fatPdf')){exportaFatPdf();return}
  if(t.closest('#tpExcel')){exportaTpExcel();return}
  if(t.closest('#tpPdf')){exportaTpPdf();return}
  if(t.closest('#fpvPdf')){window.print();return}
  const fx=t.closest('[data-fpvexp]');if(fx){const s=ui('fpv_exp',()=>new Set());const k=fx.dataset.fpvexp;s.has(k)?s.delete(k):s.add(k);rerender();document.querySelector(`[data-fpvexp="${k}"]`)?.focus();return}
  const fq=t.closest('[data-fpvq]');if(fq){const [k,cod]=fq.dataset.fpvq.split('|');const a=M.ui.fpv_q;const abre=!(a&&a.k===k&&a.cod===cod);M.ui.fpv_q=abre?{k,cod}:null;M._fpvVolta=fq.dataset.fpvq;rerender();if(abre)document.querySelector('.fpv-gav .fpv-x')?.focus();return}
  if(t.closest('[data-fpvfecha]')){fpvFecha();return}
  const fe=t.closest('[data-fpvembl]');if(fe){salvaFicha(fe.dataset.fpvembl,{embSim:''},'Embalagem calculada de volta.');return}
  const fi=t.closest('[data-fpvinjl]');if(fi){const [cod,peca]=fi.dataset.fpvinjl.split('|');const io={...((M.form[cod]||{}).injOv||{})};delete io[peca];salvaFicha(cod,{injOv:io},'Cavidades e ciclo do roteiro de volta.');return}
  const fl=t.closest('[data-fpvlimpa]');if(fl){salvaFicha(fl.dataset.fpvlimpa,{precoSim:''},'Preço médio de volta.');return}
  const fm=t.closest('[data-fpvmodo]');if(fm){salvaFpv({modo:fm.dataset.fpvmodo});return}
  if(t.closest('input,select'))return;
  const eq=t.closest('tr[data-estq]');if(eq){umaSo(ui('estq_open',()=>new Set()),eq.dataset.estq);rerender();return}
  const fn=t.closest('tr[data-fatnota]');if(fn){umaSo(ui('fatn_open',()=>new Set()),fn.dataset.fatnota);rerender();return}
  const fc=t.closest('[data-fatbar]');if(fc){const [de,ate,mes]=fc.dataset.fatbar.split('|');Object.assign(ui('per_fat',()=>({})),mes?{modo:'mes',de,ate}:{modo:'int',de,ate});M.ui.fat_vis='notas';perMudou();document.querySelector('#v-faturamento .seg[aria-label="Visão"]')?.scrollIntoView({block:'start',behavior:'smooth'});return}
  const no=t.closest('tr[data-nfopen]');if(no){const s=ui('nfa_open',()=>new Set());const k=no.dataset.nfopen;umaSo(s,k);rerender();return}
  const ve=t.closest('[data-vxenc]');if(ve){vxEncerrar(ve.dataset.vxenc);return}
  /* Liberar etiquetas (02/12/2026): manda para o Gestão Vaeso pela função pks-vaeso (ação liberar). */
  const rv=t.closest('[data-romvisto]');if(rv){romVisto(rv.dataset.romvisto);return}
  const vq=t.closest('[data-vxetq]');if(vq){if(typeof podeVer==='function'&&!podeVer('pcpetiq'))return;vxLiberar(vq.dataset.vxetq,vq.dataset.vxetqk||'');return}
  const pr=t.closest('[data-prt]');if(pr){marcaProtheus(pr.dataset.prt,true);return}
  const pv=t.closest('[data-prtvolta]');if(pv){marcaProtheus(pv.dataset.prtvolta,false);return}
  const vr=t.closest('[data-vxord]');if(vr){umaSo(ui('vx_ord',()=>new Set()),vr.dataset.vxord);ui('vx_open',()=>new Set()).clear();ui('vx_fimab',()=>new Set()).clear();M.ui.vx_modo='';M.vxErro='';M.vxVal='';rerender();document.querySelector(`[data-vxord="${CSS.escape(vr.dataset.vxord)}"]`)?.focus();return}
  const vf=t.closest('tr[data-vxfim]');if(vf){umaSo(ui('vx_fimab',()=>new Set()),vf.dataset.vxfim);rerender();document.querySelector(`tr[data-vxfim="${CSS.escape(vf.dataset.vxfim)}"]`)?.focus();return}
  const vo=t.closest('[data-vxopen]');if(vo){umaSo(ui('vx_open',()=>new Set()),vo.dataset.vxopen);M.ui.vx_modo='';M.vxErro='';M.vxVal='';rerender();return}
  const vm=t.closest('[data-vxmodo]');if(vm){M.ui.vx_modo=vm.dataset.vxmodo;M.vxErro='';M.vxFoco=true;rerender();return}
  const vk=t.closest('[data-vxok]');if(vk){vxEnviar(vk.dataset.vxok,'confirmar',vk.dataset.conf);return}
  const vd=t.closest('[data-vxdesf]');if(vd){if(confirm('Desfazer a confirmação deste item na Vaeso?'))vxEnviar(vd.dataset.vxdesf,'desfazer');return}
  const cn=t.closest('[data-cnfopen]');if(cn){const s=ui('cnf_open',()=>new Set());const k=cn.dataset.cnfopen;umaSo(s,k);rerender();return}
  if(t.closest('#cnfExcel')){exportaCnf();return}
  if(t.closest('#cnfPrint')){window.print();return}
  const fe2=t.closest('[data-fpest]');if(fe2){M._levar={b_est:fe2.dataset.fpest};location.hash='#estrutura';return}
  const fo=t.closest('[data-fpopen]');if(fo){const s=ui('fp_open',()=>new Set());const k=fo.dataset.fpopen;umaSo(s,k);rerender();return}
  const ef=t.closest('[data-estfech]');if(ef){const s=ui('est_fech',()=>new Set()),k=ef.dataset.estfech;s.has(k)?s.delete(k):s.add(k);rerender();return}
  const er=t.closest('tr[data-est]');if(er){const s=ui('est_open',()=>new Set());const k=er.dataset.est;umaSo(s,k);rerender();return}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&M.atual==='fpvenda'&&M.ui.fpv_q){fpvFecha();return}if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('tr[data-est],tr[data-nfopen],tr[data-fatnota],tr[data-estq],[data-fatbar],[data-vxord],tr[data-vxfim],[data-fpopen],[data-cnfopen],td[data-fpvq]')){e.preventDefault();e.target.click()}});
document.addEventListener('change',async e=>{
  const t=e.target;
  if(t.dataset.fpvpreco){const raw=t.value.trim();const v=raw===''?'':+raw.replace(/\./g,'').replace(',','.');if(raw!==''&&!(isFinite(v)&&v>0)){toast('Preço inválido. Use números, por exemplo 12,50.');return}salvaFicha(t.dataset.fpvpreco,{precoSim:v},v===''?'Preço médio de volta.':'Preço para simular salvo.');return}
  if(t.dataset.fpvprem){const k=t.dataset.fpvprem,raw=t.value.trim();const v=raw===''?'':+(k==='horaMaq'?raw.replace(/\./g,''):raw).replace(',','.');if(raw!==''&&!(isFinite(v)&&v>=0&&(k==='horaMaq'?v<100000:v<100))){toast(k==='horaMaq'?'Valor inválido.':'Percentual inválido.');return}salvaFpv({[k]:v});return}
  if(t.dataset.prodlinha){const c=t.dataset.prodlinha,v=t.value==='fora'?'fora':'linha';if(!S.db){toast('Sem conexão com a base. Não foi salvo.');rerender();return}
    const antes=(M.prodLinha||{})[c];M.prodLinha={...(M.prodLinha||{}),[c]:{linha:v,em:new Date().toISOString(),por:S.nome||S.perfil||''}};
    S.db.doc('prodlinha/'+c).set(M.prodLinha[c]).then(()=>{toast(v==='fora'?'Produto marcado como fora de linha.':'Produto marcado como de linha.');rerender()}).catch(()=>{M.prodLinha={...M.prodLinha,[c]:antes};toast('Não foi possível salvar. Tente novamente.');rerender()});return}
  const numBr=raw=>raw===''?'':+raw.replace(/\./g,'').replace(',','.');
  if(t.dataset.fpvkg){const v=numBr(t.value.trim());if(v!==''&&!(isFinite(v)&&v>=0)){toast('Valor inválido. Use números, por exemplo 12,50.');return}const m={...(fpvPrem().mpKg)};if(v==='')delete m[t.dataset.fpvkg];else m[t.dataset.fpvkg]=v;salvaFpv({mpKg:m});return}
  if(t.dataset.fpvemb){const v=numBr(t.value.trim());if(v!==''&&!(isFinite(v)&&v>=0)){toast('Valor inválido. Use números, por exemplo 0,05.');return}salvaFicha(t.dataset.fpvemb,{embSim:v},v===''?'Embalagem calculada de volta.':'Embalagem salva.');return}
  if(t.dataset.fpvinj){const [cod,peca,campo]=t.dataset.fpvinj.split('|');const v=numBr(t.value.trim());if(v!==''&&!(isFinite(v)&&v>0)){toast('Valor inválido.');return}const io={...((M.form[cod]||{}).injOv||{})};io[peca]={...(io[peca]||{}),[campo]:v};salvaFicha(cod,{injOv:io},'Processo salvo.');return}
  if(t.dataset.fpmp){const c=t.dataset.fpmp;salvaFicha(c,{mp:{...((M.form[c]||{}).mp||{}),[t.dataset.key]:t.value}});return}
  if(t.dataset.fpf){const v=t.dataset.campo==='tipo'?t.value:Math.max(0,Math.round(+t.value||0));salvaFicha(t.dataset.fpf,{[t.dataset.campo]:v});return}
  if(t.dataset.fpm){const v=Math.max(0,Math.min(90,+String(t.value).replace(',','.')||0));M.ui.fp_margem=v;rerender();return}
  if(t.dataset.permes){if(!t.value)return;const m=t.value,f=new Date(+m.slice(0,4),+m.slice(5,7),0);Object.assign(ui('per_'+t.dataset.permes,()=>({})),{modo:'mes',de:m+'-01',ate:isoD(f)});perMudou();return}
  if(t.dataset.per){const p=ui('per_'+t.dataset.per,()=>({}));p[t.dataset.lado]=t.value;for(const k of Object.keys(M.ui))if(k.startsWith('tb_'))M.ui[k].pag=0;rerender();return}
  if(t.dataset.uichk){M.ui[t.dataset.uichk]=t.checked;for(const k of Object.keys(M.ui))if(k.startsWith('tb_'))M.ui[k].pag=0;rerender();return}
  if(t.dataset.mf){M.ui[t.dataset.mf]=t.value;for(const k of Object.keys(M.ui))if(k.startsWith('tb_'))M.ui[k].pag=0;rerender();return}
  if(t.dataset.cls){if(!S.db){toast('Sem conexão com a base. A classificação não foi salva.');return}
    const id=t.dataset.cls+'_'+t.dataset.id;const atual={...(M.classif[id]||{}),[t.dataset.campo]:t.value,em:new Date().toISOString()};
    M.classif[id]=atual;t.className='clsel '+t.value;
    try{await S.db.doc('classif/'+id.replace(/[^A-Za-z0-9_:.-]/g,'-')).set(atual);toast('Classificação salva.')}catch{toast('A classificação não foi salva. Tente novamente.')}return}
  if(t.dataset.fatcol){const v=ui('fat_cols2',()=>new Set());t.checked?v.add(t.dataset.fatcol):v.delete(t.dataset.fatcol);rerender();document.querySelector('details.colsel')?.setAttribute('open','');return}
  if(t.dataset.mccol){const v=ui('mc_cols',()=>new Set());t.checked?v.add(t.dataset.mccol):v.delete(t.dataset.mccol);rerender();document.querySelector('details.colsel')?.setAttribute('open','');return}
  if(t.dataset.cfg){const raw=t.value.trim();const v=raw===''?'':+raw.replace(',','.');if(raw!==''&&!isFinite(v)){toast('Valor inválido.');return}
    if(!S.db){toast('Sem conexão com a base.');return}
    try{await S.db.doc('config/contabilidade').set({...(M.config||{}),[t.dataset.cfg]:v,em:new Date().toISOString()});toast('Percentual salvo.')}catch{toast('Não foi possível salvar.')}return}
  if(t.dataset.itcampo){const cod=t.dataset.cod;if(!S.db){toast('Sem conexão com a base. O item não foi salvo.');return}
    const atual={...(M.custosManuais[cod]||{}),[t.dataset.itcampo]:t.value.trim(),em:new Date().toISOString()};M.custosManuais[cod]=atual;
    try{await S.db.doc('custos/'+cod).set(atual);toast('Item salvo.')}catch{toast('O item não foi salvo. Tente novamente.')}return}
  if(t.dataset.custo){const cod=t.dataset.custo;const raw=t.value.trim();const v=raw===''?null:+raw.replace(/\./g,'').replace(',','.');
    if(raw!==''&&!isFinite(v)){toast('Valor inválido. Use números, por exemplo 12,50.');return}
    if(!S.db){toast('Sem conexão com a base. O custo não foi salvo.');return}
    try{await S.db.doc('custos/'+cod).set({...(M.custosManuais[cod]||{}),valor:v,em:new Date().toISOString()});toast(v===null?'Custo manual removido.':'Custo salvo.')}catch{toast('O custo não foi salvo. Tente novamente.')}return}
  if(t.dataset.dre){const raw=t.value.trim();const v=raw===''?'':+raw.replace(/\./g,'').replace(',','.');if(raw!==''&&!isFinite(v)){toast('Valor inválido.');return}
    if(!S.db){toast('Sem conexão com a base.');return}
    const ch=t.dataset.dch;const atual={...(M.dreValores[ch]||{}),[t.dataset.dre]:v};
    try{await S.db.doc('dre/'+ch.replace(/[^0-9_-]/g,'')).set(atual);toast('Valor salvo.')}catch{toast('Não foi possível salvar.')}return}
});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset?.mb){M.ui['b_'+t.dataset.mb]=t.value;const k='tb_'+({fat:'fat_'+ui('fat_vis','itens'),fpv:'',est:'est',rot:'rot',nfe:'nfa',cli:'cli',prod:'prod',mc:'mc',forn:'forn',cfop:'cfop'}[t.dataset.mb]||'');if(M.ui[k])M.ui[k].pag=0;clearTimeout(M._t);M._t=setTimeout(rerender,180)}});

/* custos manuais e DRE salvos no banco */
(function esperaDb(){if(!S.db){setTimeout(esperaDb,500);return}
  S.db.collection('custos').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.custosManuais=o;if(['estrutura','mc','dre','produtos','formacao','custonf','fpvenda'].includes(M.atual)&&!(document.activeElement?.dataset?.custo)&&!(document.activeElement?.dataset?.itcampo))rerender()},()=>{});
  S.db.collection('prodlinha').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.prodLinha=o;if(['produtos','estoque','pcpprog'].includes(M.atual)&&!document.activeElement?.dataset?.prodlinha&&!document.activeElement?.dataset?.prgq)rerender()},()=>{});
  S.db.collection('formacao').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.form=o;if((M.atual==='formacao'||M.atual==='fpvenda')&&!document.activeElement?.dataset?.fpf&&!document.activeElement?.dataset?.fpmp&&!document.activeElement?.dataset?.fpvpreco&&!document.activeElement?.dataset?.fpvemb&&!document.activeElement?.dataset?.fpvinj)rerender()},()=>{});
  S.db.collection('classif').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.classif=o;if(!document.activeElement?.dataset?.cls)rerender()},()=>{});
  S.db.doc('config/categorias').onSnapshot(s=>{M.cats=s.exists?(s.data().lista||[]):[];if(['forn','nfe'].includes(M.atual))rerender()},()=>{});
  S.db.collection('vaeso_ops').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.vxOps=o;M.vxPronto=true;if(['estoque','estmov'].includes(M.atual)||M.atual==='pcpvaeso'&&!M.vxPainelAtivo())rerender()},()=>{M.vxPronto=true;if(['pcpvaeso','estoque','estmov'].includes(M.atual))rerender()});
  S.db.collection('vaeso_prod').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.vxProd=o;if(M.atual==='pcpvaeso'&&!M.vxPainelAtivo())rerender()},()=>{});
  S.db.collection('estoque_mov').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.estMov=o;M.movPronto=true;if(['estoque','estmov','pcpvaeso'].includes(M.atual))rerender()},()=>{M.movPronto=true;if(['estoque','estmov','pcpvaeso'].includes(M.atual))rerender()});
  M.carregarPessoas(S.db);
  S.db.collection('protheus_apont').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.prtApont=o;M.prtPronto=true;if(M.atual==='pcpvaeso'&&!M.vxPainelAtivo())rerender()},()=>{M.prtPronto=true;if(M.atual==='pcpvaeso')rerender()});
  S.db.collection('pcp_op').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.vxOpPks=o;if(M.atual==='pcpvaeso'&&!M.vxPainelAtivo()&&!M.vxOpEd)rerender()},()=>{});
  S.db.collection('pcp_linhas').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.vxLin=o;if(M.atual==='pcpvaeso'&&!M.vxPainelAtivo())rerender()},()=>{});
  S.db.collection('pcp_prog').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.prgSalvas=o;if(M.atual==='pcpprog'&&!document.activeElement?.dataset?.prgq&&document.activeElement?.id!=='prg_nome')rerender()},()=>{});
  const estrFoco=()=>document.activeElement?.dataset?.prged||document.activeElement?.dataset?.prgq;
  S.db.collection('estr_peso').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.estrPeso=o;estrAplica();if(['estrutura','roteiro','formacao','fpvenda','mc','pcpprog'].includes(M.atual)&&!estrFoco())rerender()},()=>{});
  S.db.collection('estr_proc').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.estrProc=o;estrAplica();if(['estrutura','roteiro','formacao','fpvenda','mc','pcpprog'].includes(M.atual)&&!estrFoco())rerender()},()=>{});
  S.db.collection('estr_item').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.estrItem=o;estrAplica();if(['estrutura','roteiro','formacao','fpvenda','mc','pcpprog'].includes(M.atual)&&!estrFoco()&&!document.activeElement?.closest?.('#estForm'))rerender()},()=>{});
  S.db.collection('estr_mov').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.estrMov=o;M.estrMovPronto=true;if(M.atual==='estrhist')rerender()},()=>{M.estrMovPronto=true;if(M.atual==='estrhist')rerender()});
  S.db.collection('pcp_mptipo').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.prgTipos=o;if(M.atual==='pcpprog'&&!document.activeElement?.dataset?.prgq&&document.activeElement?.id!=='prg_nome')rerender()},()=>{});
  S.db.collection('vaeso_rom').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.vxRom=o;if(M.atual==='pcpvaeso'&&!M.vxPainelAtivo())rerender()},()=>{});
  S.db.doc('meta/vaeso_sync').onSnapshot(s=>{M.vxMeta=s.exists?s.data():null;if(M.atual==='pcpvaeso'&&!M.vxPainelAtivo())rerender()},()=>{});
  S.db.doc('config/contabilidade').onSnapshot(s=>{M.config=s.exists?s.data():{};if(['mc','dre','fpvenda'].includes(M.atual)&&!(document.activeElement?.dataset?.cfg))rerender()},()=>{});
  S.db.doc('config/fpvenda').onSnapshot(s=>{M.fpv=s.exists?s.data():{};if(M.atual==='fpvenda'&&!document.activeElement?.dataset?.fpvprem&&!document.activeElement?.dataset?.fpvkg)rerender()},()=>{});
  S.db.collection('dre').onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());M.dreValores=o;if(M.atual==='dre'&&!(document.activeElement?.dataset?.dre))rerender()},()=>{});
})();
})();
/* Abre o módulo da URL ao carregar. */
setTimeout(()=>{const t=location.hash.slice(1)||'home';if(window.MOD&&t)window.MOD.mostrar(t)},0);

