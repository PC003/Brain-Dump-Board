
const DEFAULT_USERS = [
  { id:'admin', name:'Admin', role:'Manager', password:'admin123', color:'#ff6b6b', emoji:'👑', isAdmin:true },
  { id:'u1', name:'Alex Chen',    role:'Frontend Dev',  password:'alex123',   color:'#4d96ff', emoji:'💻' },
  { id:'u2', name:'Priya Sharma', role:'Designer',      password:'priya123',  color:'#c77dff', emoji:'🎨' },
  { id:'u3', name:'Marcus Lee',   role:'Backend Dev',   password:'marcus123', color:'#6bcb77', emoji:'⚙️' },
];

let currentUser = null;  // full user object
let users = [];
let assignedTasks = [];  // global assigned tasks by admin
let notes = [], tasks = {}, completedLog = {};
let editTarget = null, ctxTarget = null;
let timerTotal=25*60, timerSec=25*60, timerRunning=false, timerIv=null;
let focusOn=false, deepOn=false;
let drag=null, ghostEl=null, gox=0, goy=0;
let assignedOpen = true;

function saveUsers() { localStorage.setItem('bdb_users', JSON.stringify(users)); }
function loadUsers() {
  const s = localStorage.getItem('bdb_users');
  users = s ? JSON.parse(s) : JSON.parse(JSON.stringify(DEFAULT_USERS));
  if (!s) saveUsers();
}
function saveAssigned() { localStorage.setItem('bdb_assigned', JSON.stringify(assignedTasks)); }
function loadAssigned() {
  const s = localStorage.getItem('bdb_assigned');
  assignedTasks = s ? JSON.parse(s) : [];
}
function saveUserData() {
  if (!currentUser) return;
  const k = 'bdb_u_' + currentUser.id;
  localStorage.setItem(k+'_n', JSON.stringify(notes));
  localStorage.setItem(k+'_t', JSON.stringify(tasks));
  localStorage.setItem(k+'_l', JSON.stringify(completedLog));
}
function loadUserData(userId) {
  const k = 'bdb_u_' + userId;
  try {
    notes        = JSON.parse(localStorage.getItem(k+'_n')) || [];
    tasks        = JSON.parse(localStorage.getItem(k+'_t')) || {};
    completedLog = JSON.parse(localStorage.getItem(k+'_l')) || {};
  } catch(e) { notes=[]; tasks={}; completedLog={}; }
}

let loginRole = 'admin';
function switchLoginRole(role) {
  loginRole = role;
  document.getElementById('tabAdmin').className = 'rtab' + (role==='admin'?' active-admin':'');
  document.getElementById('tabUser').className  = 'rtab' + (role==='user'?' active-user':'');
  document.getElementById('userSelectField').style.display = role==='user' ? '' : 'none';
  document.getElementById('loginBtn').textContent = role==='admin' ? 'Sign In as Admin' : 'Sign In';
  document.getElementById('loginBtn').className = 'login-btn ' + (role==='admin'?'admin-btn':'user-btn');
  document.getElementById('loginErr').textContent = '';
  document.getElementById('loginPass').value = '';
  if (role==='user') populateUserSelect();
}
function populateUserSelect() {
  const sel = document.getElementById('loginUserSelect');
  sel.innerHTML = users.filter(u=>!u.isAdmin).map(u=>`<option value="${u.id}">${u.emoji} ${u.name} — ${u.role}</option>`).join('');
}
function doLogin() {
  const pass = document.getElementById('loginPass').value;
  let user;
  if (loginRole==='admin') {
    user = users.find(u=>u.isAdmin && u.password===pass);
  } else {
    const uid = document.getElementById('loginUserSelect').value;
    user = users.find(u=>u.id===uid && u.password===pass);
  }
  if (!user) { document.getElementById('loginErr').textContent = '❌ Wrong password. Try again.'; return; }
  document.getElementById('loginErr').textContent = '';
  currentUser = user;
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('mainApp').style.display = 'flex';
  document.getElementById('mainApp').style.flexDirection = 'column';
  document.getElementById('topRoleBadge').textContent = user.isAdmin ? 'ADMIN' : user.role.toUpperCase();
  document.getElementById('topRoleBadge').className = 'role-badge ' + (user.isAdmin ? 'admin' : 'user');
  document.getElementById('topUserName').textContent = user.name;
  if (user.isAdmin) {
    document.getElementById('adminDash').style.display = 'block';
    document.getElementById('userApp').style.display = 'none';
    document.getElementById('userTopBtns').style.display = 'none';
    renderAdminDash();
  } else {
    document.getElementById('adminDash').style.display = 'none';
    document.getElementById('userApp').style.display = 'flex';
    document.getElementById('userTopBtns').style.display = 'flex';
    loadUserData(user.id);
    document.getElementById('datePicker').value = todayStr();
    renderNotes(); renderTasks(); updateBadges();
    renderAssignedTasks();
  }
}
function doLogout() {
  if (currentUser && !currentUser.isAdmin) saveUserData();
  currentUser = null; notes=[]; tasks={}; completedLog=[];
  document.getElementById('mainApp').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('loginPass').value = '';
  document.getElementById('loginErr').textContent = '';
  focusOn=false; deepOn=false;
  document.getElementById('boardApp').className = 'app';
  document.getElementById('deepBanner').classList.remove('visible');
}

