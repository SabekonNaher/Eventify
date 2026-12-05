import React, { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, MapPin, Ticket, Search, LogOut, Plus, Pencil, Trash2, LayoutDashboard, QrCode } from 'lucide-react';
import api from './api';

const AuthContext = createContext(null);
const useAuth = () => useContext(AuthContext);
const money = n => `৳${Number(n || 0).toLocaleString('en-BD')}`;
const dateText = d => new Date(d).toLocaleString('en-BD', { dateStyle:'medium', timeStyle:'short' });

function AuthProvider({children}) {
  const [user,setUser] = useState(() => { try{return JSON.parse(localStorage.getItem('eventify_user'))}catch{return null} });
  const login = data => { localStorage.setItem('eventify_token',data.token); localStorage.setItem('eventify_user',JSON.stringify(data.user)); setUser(data.user); };
  const logout = () => { localStorage.removeItem('eventify_token'); localStorage.removeItem('eventify_user'); setUser(null); };
  return <AuthContext.Provider value={{user,login,logout}}>{children}</AuthContext.Provider>;
}
function Protected({roles,children}) {
  const {user}=useAuth();
  if(!user) return <Navigate to="/login" replace/>;
  if(roles && !roles.includes(user.role)) return <Navigate to="/" replace/>;
  return children;
}
function Layout({children}) {
  const {user,logout}=useAuth(); const nav=useNavigate();
  return <>
    <header className="nav"><div className="container nav-inner">
      <Link className="brand" to="/">Event<span>ify.</span></Link>
      <nav className="nav-links">
        <Link to="/events">Explore</Link>
        {user && <Link to="/my-bookings">My Bookings</Link>}
        {user && ['admin','organizer'].includes(user.role) && <Link to="/manage">Manage Events</Link>}
        {user?.role==='admin' && <Link to="/admin">Dashboard</Link>}
        {user ? <><span>{user.name}</span><button className="btn secondary" onClick={()=>{logout();nav('/')}}><LogOut size={15}/> Logout</button></> :
          <><Link to="/login">Login</Link><Link className="btn" to="/register">Get Started</Link></>}
      </nav>
    </div></header>
    {children}
    <footer className="footer"><div className="container between"><span className="brand">Event<span>ify.</span></span><span>Discover experiences. Make memories.</span><span>Academic project · Demo payments only</span></div></footer>
  </>;
}
function EventCard({event}) {
  return <article className="event-card">
    <div className="event-cover">{event.image_url ? <img src={event.image_url} alt={event.title}/> : <CalendarDays size={48}/>}</div>
    <div className="event-body"><span className="badge">{event.category_name || 'Event'}</span><h3>{event.title}</h3>
      <p className="muted"><CalendarDays size={14} style={{verticalAlign:'middle'}}/> {dateText(event.event_date)}</p>
      <p className="muted"><MapPin size={14} style={{verticalAlign:'middle'}}/> {event.venue}</p>
      <div className="between"><span className="price">{money(event.ticket_price)}</span><Link className="btn" to={`/events/${event.id}`}>View event</Link></div>
    </div>
  </article>;
}
function Home() {
  const [events,setEvents]=useState([]);
  useEffect(()=>{api.get('/events').then(r=>setEvents(r.data.slice(0,3))).catch(()=>{})},[]);
  return <><section className="hero"><div className="container"><div className="eyebrow">Find your next experience</div><h1>Discover events.<br/>Create memories.</h1><p>Explore workshops, concerts, conferences and experiences happening around you. Book your spot in a few clicks.</p><div className="row"><Link className="btn" to="/events">Explore events <Ticket size={16}/></Link><Link className="btn secondary" to="/register">Join Eventify</Link></div></div></section>
    <section className="section container"><div className="section-head"><div><div className="eyebrow">What's happening</div><h2>Featured events</h2></div><Link to="/events">View all events →</Link></div>
      {events.length ? <div className="grid">{events.map(e=><EventCard key={e.id} event={e}/>)}</div> : <div className="panel">No events published yet. Create an organizer account and add your first event.</div>}
    </section></>;
}
function Events() {
  const [events,setEvents]=useState([]),[categories,setCategories]=useState([]),[search,setSearch]=useState(''),[category,setCategory]=useState('');
  const load=()=>api.get('/events',{params:{search,category}}).then(r=>setEvents(r.data)).catch(()=>setEvents([]));
  useEffect(()=>{api.get('/categories').then(r=>setCategories(r.data));},[]);
  useEffect(()=>{const t=setTimeout(load,250);return()=>clearTimeout(t)},[search,category]);
  return <main className="container section"><div className="section-head"><div><div className="eyebrow">Explore</div><h2>Find an event</h2></div></div>
    <div className="row" style={{marginBottom:22}}><div style={{flex:'1 1 260px',position:'relative'}}><Search size={17} style={{position:'absolute',left:12,top:13,color:'#888'}}/><input className="search" style={{paddingLeft:38}} placeholder="Search by event or venue..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <select className="search" style={{width:220}} value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
    {events.length ? <div className="grid">{events.map(e=><EventCard key={e.id} event={e}/>)}</div> : <div className="panel">No events found. Try another search.</div>}
  </main>;
}
function AuthPage({mode}) {
  const {login}=useAuth(),nav=useNavigate(); const [form,setForm]=useState({name:'',email:'',password:''}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const submit=async e=>{e.preventDefault();setBusy(true);setError('');try{const {data}=await api.post(`/auth/${mode}`,form);login(data);nav('/')}catch(err){setError(err.response?.data?.message||'Something went wrong')}finally{setBusy(false)}};
  return <main className="container auth-wrap"><div className="panel auth-panel"><div className="eyebrow">{mode==='login'?'Welcome back':'Create account'}</div><h2>{mode==='login'?'Sign in to Eventify':'Join Eventify'}</h2>{error&&<div className="notice error">{error}</div>}
    <form className="form" onSubmit={submit}>{mode==='register'&&<div className="field"><label>Full name</label><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></div>}
      <div className="field"><label>Email</label><input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></div>
      <div className="field"><label>Password (minimum 8 characters)</label><input required minLength="8" type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></div>
      <button className="btn" disabled={busy}>{busy?'Please wait...':mode==='login'?'Login':'Create account'}</button></form>
    <p className="muted">{mode==='login'?"Don't have an account? ":"Already registered? "}<Link to={mode==='login'?'/register':'/login'} style={{color:'#5141c1',fontWeight:700}}>{mode==='login'?'Register':'Login'}</Link></p>
  </div></main>;
}
function EventDetails() {
  const {id}=useParams(),{user}=useAuth(),nav=useNavigate();const [event,setEvent]=useState(null),[qty,setQty]=useState(1),[msg,setMsg]=useState('');
  useEffect(()=>{api.get(`/events/${id}`).then(r=>setEvent(r.data)).catch(()=>setMsg('Event not found'))},[id]);
  const book=async()=>{if(!user){nav('/login');return}try{const {data}=await api.post('/bookings',{event_id:Number(id),quantity:qty});nav('/my-bookings',{state:{notice:`Booking #${data.id} created. Complete demo payment to confirm.`}})}catch(e){setMsg(e.response?.data?.message||'Booking failed')}};
  if(!event)return <main className="container section">{msg||'Loading event...'}</main>;
  return <main className="container section"><div className="panel" style={{maxWidth:850,margin:'auto'}}><div className="event-cover" style={{height:280}}>{event.image_url?<img src={event.image_url} alt={event.title}/>:<CalendarDays size={60}/>}</div><div style={{paddingTop:20}}><span className="badge">{event.category_name||'Event'}</span><h1>{event.title}</h1><p>{event.description}</p><p className="muted"><CalendarDays size={15}/> {dateText(event.event_date)}</p><p className="muted"><MapPin size={15}/> {event.venue}</p><div className="between"><div><div className="price" style={{fontSize:24}}>{money(event.ticket_price)} <span className="muted">/ ticket</span></div><span className="muted">{event.available_tickets} tickets available</span></div><div className="row"><input aria-label="Quantity" type="number" min="1" max={Math.min(10,event.available_tickets)} value={qty} onChange={e=>setQty(Math.max(1,Math.min(10,Number(e.target.value))))} style={{width:75,padding:10,border:'1px solid #ddd',borderRadius:8}}/><button className="btn" disabled={event.available_tickets<1} onClick={book}>Book tickets</button></div></div>{msg&&<p className="notice error">{msg}</p>}</div></div></main>;
}
function ManageEvents() {
  const [events,setEvents]=useState([]),[categories,setCategories]=useState([]),[editing,setEditing]=useState(null),[message,setMessage]=useState('');
  const empty={title:'',description:'',category_id:'',venue:'',event_date:'',ticket_price:'',total_tickets:50,image_url:'',status:'published'};
  const [form,setForm]=useState(empty);
  const load=()=>api.get('/events/manage/mine').then(r=>setEvents(r.data)).catch(()=>setMessage('Unable to load events'));
  useEffect(()=>{load();api.get('/categories').then(r=>setCategories(r.data))},[]);
  const save=async e=>{e.preventDefault();setMessage('');const payload={...form,category_id:form.category_id||null,total_tickets:Number(form.total_tickets),ticket_price:Number(form.ticket_price),event_date:new Date(form.event_date).toISOString()};try{if(editing)await api.put(`/events/${editing}`,payload);else await api.post('/events',payload);setForm(empty);setEditing(null);setMessage('Event saved successfully');load()}catch(err){setMessage(err.response?.data?.message||'Could not save event')}};
  const edit=e=>{setEditing(e.id);setForm({...e,category_id:e.category_id||'',event_date:new Date(e.event_date).toISOString().slice(0,16),ticket_price:e.ticket_price,total_tickets:e.total_tickets})};
  const remove=async id=>{if(!confirm('Delete this event?'))return;try{await api.delete(`/events/${id}`);load()}catch(e){setMessage(e.response?.data?.message||'Delete failed')}};
  return <main className="container section"><div className="section-head"><div><div className="eyebrow">Organizer workspace</div><h2>Manage events</h2></div></div>
    <div className="panel" style={{marginBottom:22}}><h3>{editing?'Update event':'Create a new event'}</h3>{message&&<p className="notice">{message}</p>}
      <form className="form" onSubmit={save}><div className="grid" style={{gridTemplateColumns:'repeat(2,1fr)'}}>
        <div className="field"><label>Event title</label><input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></div>
        <div className="field"><label>Category</label><select value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">Select category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div className="field"><label>Venue</label><input required value={form.venue} onChange={e=>setForm({...form,venue:e.target.value})}/></div>
        <div className="field"><label>Date and time</label><input required type="datetime-local" value={form.event_date} onChange={e=>setForm({...form,event_date:e.target.value})}/></div>
        <div className="field"><label>Ticket price (BDT)</label><input required type="number" min="0" step="0.01" value={form.ticket_price} onChange={e=>setForm({...form,ticket_price:e.target.value})}/></div>
        <div className="field"><label>Total tickets</label><input required type="number" min="1" value={form.total_tickets} onChange={e=>setForm({...form,total_tickets:e.target.value})}/></div>
        <div className="field"><label>Image URL (optional)</label><input value={form.image_url||''} onChange={e=>setForm({...form,image_url:e.target.value})}/></div>
        <div className="field"><label>Status</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="published">Published</option><option value="draft">Draft</option></select></div>
      </div><div className="field"><label>Description</label><textarea required rows="3" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></div><div className="row"><button className="btn"><Plus size={16}/>{editing?'Update event':'Create event'}</button>{editing&&<button type="button" className="btn secondary" onClick={()=>{setEditing(null);setForm(empty)}}>Cancel edit</button>}</div></form>
    </div>
    <div className="panel"><h3>Your events</h3><div className="table-wrap"><table><thead><tr><th>Event</th><th>Date</th><th>Tickets left</th><th>Price</th><th>Actions</th></tr></thead><tbody>{events.map(e=><tr key={e.id}><td>{e.title}</td><td>{dateText(e.event_date)}</td><td>{e.available_tickets}/{e.total_tickets}</td><td>{money(e.ticket_price)}</td><td><div className="row"><button className="btn secondary" onClick={()=>edit(e)}><Pencil size={14}/></button><button className="btn danger" onClick={()=>remove(e.id)}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table>{!events.length&&<p className="muted">No events created yet.</p>}</div></div>
  </main>;
}
function MyBookings() {
  const [bookings,setBookings]=useState([]),[message,setMessage]=useState('');
  const load=()=>api.get('/bookings/my').then(r=>setBookings(r.data)).catch(()=>setMessage('Unable to load bookings'));
  useEffect(()=>{load()},[]);
  const pay=async id=>{try{const {data}=await api.post(`/payments/demo/${id}`);setMessage(data.message);load()}catch(e){setMessage(e.response?.data?.message||'Payment failed')}};
  const cancel=async id=>{if(!confirm('Cancel this booking?'))return;try{await api.post(`/bookings/${id}/cancel`);load()}catch(e){setMessage(e.response?.data?.message||'Cancellation failed')}};
  return <main className="container section"><div className="eyebrow">Your account</div><h2>My bookings</h2>{message&&<p className="notice">{message}</p>}
    <div className="grid">{bookings.map(b=><div className="panel" key={b.id}><div className="between"><span className="badge">Booking #{b.id}</span><span className="muted">{b.status}</span></div><h3>{b.event_title}</h3><p className="muted">{dateText(b.event_date)} · {b.venue}</p><p>{b.quantity} ticket(s) · <strong>{money(b.total_amount)}</strong></p><p className="muted">Payment: {b.payment_status}</p>
      {b.payment_status!=='paid'&&b.status!=='cancelled'&&<button className="btn" onClick={()=>pay(b.id)}>Pay Now</button>}
      {b.status!=='cancelled'&&<button className="btn danger" style={{marginLeft:8}} onClick={()=>cancel(b.id)}>Cancel</button>}
      {b.tickets?.length>0&&<div style={{marginTop:14}}>{b.tickets.map(t=><div key={t.id} style={{marginTop:12}}><div className="row"><QrCode size={16}/><strong>Ticket {t.id}</strong><span className="badge">{t.is_used?'Used':'Valid'}</span></div><img src={t.qr_data} alt="Ticket QR code" style={{width:130,marginTop:8}}/><div className="muted" style={{wordBreak:'break-all'}}>{t.token}</div></div>)}</div>}
    </div>)}</div>{!bookings.length&&<div className="panel">You have no bookings yet. <Link to="/events">Explore events</Link>.</div>}
  </main>;
}
function VerifyTicket() {
  const [token,setToken]=useState(''),[result,setResult]=useState('');
  const verify=async e=>{e.preventDefault();try{const {data}=await api.post('/verify',{token});setResult(data.message)}catch(e){setResult(e.response?.data?.message||'Verification failed')}};
  return <main className="container section"><div className="panel" style={{maxWidth:560,margin:'auto'}}><div className="eyebrow">Gate check-in</div><h2>Verify a ticket</h2><p className="muted">Paste the ticket token from the QR code scanner result. For a full camera scanner, connect a QR scanning library.</p><form className="form" onSubmit={verify}><div className="field"><label>Ticket token</label><input required value={token} onChange={e=>setToken(e.target.value)}/></div><button className="btn">Verify ticket</button></form>{result&&<p className="notice">{result}</p>}</div></main>;
}
function AdminDashboard() {
  const [stats,setStats]=useState(null),[err,setErr]=useState('');
  useEffect(()=>{api.get('/dashboard/stats').then(r=>setStats(r.data)).catch(e=>setErr(e.response?.data?.message||'Could not load dashboard'))},[]);
  return <main className="container section"><div className="eyebrow">Administration</div><h2>Dashboard</h2>{err&&<p className="notice error">{err}</p>}{stats&&<div className="stats">{[['Users',stats.users],['Events',stats.events],['Bookings',stats.bookings],['Revenue',money(stats.revenue)]].map(([k,v])=><div className="stat" key={k}><span className="muted">{k}</span><strong>{v}</strong></div>)}</div>}<div className="panel" style={{marginTop:20}}><h3>Admin tools</h3><p className="muted">Manage events from the event management page. To promote an account to admin, update its role in PostgreSQL.</p><Link className="btn" to="/manage"><LayoutDashboard size={16}/> Manage events</Link></div></main>;
}
function AppRoutes() {
  const {user}=useAuth();
  return <Layout><Routes>
    <Route path="/" element={<Home/>}/><Route path="/events" element={<Events/>}/><Route path="/events/:id" element={<EventDetails/>}/>
    <Route path="/login" element={user?<Navigate to="/"/>:<AuthPage mode="login"/>}/><Route path="/register" element={user?<Navigate to="/"/>:<AuthPage mode="register"/>}/>
    <Route path="/my-bookings" element={<Protected><MyBookings/></Protected>}/>
    <Route path="/manage" element={<Protected roles={['admin','organizer']}><ManageEvents/></Protected>}/>
    <Route path="/verify" element={<Protected roles={['admin','organizer']}><VerifyTicket/></Protected>}/>
    <Route path="/admin" element={<Protected roles={['admin']}><AdminDashboard/></Protected>}/>
    <Route path="*" element={<main className="container section"><h2>Page not found</h2><Link to="/">Go home</Link></main>}/>
  </Routes></Layout>;
}
export default function App(){return <AuthProvider><AppRoutes/></AuthProvider>}
