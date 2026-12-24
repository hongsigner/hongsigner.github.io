// Generate a VitePress site from the public Obsidian notes next to this script.
// The source notes are never rewritten. Keep private material outside this folder.
import { readFileSync as read, writeFileSync as write, readdirSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parse } from 'yaml'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const base = 'https://hongsigner.github.io'
const paths = new Map(Object.entries({
  '유전자 검사 원리 MOC':'index', '질환과 역학 MOC':'epidemiology',
  'SNP':'snp', '유전자 칩':'genotyping-array', '임퓨테이션':'imputation',
  'GWAS':'gwas', '오즈비':'odds-ratio', '로그':'logarithm', '다유전자 위험점수':'prs',
  '신경교종':'glioma', '뇌전증':'epilepsy', '유병률과 발병률':'prevalence-incidence',
  '수용체':'receptor','유전 변이와 유전자 발현':'variant-expression','NGS':'ngs', 'p값':'p-value','교모세포종':'glioblastoma','IDH 변이':'idh','1p19q 동시결손':'1p19q'
}))
// Check normalized names without publishing the literal terms.
const restricted = new Set(["66058efcefdbeb63c6e54ed24d761ff488f0531b37818e1037cb92e4009a0a97","c0cbe0bec540daad3f50fd169faa42a3e2b9badf075a22019754516a4624eb1d","8195297070e94f9950bbac0c1109df450ec7ac03e71a9d2953483d05a5d8648b","78eecc8b9a1cd8e872b83c96155b59311b3f927d63bac36b3669b1e0b4fc724a"])
function containsRestrictedName(value) {
  const text=value.normalize('NFKC').toLowerCase().replace(/[^가-힣a-z]/gu,'')
  for (const size of [4,8]) {
    for(let i=0;i<=text.length-size;i++){
      const word=text.slice(i,i+size)
      if (!(size===4 ? /^[가-힣]+$/ : /^[a-z]+$/).test(word)) continue
      if(restricted.has(createHash('sha256').update(word).digest('hex'))) return true
    }
  }
  return false
}
const pages = new Map(), byName = new Map(), pending = new Set()
const key = s => s.normalize('NFC').toLowerCase().trim()
for (const f of readdirSync('.', {withFileTypes:true})) {
  if (!f.isFile() || !f.name.endsWith('.md') || f.name.startsWith('.')) continue
  const name = f.name.slice(0,-3).normalize('NFC')
  if (/^(AGENTS|CLAUDE|README|MOC_정리_기준|개념 노트 템플릿)$/i.test(name)) continue
  const raw = read(f.name,'utf8').normalize('NFC').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  const header = raw.match(/^---\n([\s\S]*?)\n---(?:\n|$)/)
  if (containsRestrictedName(name+raw) || /자사|당사|패스웨이|고객|비공개|리포트 기획|내부 기획|%%|<!--|010[- ]?\d{4}[- ]?\d{4}/i.test(raw)) throw Error('Publication review required')
  const meta = header ? parse(header[1]) || {} : {}
  const body = raw.slice(header?.[0].length || 0).trim()
  if (!body || meta.publish === false || meta.draft || meta.private) continue
  const date = name.match(/^\d{4}-\d\d-\d\d(?= )/)?.[0]
  const market = meta.kind === 'market'
  if (market && !date) throw Error('Market issue date missing')
  const slug = paths.get(name) || (date ? (market ? 'market-' : 'study-')+date : 'note-'+createHash('sha256').update(name).digest('hex').slice(0,12))
  if (pages.has(slug) || byName.has(key(name))) throw Error('Duplicate note: '+name)
  const aliases = [].concat(meta.aliases || []).filter(a=>typeof a==='string')
  const title = name.replace(/ MOC$/,'').replace(/^\d{4}-\d\d-\d\d /,'')
  const page = {name, slug, title, aliases, date, market, body, moc:name.endsWith(' MOC')}
  pages.set(slug,page)
  byName.set(key(name),page)
}
if (!pages.has('index')) throw Error('Missing the main MOC')
const all = [...pages.values()]
for (const p of all) for (const alias of p.aliases) if(!byName.has(key(alias))) byName.set(key(alias),p)
const concepts = all.filter(p=>!p.date && !p.moc)
const markets = all.filter(p=>p.market).sort((a,b)=>b.date.localeCompare(a.date))
const history = all.filter(p=>p.date && !p.market).sort((a,b)=>b.date.localeCompare(a.date))
const title = p => p.slug==='prs' ? '다유전자 위험점수 (PRS)' : p.title
const link = (p,label=title(p),hash='') => '['+label+']('+(p.slug==='index'?'/':'./'+p.slug+'.md')+hash+')'
const item = (p,text=title(p)) => ({text,link:p.slug==='index'?'/':'/'+p.slug})
const sidebar = []
for (const moc of all.filter(p=>p.moc).sort((a,b)=>Number(b.slug==='index')-Number(a.slug==='index'))) {
  const groups = []
  for (const part of moc.body.split(/^## /m).slice(1)) {
    const [heading,...lines] = part.split('\n')
    if (!/^\d+\.\s/.test(heading)) continue
    const found = new Set()
    for (const [,ref] of lines.join('\n').matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/g)) {
      const p = byName.get(key(ref.split('/').at(-1).replace(/\.md$/i,'')))
      if (p && !p.date && !p.moc) found.add(p)
    }
    if (found.size) groups.push({text:heading.trim(),items:[...found].map(p=>item(p))})
  }
  sidebar.push({...item(moc),collapsed:false,items:groups})
}
sidebar.push({text:'개념 사전',link:'/glossary'})
sidebar.push({text:'학습 기록',link:'/journal',collapsed:false,items:history.map(p=>item(p,p.date+'  '+p.title))})