const AVATAR_COLORS = ['#4d96ff','#c77dff','#6bcb77','#ff6b6b','#ffd93d','#ff9966'];

function renderAdminDash() {
  renderAdminStats();
  renderUsersGrid();
  renderAllTasksTable();
  renderManageUsers();
  renderAssignDropdown();
  renderRecentTable();
  populateFilterUsers();
}

function renderAdminStats() {
  const allA = assignedTasks;
  const done = allA.filter(t=>t.done).length;
  const pending = allA.filter(t=>!t.done).length;
  const overdue = allA.filter(t=>!t.done && t.due && t.due < todayStr()).length;
  const total = users.filter(u=>!u.isAdmin).length;
  document.getElementById('adminStats').innerHTML = `
    <div class="astat s1"><div class="astat-v">${total}</div><div class="astat-l">TEAM MEMBERS</div></div>
    <div class="astat s2"><div class="astat-v">${allA.length}</div><div class="astat-l">TOTAL ASSIGNED</div></div>
    <div class="astat s3"><div class="astat-v">${done}</div><div class="astat-l">COMPLETED</div></div>
    <div class="astat s4"><div class="astat-v">${overdue}</div><div class="astat-l">OVERDUE</div></div>`;
}

function renderUsersGrid() {
  const grid = document.getElementById('usersGrid');
  const nonAdmin = users.filter(u=>!u.isAdmin);
  grid.innerHTML = nonAdmin.map(u => {
    const myTasks = assignedTasks.filter(t=>t.assignedTo===u.id);
    const done = myTasks.filter(t=>t.done).length;
    const pending = myTasks.filter(t=>!t.done).length;
    const overdue = myTasks.filter(t=>!t.done && t.due && t.due < todayStr()).length;
    const pct = myTasks.length ? Math.round(done/myTasks.length*100) : 0;
    return `<div class="user-card">
      <div class="uc-head">
        <div class="uc-avatar" style="background:${u.color}20;color:${u.color}">${u.emoji}</div>
        <div><div class="uc-name">${u.name}</div><div class="uc-role">${u.role}</div></div>
      </div>
      <div class="uc-stats">
        <div class="ucs pend"><div class="ucs-v">${pending}</div><div class="ucs-l">PENDING</div></div>
        <div class="ucs done"><div class="ucs-v">${done}</div><div class="ucs-l">DONE</div></div>
        <div class="ucs over"><div class="ucs-v">${overdue}</div><div class="ucs-l">OVERDUE</div></div>
      </div>
      <div class="uc-progress">
        <div class="up-label"><span>Completion</span><span>${pct}%</span></div>
        <div class="up-bar"><div class="up-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="uc-btns">
        <button class="uc-btn primary" onclick="openUserDetail('${u.id}')">View Tasks</button>
        <button class="uc-btn" onclick="quickAssign('${u.id}')">+ Assign</button>
      </div>
    </div>`;
  }).join('');
}

function renderAllTasksTable() {
  const fUser   = document.getElementById('filterUser')?.value || '';
  const fStatus = document.getElementById('filterStatus')?.value || '';
  const fPri    = document.getElementById('filterPri')?.value || '';
  let data = [...assignedTasks].sort((a,b)=>b.createdAt-a.createdAt);
  if (fUser)   data = data.filter(t=>t.assignedTo===fUser);
  if (fPri)    data = data.filter(t=>t.priority===fPri);
  if (fStatus === 'done')    data = data.filter(t=>t.done);
  if (fStatus === 'pending') data = data.filter(t=>!t.done && (!t.due || t.due>=todayStr()));
  if (fStatus === 'overdue') data = data.filter(t=>!t.done && t.due && t.due<todayStr());
  const el = document.getElementById('allTasksTable');
  if (!data.length) { el.innerHTML='<div style="padding:20px;text-align:center;color:var(--muted);font-size:.75rem">No tasks match filter</div>'; return; }
  el.innerHTML = `
    <div class="tt-head">
      <span>Task</span><span>Assigned To</span><span>Priority</span><span>Status</span><span>Due</span><span>Actions</span>
    </div>` + data.map(t => {
      const u = users.find(x=>x.id===t.assignedTo);
      const status = t.done ? 'done' : (t.due&&t.due<todayStr()) ? 'overdue' : 'pending';
      const statusLabel = {done:'✓ Done',overdue:'⚠ Overdue',pending:'● Pending'}[status];
      return `<div class="tt-row">
        <div class="tt-text" title="${esc(t.text)}">${esc(t.text)}</div>
        <div class="tt-user"><div class="tt-avatar" style="background:${u?.color||'#555'}20;color:${u?.color||'#aaa'}">${u?.emoji||'?'}</div>${u?.name||'Unknown'}</div>
        <div class="priority-${t.priority}" style="font-size:.7rem"><span class="pri-dot"></span>${t.priority}</div>
        <div><span class="status-pill sp-${status}">${statusLabel}</span></div>
        <div class="tt-date">${t.due||'—'}</div>
        <div class="tt-actions">
          <button class="ta-btn" title="Toggle done" onclick="adminToggleTask('${t.id}')">${t.done?'↩':'✓'}</button>
          <button class="ta-btn del" title="Delete" onclick="adminDeleteTask('${t.id}')">🗑</button>
        </div>
      </div>`;
    }).join('');
}

