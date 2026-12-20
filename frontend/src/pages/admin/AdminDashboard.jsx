import {useEffect,useState} from 'react';
import {Link,useLocation,useNavigate,useSearchParams} from 'react-router-dom';
import AdminThemes from '../../website/AdminThemes';
import AdminFinance from './AdminFinance';
import {Overview,Shops,Users,Orders,Support,Activity,Settings} from './AdminOperations';
import {Categories,Content} from './AdminContent';
import './admin.css';
import WorkspaceProvider from '../../workspace/WorkspaceProvider';
import {useWorkspace} from '../../workspace/context';
const sections=[['overview','Overview','◫'],['shops','Shops','▦'],['users','People & access','◎'],['categories','Categories','◈'],['themes','Website themes','◇'],['orders','Orders','▤'],['finance','Sales & payments','₹'],['support','Support desk','◌'],['content','Home content','▧'],['activity','Activity history','◷'],['settings','Settings','⚙']];
function AdminDashboardContent(){
  const {confirmLeave,clearGuards}=useWorkspace();
  const [params]=useSearchParams(),navigate=useNavigate(),location=useLocation(),[query,setQuery]=useState('');
  const tab=sections.some(s=>s[0]===params.get('tab'))?params.get('tab'):'overview';
  useEffect(()=>{const previous=document.title;document.title='Local Find Admin · '+sections.find(s=>s[0]===tab)[1];return()=>{document.title=previous;};},[tab]);
  const change=(value,extra='')=>navigate('/admin?tab='+value+extra);
  const views={overview:<Overview onTab={change}/>,shops:<Shops initialQuery={params.get('q')||''} onTab={change}/>,users:<Users/>,categories:<Categories/>,themes:<AdminThemes/>,orders:<Orders shopId={params.get('shopId')||''} initialQuery={params.get('q')||''}/>,finance:<AdminFinance/>,support:<Support/>,content:<Content/>,activity:<Activity/>,settings:<Settings initialView={params.get('view')||''}/>};
  return <div className="ad-root"><aside className="ad-sidebar lf-nav-surface"><Link className="ad-brand" to="/">Local Find<span>PLATFORM ADMIN</span></Link><div className="ad-workspace-label"><span className="ad-live-dot"/>Administrator workspace</div><nav aria-label="Admin navigation">{sections.map(([key,label,icon])=><button key={key} aria-current={tab===key?'page':undefined} className={'lf-nav-action'+(tab===key?' active':'')} onClick={()=>change(key)}><span aria-hidden="true">{icon}</span>{label}{key==='themes'&&<small>STUDIO</small>}</button>)}</nav><div className="ad-sidebar-bottom"><p>Local businesses.<br/>A connected neighbourhood.</p><button className="lf-nav-action" onClick={()=>{if(!confirmLeave())return;clearGuards();localStorage.removeItem('token');localStorage.removeItem('user');navigate('/admin/login');}}>Sign out →</button></div></aside><main className="ad-main"><header className="ad-topbar lf-nav-surface"><span>LOCAL FIND / <strong>{sections.find(s=>s[0]===tab)[1]}</strong></span><div><form onSubmit={e=>{e.preventDefault();change('shops','&q='+encodeURIComponent(query));}}><input aria-label="Find a shop" placeholder="Find a shop, city or website…" value={query} onChange={e=>setQuery(e.target.value)}/><button className="lf-nav-action lf-nav-action-icon" aria-label="Search shops">⌕</button></form><a className="lf-nav-action" href="/" target="_blank" rel="noreferrer">Open marketplace ↗</a><span className="ad-avatar" aria-label="Admin account">A</span></div></header><div key={location.key} className="ad-content">{views[tab]}</div><footer className="ad-footer"><span>LOCAL FIND · ADMIN WORKSPACE</span><span>Changes to access and content are recorded.</span></footer></main></div>;
}

export default function AdminDashboard(){return <WorkspaceProvider><AdminDashboardContent/></WorkspaceProvider>;}