sidebar.push({text:'시장 동향',link:'/market',collapsed:true,items:markets.map(p=>item(p,p.date+'  '+p.title))})
const learningGoals = `## 학습 목표

- 검사 결과가 어떤 과정을 거쳐 만들어지는지 설명할 수 있다.
- 연구 결과가 어디까지 신뢰할 만한지 판단할 수 있다.
- 검사 결과가 의미하는 것과 의미하지 않는 것을 구분할 수 있다.
- 일반인이 오해하지 않도록 정보를 설계할 수 있다.
- 연구원과 대화할 때 적절한 질문을 할 수 있다.`
const homeHeading = '프로덕트 디자이너가 공부하는 **유전자 검사**'
const introduction = '유전자 검사에 대한 궁금증에서 출발해, 질문하고 답을 찾아가는 과정에서 배운 유전학 개념과 검사 원리를 정리합니다.'
const config = {
  lang:'ko-KR', title:'유전자 검사 노트', description:'프로덕트 디자이너의 유전자 검사 학습 노트입니다. '+introduction,
  head:[['link',{rel:'icon',type:'image/svg+xml',href:'/study-icon.svg'}]],
  sitemap:{hostname:base}, cleanUrls:false, lastUpdated:false,
  themeConfig:{
    logo:{light:'/study-icon.svg',dark:'/study-icon.svg',alt:''}, sidebar,
    nav:[{text:'검사 원리',link:'/'},{text:'개념 사전',link:'/glossary'},{text:'학습 기록',link:'/journal'},{text:'시장 동향',link:'/market'}],
    outline:{label:'이 문서의 목차',level:[2,3]},
    docFooter:{prev:'이전 문서',next:'다음 문서'},sidebarMenuLabel:'메뉴',returnToTopLabel:'맨 위로',
    darkModeSwitchLabel:'테마',darkModeSwitchTitle:'어두운 테마로 변경',lightModeSwitchTitle:'밝은 테마로 변경',
    notFound:{title:'문서를 찾을 수 없습니다',quote:'주제별 목차 또는 검색에서 관련 내용을 찾아보세요.',linkLabel:'첫 화면',linkText:'첫 화면으로'},
    search:{provider:'local',options:{
      miniSearch:{searchOptions:{prefix:true,fuzzy:0.15,boost:{title:5,titles:2,text:1}}},
      locales:{root:{translations:{
        button:{buttonText:'문서 검색',buttonAriaLabel:'문서 검색'},
        modal:{displayDetails:'자세히 보기',resetButtonTitle:'검색어 지우기',backButtonTitle:'검색 닫기',noResultsText:'검색 결과가 없습니다',
        footer:{selectText:'선택',selectKeyAriaLabel:'엔터',navigateText:'이동',navigateUpKeyAriaLabel:'위쪽 화살표',navigateDownKeyAriaLabel:'아래쪽 화살표',closeText:'닫기',closeKeyAriaLabel:'Esc'}}
      }}}
    }}
  }
}
// Keep the default VitePress layout, with the same primary tokens for links and the mark.
const primary600 = '#0F6762'
const primary = '#43B3AE'
const brandCSS = `
:root {
  --vp-c-brand-1: ${primary600};
  --vp-c-brand-2: #295654;
  --vp-c-brand-3: var(--vp-c-brand-1);
  --vp-c-brand-soft: rgba(15, 103, 98, .11);
}
:root.dark {
  --vp-c-brand-1: ${primary};
  --vp-c-brand-2: #79CDC7;
  --vp-c-brand-soft: rgba(67, 179, 174, .14);
  --vp-button-brand-text: #102D2B;
  --vp-button-brand-hover-text: #102D2B;
  --vp-button-brand-active-text: #102D2B;
  --vp-local-search-highlight-text: #102D2B;
}
html:lang(ko) body,
html:lang(ko) :where(h1, h2, h3, h4, h5, h6, p, li, th, td, button, input, textarea) {
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.vp-doc h1 {
  text-wrap: balance;
}
.vp-doc h1 strong {
  color: var(--vp-c-brand-1);
  white-space: nowrap;
  font-weight: inherit;
}
.vp-doc h1 + p {
  text-wrap: pretty;
}
`
// Apply narrow corrections to old sentences in the public copy only.
const readings={
  snp:['MedlinePlus · 단일염기다형성','https://medlineplus.gov/genetics/understanding/genomicresearch/snp/'],
  gwas:['NHGRI · 전장유전체 연관분석','https://www.genome.gov/genetics-glossary/Genome-Wide-Association-Studies-GWAS'],
  prs:['NHGRI · 다유전자 위험점수','https://www.genome.gov/Health/Genomics-and-Medicine/Polygenic-risk-scores'],
  'odds-ratio':['CDC · 연관성 지표의 해석','https://www.cdc.gov/field-epi-manual/php/chapters/analyze-interpret-data.html'],
  epilepsy:['국제뇌전증연맹 · 뇌전증의 정의','https://www.ilae.org/guidelines/definition-and-classification/definition-of-epilepsy-2014'],
  glioma:['미국 국립암연구소 · 중추신경계 종양','https://www.cancer.gov/types/brain/hp/adult-brain-treatment-pdq'],
  'genotyping-array':['NHGRI · 유전체 검사 결과의 이해','https://www.genome.gov/sites/default/files/media/files/2020-04/Guide_to_Interpreting_Genomic_Reports_Toolkit.pdf']
}
function clarify(s, slug) {
  if(slug==='index') s=s.replace('유전자 검사가 DNA를 읽고 질병 위험도를 계산하기까지의 흐름을 따라가는 목차.','')
    .replace('정해진 자리를 한 번에 싸고 빠르게','미리 정한 여러 자리를 한 번에 읽는 기술')
    .replace('칩이 안 읽은 자리를 추정해 채우기','칩이 읽지 않은 자리의 유전형을 추정하는 방법')
    .replace('전체를 빠짐없이 (비교 대상, 아직 노트 없음)','검사 목적에 따라 선택한 영역의 염기서열을 읽는 기술')
    .replace('우연인지 확인하는 기준 (아직 노트 없음)','관찰한 결과를 통계적으로 해석하는 지표')
    .replace('환자와 비환자 비교 연구','유전 변이와 질병 사이의 연관성을 찾는 연구')
    .replace('변이 하나의 영향력을 재는 값','두 집단의 오즈를 비교한 값')
    .replace('개수 × 가중치의 합 → 백분위 → 위험도','각 변이의 가중치를 반영한 점수와 백분위 해석')
  if(slug==='snp') s=s.replace('어떤 자리가 A인 사람은 카페인 분해가 빠르고, G인 사람은 느리다.','한 위치에서 한쪽 염색체에 A, 다른 쪽에 G가 관찰되면 A/G로 기록한다. 이 표기만으로 개인의 특성을 단정할 수는 없다.')
  if(slug==='gwas') s=s.replace('빼고 순수한 변이 효과만 남긴다','보정해 이들 요인의 영향을 줄인다').replace('"확실한 연관"으로 인정','통계적으로 유의한 연관으로 본다')
  if(slug==='genotyping-array') s=s.replace('책을 처음부터 끝까지 다 읽기 (빠짐없지만 비쌈)','검사 범위로 정한 장이나 책 전체의 글자를 순서대로 읽기')
  if(slug==='prs') s=s.replace('헌팅턴병이나 일부 BRCA 관련 유방암처럼 유전자 하나로 거의 결정되는 질병도 있다.','헌팅턴병처럼 한 유전자의 변이가 큰 영향을 미치는 질병도 있다. BRCA1·BRCA2의 병적 변이는 일부 암의 위험을 높이지만 발병 여부를 확정하지는 않는다.')
    .replace('그래서 PRS가 높으면 검진을 더 일찍, 더 자주 받는 식으로 쓴다.','검진 시기와 주기는 PRS만으로 결정할 수 없다. 연령, 가족력 및 임상 정보를 함께 고려해 의료진과 상의한다.')
    .replace('4. **비교하기**: 점수 자체는 의미가 없다. 같은 조상 배경의 기준 집단 분포와 비교한다','4. **비교하기** — 적합한 기준 집단의 점수 분포와 비교한다. 아래 숫자는 각각 다른 지표의 예시다. 백분위에서 절대 발병 확률이 바로 산출되지는 않는다.')
    .replace('보통 이 백분위 구간을 나눈 것','검사별 분류 기준에 따라 달라진다')
  if(slug==='odds-ratio') s=s.replace('→ "G가 하나 늘 때마다 발병 오즈가 약 1.29배"','이 예시에서 환자군의 G 대 A 오즈는 비환자군의 약 1.29배다. 개인의 발병 확률이 1.29배라는 뜻은 아니다.')
  if(slug==='epilepsy') s=s.replace('24시간 이상 간격으로 2회 이상','24시간이 넘는 간격으로 2회 이상').replace('또는 한 번이라도 재발 위험이 높다고 판단될 때 (뇌파나 MRI 이상 등)','한 번의 비유발 발작 후 향후 10년 내 재발 위험이 60% 이상으로 평가되거나, 뇌전증 증후군으로 진단된 경우도 포함한다.')
  if(slug==='glioma') s=s.replace('**미만성** 신경교종. 주변 뇌 조직으로 스며들 듯 퍼져서 암으로 본다','미만성 신경교종은 주변 조직에 스며들며 자랄 수 있다. 등급과 유형은 조직 소견과 분자 특성을 함께 고려해 구분한다')
  return s.replace(/\(아직 노트 없음\)/g,'').replace(/^## 출처$/gm,'## 학습 출처')
}
function convert(p) {
  let s=clarify(p.body.replace(/^# [^\n]+\n+/,'').trim(),p.slug)
  s=s.replaceAll('<','&lt;').replaceAll('{{','&#123;&#123;')
  return s.replace(/\[\[([^\]\n]+)\]\]/g,(full,raw)=>{
    const [path,alias]=raw.replace(/\\\|/g,'|').split('|')
    const [ref,heading]=path.split('#')
    const short=ref.split('/').at(-1).replace(/\.md$/i,'').trim()
    const target=short?byName.get(key(short)):p
    const label=alias || (target?.moc ? target.title : short) || heading
    if (!target) {if(!paths.has(short)) throw Error('Unreviewed link');pending.add(short);return label}
    const section=heading?.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s+/g,'-')
    return link(target,label,section?'#'+section.normalize('NFD'):'')
  })
}
const docs = new Map()
for(const p of all){
  const src=readings[p.slug]
  const lines=['# '+(p.slug==='index'?homeHeading:title(p))]
  if(p.slug==='index'){
    const prs=pages.get('prs')
    const example=link(prs,'**상위 10%**')
    lines.push('검사 결과지에 적힌 ‘'+example+'’는 누구와 비교한 숫자일까요?  \n'+introduction)
    lines.push(learningGoals)
  }
  if(p.date) lines.push((p.market?'[시장 동향](./market.md) · ':'학습 기록 · ')+p.date)
  if(!p.moc && p.aliases.length) lines.push(p.aliases.join(' · '))
  let body=convert(p)
  if(p.slug==='index'){
    body=body.replace(/\n## 다음에 배울 것\n- NGS\n- p값\n/,'\n')
      .replace(/\n- (NGS|p값) — [^\n]+/g,'')
  }
  if(p.slug==='epidemiology') body=body.replace(/\n  - (교모세포종|IDH 변이) — [^\n]+/g,'')
  lines.push(body)
  if(p.moc){
    const next=[...p.body.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)].map(m=>m[1]).filter(n=>!byName.has(key(n)))
    if(next.length)lines.push('::: info 다음 학습 주제\n'+[...new Set(next)].join(' · ')+'\n:::')
  }
  if(src)lines.push('더 읽기 · ['+src[0]+']('+src[1]+')')
  if(p.slug==='prs')lines.push('[미국 국립암연구소 · BRCA 유전자와 암 위험](https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet)')
  if(p.moc||['prs','epilepsy','glioma'].includes(p.slug))lines.push('---\n\n개인 학습을 위해 정리한 자료입니다. 검사 결과 해석과 진료에 관한 결정은 의료진과 상의하세요.')
  docs.set(p.slug,lines.filter(Boolean).join('\n\n'))
}
docs.set('glossary',['# 개념 사전','이름과 약어로 개념을 찾아보세요. 본문까지 검색하려면 **문서 검색**을 이용하세요.','| 개념 | 다른 이름과 영문 표기 |\n|---|---|\n'+concepts.sort((a,b)=>a.name.localeCompare(b.name,'ko')).map(p=>'| '+link(p,p.title)+' | '+p.aliases.join(' · ')+' |').join('\n')].join('\n\n'))
docs.set('journal',['# 학습 기록','질문과 관련 개념을 날짜별로 모았습니다.',...history.map(p=>'## '+p.date+'\n\n'+link(p)+'\n\n'+(convert(p).split('## 오늘 한 질문')[1]?.split('\n## ')[0].trim() || ''))].join('\n\n'))
docs.set('market',[
  '# 시장 동향',
  '한국과 일본의 유전자 검사와 구강 미생물 검사 소식을 살펴봅니다. 날짜는 각 호의 발행일이며, 발표일과 시행일은 본문에 구분해 적었습니다.',
  ...markets.map(p=>'## '+p.date+'\n\n**'+link(p)+'**\n\n'+convert(p).split('\n\n')[0])
].join('\n\n'))
if(process.argv.includes('--check')){
  const dist='site/.vitepress/dist/'
  let checked=0
  for(const slug of docs.keys()) {
    const html=read(dist+slug+'.html','utf8')
    const visible = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]*>/g,' ')
    if (/(?:19|20)\d{2}[./]\s*\d{1,2}[./]\s*\d{1,2}\b|\d{1,2}월\s*\d{1,2}일/.test(visible)) throw Error('Use YYYY-MM-DD in '+slug)
    if(!/<h1[\s>]/.test(html)||html.includes('[[SNP]]'))throw Error('Incomplete output: '+slug)
    for(const [,href] of html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)){
      if(!href || href.startsWith('#') || /^(https?:|mailto:|\/\/)/.test(href))continue
      const path=decodeURIComponent(new URL(href,base+'/'+slug+'.html').pathname).replace(/^\//,'')||'index.html'
      if(!existsSync(dist+path)&&!existsSync(dist+path+'.html'))throw Error('Missing link in '+slug+': '+path)
      checked++
    }
  }
  console.log('Verified '+docs.size+' HTML pages and '+checked+' internal links')
}else{
  const vp='site/.vitepress'
  mkdirSync(vp+'/theme',{recursive:true})
  mkdirSync('site/public',{recursive:true})
  for(const f of readdirSync('site'))if(f.endsWith('.md')&&read('site/'+f,'utf8').includes('<!-- auto-generated -->'))rmSync('site/'+f)
  write(vp+'/config.mjs','export default '+JSON.stringify(config,null,2)+'\n')
  write(vp+'/theme/index.js',`import DefaultTheme from 'vitepress/theme'
import './brand.css'
export default DefaultTheme
`)
  write(vp+'/theme/brand.css',brandCSS)
  write('site/public/study-icon.svg',read('study-icon.svg'))
  for(const [slug,md] of docs)write('site/'+slug+'.md',md+'\n\n<!-- auto-generated -->\n')
  console.log('Notes: '+pages.size+'; generated documents: '+docs.size)
  console.log('Unwritten notes shown as plain text:',[...pending].join(', '))
}