function renderRecentTable() {
  const recent = [...assignedTasks].sort((a,b)=>b.createdAt-a.createdAt).slice(0,8);
  const el = document.getElementById('recentTable');
  if (!recent.length) { el.innerHTML='<div style="padding:16px;text-align:center;color:var(--muted);font-size:.75rem">No tasks assigned yet</div>'; return; }
  el.innerHTML = `<div class="tt-head"><span>Task</span><span>Assigned To</span><span>Priority</span><span>Status</span><span>Due</span><span>Actions</span></div>`
    + recent.map(t => {
      const u = users.find(x=>x.id===t.assignedTo);
      const status = t.done ? 'done' : (t.due&&t.due<todayStr()) ? 'overdue' : 'pending';
      const sl = {done:'✓ Done',overdue:'⚠ Overdue',pending:'● Pending'}[status];
      return `<div class="tt-row">
        <div class="tt-text" title="${esc(t.text)}">${esc(t.text)}</div>
        <div class="tt-user"><div class="tt-avatar" style="background:${u?.color||'#555'}20;color:${u?.color||'#aaa'}">${u?.emoji||'?'}</div>${u?.name||'?'}</div>
        <div class="priority-${t.priority}" style="font-size:.7rem"><span class="pri-dot"></span>${t.priority}</div>
        <div><span class="status-pill sp-${status}">${sl}</span></div>
        <div class="tt-date">${t.due||'—'}</div>
        <div class="tt-actions">
          <button class="ta-btn" onclick="adminToggleTask('${t.id}')">${t.done?'↩':'✓'}</button>
          <button class="ta-btn del" onclick="adminDeleteTask('${t.id}')">🗑</button>
        </div>
      </div>`;
    }).join('');
}

function adminToggleTask(id) {
  const t = assignedTasks.find(x=>x.id===id); if(!t) return;
  t.done = !t.done; saveAssigned(); renderAdminDash();
  toast(t.done ? '✅ Marked done' : '↩ Marked pending');
}
function adminDeleteTask(id) {
  assignedTasks = assignedTasks.filter(x=>x.id!==id); saveAssigned(); renderAdminDash();
  toast('🗑 Task removed');
}

function renderAssignDropdown() {
  const sel = document.getElementById('assignTo');
  sel.innerHTML = users.filter(u=>!u.isAdmin).map(u=>`<option value="${u.id}">${u.emoji} ${u.name}</option>`).join('');
}
function populateFilterUsers() {
  const sel = document.getElementById('filterUser');
  if (!sel) return;
  sel.innerHTML = '<option value="">All Members</option>' + users.filter(u=>!u.isAdmin).map(u=>`<option value="${u.id}">${u.name}</option>`).join('');
}

function doAssignTask() {
  const to  = document.getElementById('assignTo').value;
  const pri = document.getElementById('assignPri').value;
  const due = document.getElementById('assignDue').value;
  const txt = document.getElementById('assignText').value.trim();
  if (!txt) { toast('⚠ Please enter a task description'); return; }
  assignedTasks.push({ id:uid(), assignedTo:to, text:txt, priority:pri, due:due||null, done:false, createdAt:Date.now(), assignedBy:'admin' });
  saveAssigned();
  document.getElementById('assignText').value = '';
  renderAdminDash();
  const u = users.find(x=>x.id===to);
  toast(`📤 Task assigned to ${u?.name}`);
}

function quickAssign(userId) {
  switchAdminTab('assign');
  document.getElementById('assignTo').value = userId;
  document.getElementById('assignText').focus();
}

function switchAdminTab(tab) {
  ['overview','assign','alltasks','users'].forEach(t => {
    document.getElementById('tab-'+t).classList.toggle('visible', t===tab);
    document.getElementById('atab-'+t).classList.toggle('active', t===tab);
  });
  if (tab==='alltasks') renderAllTasksTable();
}

function openUserDetail(userId) {
  const u = users.find(x=>x.id===userId); if(!u) return;
  document.getElementById('udTitle').textContent = `${u.emoji} ${u.name}'s Tasks`;
  const myTasks = assignedTasks.filter(t=>t.assignedTo===userId);
  if (!myTasks.length) {
    document.getElementById('udContent').innerHTML = '<div style="text-align:center;color:var(--muted);padding:20px;font-size:.75rem">No tasks assigned yet</div>';
  } else {
    document.getElementById('udContent').innerHTML = myTasks.map(t=>{
      const status = t.done?'done':(t.due&&t.due<todayStr())?'overdue':'pending';
      const sl={done:'✓ Done',overdue:'⚠ Overdue',pending:'● Pending'}[status];
      return `<div style="display:flex;align-items:center;gap:10px;padding:10px;border-bottom:1px solid var(--border);">
        <div class="priority-${t.priority}" style="width:8px;height:8px;border-radius:50%;flex-shrink:0"><span class="pri-dot" style="margin:0"></span></div>
        <div style="flex:1;font-size:.75rem">${esc(t.text)}</div>
        <span class="status-pill sp-${status}">${sl}</span>
        ${t.due?`<span style="font-size:.65rem;color:var(--muted)">${t.due}</span>`:''}
      </div>`;
    }).join('');
  }
  document.getElementById('userDetailOverlay').classList.add('visible');
}
function closeUserDetail() { document.getElementById('userDetailOverlay').classList.remove('visible'); }

function renderManageUsers() {
  const el = document.getElementById('manageUsersList');
  const nonAdmin = users.filter(u=>!u.isAdmin);
  el.innerHTML = nonAdmin.map(u=>`
    <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);margin-bottom:8px;">
      <div class="uc-avatar" style="background:${u.color}20;color:${u.color};width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.9rem;flex-shrink:0">${u.emoji}</div>
      <div style="flex:1">
        <div style="font-family:var(--fh);font-size:.85rem;font-weight:700">${u.name}</div>
        <div style="font-size:.62rem;color:var(--muted)">${u.role} · ${assignedTasks.filter(t=>t.assignedTo===u.id).length} tasks assigned</div>
      </div>
      <div style="font-size:.65rem;color:var(--muted);background:var(--surface2);padding:3px 9px;border-radius:12px;border:1px solid var(--border)">pwd: ${u.password}</div>
      <button class="ta-btn del" onclick="removeUser('${u.id}')" title="Remove user" style="width:26px;height:26px">🗑</button>
    </div>`).join('') || '<div style="color:var(--muted);font-size:.75rem;padding:10px">No team members yet.</div>';
}

function doAddUser() {
  const name = document.getElementById('newUserName').value.trim();
  const role = document.getElementById('newUserRole').value.trim();
  const pass = document.getElementById('newUserPass').value.trim();
  if (!name||!pass) { toast('⚠ Name and password required'); return; }
  const emojis=['🧑','👩','👨','🧑‍💻','👩‍💼','🧑‍🎨'];
  const colors=AVATAR_COLORS;
  const idx = users.length % emojis.length;
  users.push({ id:'u'+Date.now(), name, role:role||'Team Member', password:pass, color:colors[idx], emoji:emojis[idx] });
  saveUsers();
  document.getElementById('newUserName').value='';
  document.getElementById('newUserRole').value='';
  document.getElementById('newUserPass').value='';
  renderAdminDash();
  toast(`✅ ${name} added to the team!`);
}
function removeUser(userId) {
  if (!confirm('Remove this user? Their assigned tasks will also be removed.')) return;
  users = users.filter(u=>u.id!==userId);
  assignedTasks = assignedTasks.filter(t=>t.assignedTo!==userId);
  saveUsers(); saveAssigned(); renderAdminDash();
  toast('🗑 User removed');
}


function renderAssignedTasks() {
  if (!currentUser) return;
  const myTasks = assignedTasks.filter(t=>t.assignedTo===currentUser.id);
  const badge = document.getElementById('assignedBadge');
  const list  = document.getElementById('assignedList');
  badge.textContent = myTasks.filter(t=>!t.done).length + ' pending';
  if (!myTasks.length) {
    list.innerHTML = '<div style="color:var(--muted);font-size:.72rem;padding:8px 0;opacity:.6">No tasks assigned by manager yet 🎉</div>';
    return;
  }
  list.innerHTML = myTasks.map(t=>{
    const overdue = !t.done && t.due && t.due < todayStr();
    return `<div class="assigned-task priority-${t.priority} ${t.done?'done-task':''}">
      <button class="at-check" onclick="userToggleAssigned('${t.id}')">${t.done?'✓':''}</button>
      <div class="at-text">${esc(t.text)}</div>
      <div class="at-meta">
        <span class="at-pri">${t.priority.toUpperCase()}</span>
        ${t.due?`<span class="at-due${overdue?' overdue':''}">${overdue?'⚠ ':''}${t.due}</span>`:''}
        <span class="at-from">from mgr</span>
      </div>
    </div>`;
  }).join('');
}
function userToggleAssigned(id) {
  const t = assignedTasks.find(x=>x.id===id); if(!t) return;
  t.done = !t.done; saveAssigned(); renderAssignedTasks();
  toast(t.done?'✅ Task marked done!':'↩ Marked as pending');
}
function toggleAssigned() {
  assignedOpen = !assignedOpen;
  document.getElementById('assignedList').style.display = assignedOpen?'flex':'none';
  document.getElementById('assignedChevron').classList.toggle('open', assignedOpen);
}
document.getElementById('assignedList').style.flexDirection='column';

2
function addNote() {
  const inp=document.getElementById('noteInput'), txt=inp.value.trim(); if(!txt) return;
  const pri=document.getElementById('priSel').value;
  notes.push({id:uid(),text:txt,priority:pri,x:10+Math.random()*200,y:10+Math.random()*260,rot:Math.random()*16-8});
  inp.value=''; saveUserData(); renderNotes(); updateBadges(); toast('💭 Thought dumped!');
}
function renderNotes() {
  const area=document.getElementById('chaosArea'); area.innerHTML='';
  if(!notes.length){area.innerHTML='<div class="empty-hint">Dump thoughts here 🌀<br>Drag to Clear Plan →<br>Right-click for options</div>';return;}
  notes.forEach(n=>{
    const el=document.createElement('div');
    el.className=`note priority-${n.priority}`;
    el.dataset.id=n.id;
    el.style.cssText=`left:${n.x}px;top:${n.y}px;transform:rotate(${n.rot}deg);`;
    el.innerHTML=`<span class="ntag">${n.priority.toUpperCase()}</span>
      <span style="display:block;margin-top:8px;pointer-events:none">${esc(n.text)}</span>
      <div class="nbtns">
        <button class="nbtn" onclick="openEdit('note','${n.id}',null,event)">✏️</button>
        <button class="nbtn del" onclick="delNote('${n.id}',event)">🗑</button>
      </div>`;
    el.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();ctxTarget={type:'note',id:n.id};document.getElementById('ctxSchedItem').style.display='';showCtx(e.clientX,e.clientY);});
    el.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.tagName==='BUTTON')return;e.preventDefault();beginDrag(e,'note',n,el);});
    area.appendChild(el);
  });
}


function renderTasks() {
  const date=getDP(); document.getElementById('dlabel').textContent=fmtDate(date);
  const area=document.getElementById('tasksArea'); area.innerHTML='';
  const list=(tasks[date]||[]).slice().sort((a,b)=>{if(a.done!==b.done)return a.done?1:-1;return{high:0,med:1,low:2}[a.priority]-{high:0,med:1,low:2}[b.priority];});
  if(!list.length){area.innerHTML='<div class="empty-hint">Drop notes here 🗓<br>or right-click a note<br>to schedule it</div>';updateBadges();return;}
  list.forEach(t=>{
    const el=document.createElement('div');
    el.className=`task priority-${t.priority}${t.done?' done':''}`;
    el.dataset.id=t.id;
    el.innerHTML=`<button class="tchk" onclick="toggleTask('${date}','${t.id}',event)">${t.done?'✓':''}</button>
      <div class="tdot"></div><span class="ttxt">${esc(t.text)}</span>
      <div class="tbtns">
        <button class="tbtn2" onclick="openEdit('task','${t.id}','${date}',event)">✏️</button>
        <button class="tbtn2 del" onclick="delTask('${date}','${t.id}',event)">🗑</button>
      </div>`;
    el.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();ctxTarget={type:'task',id:t.id,date};document.getElementById('ctxSchedItem').style.display='none';showCtx(e.clientX,e.clientY);});
    el.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.tagName==='BUTTON')return;e.preventDefault();beginDrag(e,'task',{...t,date},el);});
    area.appendChild(el);
  });
  updateBadges();
}
function toggleTask(date,id,e){if(e)e.stopPropagation();const t=(tasks[date]||[]).find(x=>x.id===id);if(!t)return;t.done=!t.done;if(t.done){completedLog[todayStr()]=(completedLog[todayStr()]||0)+1;toast('✅ Done!');}saveUserData();renderTasks();if(document.getElementById('analyticsPanel').classList.contains('visible'))updateAnalytics();}
function delTask(date,id,e){if(e)e.stopPropagation();tasks[date]=(tasks[date]||[]).filter(x=>x.id!==id);saveUserData();renderTasks();toast('🗑 Deleted');}
function delNote(id,e){if(e)e.stopPropagation();notes=notes.filter(n=>n.id!==id);saveUserData();renderNotes();updateBadges();toast('🗑 Deleted');}

function beginDrag(e,type,data,srcEl){
  srcEl.setPointerCapture(e.pointerId);
  drag={type,data,srcEl};
  srcEl.classList.add('grabbing');
  ghostEl=srcEl.cloneNode(true);
  ghostEl.className=srcEl.className.replace('grabbing','')+' ghost-el';
  ghostEl.style.cssText='';
  ghostEl.style.cssText=`width:${srcEl.offsetWidth}px;position:fixed;z-index:999;pointer-events:none;opacity:.85;transform:rotate(4deg) scale(1.04);box-shadow:8px 8px 30px rgba(0,0,0,.7);`;
  const r=srcEl.getBoundingClientRect(); gox=e.clientX-r.left; goy=e.clientY-r.top;
  ghostEl.style.left=(e.clientX-gox)+'px'; ghostEl.style.top=(e.clientY-goy)+'px';
  document.body.appendChild(ghostEl);
  srcEl.addEventListener('pointermove',onDragMove);
  srcEl.addEventListener('pointerup',onDragEnd);
  srcEl.addEventListener('pointercancel',onDragEnd);
}
function onDragMove(e){
  if(!drag)return;
  ghostEl.style.left=(e.clientX-gox)+'px'; ghostEl.style.top=(e.clientY-goy)+'px';
  const ca=document.getElementById('chaosArea'), ta=document.getElementById('tasksArea');
  ca.classList.toggle('over',pointIn(e,ca)&&drag.type==='task');
  ta.classList.toggle('over',pointIn(e,ta)&&drag.type==='note');
}
function onDragEnd(e){
  if(!drag)return;
  const{type,data,srcEl}=drag;
  srcEl.removeEventListener('pointermove',onDragMove);
  srcEl.removeEventListener('pointerup',onDragEnd);
  srcEl.removeEventListener('pointercancel',onDragEnd);
  if(ghostEl){ghostEl.remove();ghostEl=null;}
  srcEl.classList.remove('grabbing');
  const ca=document.getElementById('chaosArea'), ta=document.getElementById('tasksArea');
  ca.classList.remove('over'); ta.classList.remove('over');
  const oc=pointIn(e,ca), ot=pointIn(e,ta);
  if(type==='note'&&ot){
    const date=getDP(); notes=notes.filter(n=>n.id!==data.id);
    if(!tasks[date])tasks[date]=[];
    tasks[date].push({id:data.id,text:data.text,priority:data.priority,done:false});
    saveUserData();renderNotes();renderTasks();updateBadges();
    toast('📋 Moved to '+fmtDate(date).replace('📅 ',''));
  }else if(type==='task'&&oc){
    tasks[data.date]=(tasks[data.date]||[]).filter(x=>x.id!==data.id);
    notes.push({id:data.id,text:data.text,priority:data.priority,x:20+Math.random()*180,y:20+Math.random()*230,rot:Math.random()*16-8});
    saveUserData();renderNotes();renderTasks();updateBadges();toast('↩ Back to chaos');
  }else if(type==='note'&&oc){
    const r=ca.getBoundingClientRect(), note=notes.find(n=>n.id===data.id);
    if(note){note.x=Math.max(0,Math.min(e.clientX-gox-r.left,r.width-160));note.y=Math.max(0,Math.min(e.clientY-goy-r.top,r.height-80));saveUserData();renderNotes();}
  }
  drag=null;
}
function pointIn(e,el){const r=el.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;}


function showCtx(x,y){const m=document.getElementById('ctxMenu');m.style.left=Math.min(x,window.innerWidth-185)+'px';m.style.top=Math.min(y,window.innerHeight-230)+'px';m.classList.add('visible');}
function hideCtx(){document.getElementById('ctxMenu').classList.remove('visible');}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.ctx'))hideCtx();});
function ctxDoEdit(){hideCtx();if(ctxTarget)openEdit(ctxTarget.type,ctxTarget.id,ctxTarget.date,null);}
function ctxDoSchedule(){
  hideCtx();if(!ctxTarget||ctxTarget.type!=='note')return;
  const n=notes.find(x=>x.id===ctxTarget.id);if(!n)return;
  const date=getDP(); notes=notes.filter(x=>x.id!==n.id);
  if(!tasks[date])tasks[date]=[];
  tasks[date].push({id:n.id,text:n.text,priority:n.priority,done:false});
  saveUserData();renderNotes();renderTasks();updateBadges();
  toast('📅 Scheduled for '+fmtDate(date).replace('📅 ',''));
}
function ctxSetPri(pri){
  hideCtx();if(!ctxTarget)return;
  if(ctxTarget.type==='note'){const n=notes.find(x=>x.id===ctxTarget.id);if(n){n.priority=pri;saveUserData();renderNotes();}}
  else{const t=(tasks[ctxTarget.date]||[]).find(x=>x.id===ctxTarget.id);if(t){t.priority=pri;saveUserData();renderTasks();}}
  toast('🎨 Priority updated');
}
function ctxDoDel(){hideCtx();if(!ctxTarget)return;if(ctxTarget.type==='note')delNote(ctxTarget.id,null);else delTask(ctxTarget.date,ctxTarget.id,null);}

function openEdit(type,id,date,e){
  if(e){e.preventDefault();e.stopPropagation();}
  editTarget={type,id,date};
  const item=type==='note'?notes.find(n=>n.id===id):(tasks[date]||[]).find(t=>t.id===id);
  if(!item)return;
  document.getElementById('mText').value=item.text;
  document.getElementById('mPri').value=item.priority;
  document.getElementById('overlay').classList.add('visible');
  setTimeout(()=>document.getElementById('mText').focus(),60);
}
function closeModal(){document.getElementById('overlay').classList.remove('visible');editTarget=null;}
function saveModal(){
  if(!editTarget)return;
  const txt=document.getElementById('mText').value.trim(), pri=document.getElementById('mPri').value;
  if(!txt)return;
  if(editTarget.type==='note'){const n=notes.find(x=>x.id===editTarget.id);if(n){n.text=txt;n.priority=pri;}renderNotes();}
  else{const t=(tasks[editTarget.date]||[]).find(x=>x.id===editTarget.id);if(t){t.text=txt;t.priority=pri;}renderTasks();}
  saveUserData();closeModal();toast('✅ Saved!');
}


function updateBadges(){
  document.getElementById('chaosBadge').textContent=notes.length+' thoughts';
  document.getElementById('tasksBadge').textContent=(tasks[getDP()]||[]).length+' tasks';
}
function updateAnalytics(){
  const t=todayStr(), all=Object.values(tasks).flat(), td=tasks[t]||[];
  document.getElementById('sDT').textContent=td.filter(x=>x.done).length;
  let wk=0; for(let i=0;i<7;i++)wk+=(tasks[offsetDate(t,-i)]||[]).filter(x=>x.done).length;
  document.getElementById('sDW').textContent=wk;
  let streak=0; for(let i=0;i<365;i++){const d=offsetDate(t,-i),c=(completedLog[d]||0)+(tasks[d]||[]).filter(x=>x.done).length;if(c>0)streak++;else if(i>0)break;}
  document.getElementById('sST').textContent=streak+'🔥';
  const done=all.filter(x=>x.done).length;
  document.getElementById('sRA').textContent=(notes.length+all.length)>0?Math.round(done/(notes.length+all.length)*100)+'%':'—';
  [['H','high'],['M','med'],['L','low']].forEach(([k,p])=>{const s=all.filter(x=>x.priority===p),d=s.filter(x=>x.done).length;document.getElementById('p'+k).style.width=(s.length?Math.round(d/s.length*100):0)+'%';document.getElementById('l'+k).textContent=d+'/'+s.length;});
  const ad=all.filter(x=>x.done).length;document.getElementById('pA').style.width=(all.length?Math.round(ad/all.length*100):0)+'%';document.getElementById('lA').textContent=ad+'/'+all.length;
  const chart=document.getElementById('wchart');chart.innerHTML='';
  const da='SMTWTFS'.split('');
  for(let i=6;i>=0;i--){const d=offsetDate(t,-i),cnt=(tasks[d]||[]).filter(x=>x.done).length,mx=Math.max(...Array.from({length:7},(_,j)=>(tasks[offsetDate(t,-j)]||[]).filter(x=>x.done).length),1),h=Math.max(4,Math.round(cnt/mx*45));
  chart.innerHTML+=`<div class="bwrap"><div class="wbar${d===t?' today':''}" style="height:${h}px"></div><div class="bday">${da[new Date(d+'T12:00:00').getDay()]}</div></div>`;}
}
function updatePending(){
  const t=todayStr(),pl=document.getElementById('plist');pl.innerHTML='';let any=false;
  Object.keys(tasks).sort().forEach(d=>{const p=(tasks[d]||[]).filter(x=>!x.done);if(!p.length)return;any=true;const over=d<t;
  pl.innerHTML+=`<div class="chip" onclick="goDate('${d}')" style="${over?'border-color:rgba(255,107,107,.4)':''}"> ${over?'🔴 ':''}${fmtDate(d).replace('📅 ','')}<span class="chcnt" style="${over?'':'background:var(--accent4)'}">${p.length}</span></div>`;});
  if(!any)pl.innerHTML='<span style="font-size:.72rem;color:var(--muted)">🎉 All caught up!</span>';
}
function goDate(d){document.getElementById('datePicker').value=d;renderTasks();}

function toggleAnalytics(){const p=document.getElementById('analyticsPanel');p.classList.toggle('visible');document.getElementById('btnA').classList.toggle('on',p.classList.contains('visible'));if(p.classList.contains('visible'))updateAnalytics();}
function togglePending(){const p=document.getElementById('pendingBar');p.classList.toggle('visible');document.getElementById('btnP').classList.toggle('on',p.classList.contains('visible'));if(p.classList.contains('visible'))updatePending();}
function toggleFocus(){const app=document.getElementById('boardApp');focusOn=!focusOn;if(focusOn&&deepOn){deepOn=false;app.classList.remove('deep-mode');document.getElementById('btnD').classList.remove('don');document.getElementById('deepBanner').classList.remove('visible');}app.classList.toggle('focus-mode',focusOn);document.getElementById('btnF').classList.toggle('fon',focusOn);toast(focusOn?'🎯 Focus Mode ON':'🎯 Focus Mode OFF');}
function toggleDeep(){const app=document.getElementById('boardApp');deepOn=!deepOn;if(deepOn&&focusOn){focusOn=false;app.classList.remove('focus-mode');document.getElementById('btnF').classList.remove('fon');}app.classList.toggle('deep-mode',deepOn);document.getElementById('btnD').classList.toggle('don',deepOn);document.getElementById('deepBanner').classList.toggle('visible',deepOn);toast(deepOn?'⚡ Deep Work ON':'⚡ Deep Work OFF');}


function setTimer(m,btn){resetTimer();timerTotal=m*60;timerSec=timerTotal;updTimer();document.querySelectorAll('.preset').forEach(b=>b.classList.remove('active'));btn.classList.add('active');}
function startTimer(){if(timerRunning)return;timerRunning=true;document.getElementById('tStart').style.display='none';document.getElementById('tPause').style.display='';timerIv=setInterval(()=>{if(timerSec<=0){clearInterval(timerIv);timerRunning=false;document.getElementById('tStart').style.display='';document.getElementById('tPause').style.display='none';toast('⏰ Focus session done! 🎉');completedLog[todayStr()]=(completedLog[todayStr()]||0)+1;saveUserData();return;}timerSec--;updTimer();},1000);}
function pauseTimer(){clearInterval(timerIv);timerRunning=false;document.getElementById('tStart').style.display='';document.getElementById('tPause').style.display='none';}
function resetTimer(){clearInterval(timerIv);timerRunning=false;timerSec=timerTotal;updTimer();document.getElementById('tStart').style.display='';document.getElementById('tPause').style.display='none';}
function updTimer(){const m=String(Math.floor(timerSec/60)).padStart(2,'0'),s=String(timerSec%60).padStart(2,'0');document.getElementById('timerDisp').textContent=m+':'+s;document.title=timerRunning?`⏱ ${m}:${s} — Brain Dump`:'🧠 Brain Dump Board';}


function todayStr(){return new Date().toISOString().split('T')[0];}
function offsetDate(base,n){const d=new Date(base+'T12:00:00');d.setDate(d.getDate()+n);return d.toISOString().split('T')[0];}
function fmtDate(d){const t=todayStr();if(d===t)return'📅 Today';if(d===offsetDate(t,-1))return'📅 Yesterday';if(d===offsetDate(t,1))return'📅 Tomorrow';const dt=new Date(d+'T12:00:00');return`📅 ${'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[dt.getDay()]}, ${dt.toLocaleString('default',{month:'short'})} ${dt.getDate()}`;}
function getDP(){return document.getElementById('datePicker').value||todayStr();}
function shiftDay(n){const dp=document.getElementById('datePicker');dp.value=offsetDate(dp.value||todayStr(),n);renderTasks();}
function goToday(){document.getElementById('datePicker').value=todayStr();renderTasks();}

document.getElementById('noteInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addNote();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(drag){drag.srcEl.classList.remove('grabbing');if(ghostEl){ghostEl.remove();ghostEl=null;}document.getElementById('chaosArea').classList.remove('over');document.getElementById('tasksArea').classList.remove('over');drag=null;}closeModal();closeUserDetail();hideCtx();}});
document.getElementById('mText').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.ctrlKey)saveModal();if(e.key==='Escape')closeModal();});


function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2);}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
let _tt;
function toast(msg){const el=document.getElementById('toastEl');el.textContent=msg;el.classList.add('show');clearTimeout(_tt);_tt=setTimeout(()=>el.classList.remove('show'),2200);}


loadUsers();
loadAssigned();
populateUserSelect();