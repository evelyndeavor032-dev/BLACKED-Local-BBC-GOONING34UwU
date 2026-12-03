const crypto = require('crypto');

module.exports = function installHostManager(app, db, h) {
  const config = h.config || {}, password = String(config.hostPassword || process.env.BLACKED_HOST_PASSWORD || '');
  const sessions = new Map(), attempts = new Map(), sessionMs = 12 * 60 * 60 * 1000;
  const {page,esc,card} = h;
  db.pragma('foreign_keys = ON');
  db.exec([
    "CREATE TABLE IF NOT EXISTS content_categories(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL COLLATE NOCASE UNIQUE,description TEXT NOT NULL DEFAULT '',sort_order INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS content_collections(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,slug TEXT NOT NULL UNIQUE,description TEXT NOT NULL DEFAULT '',collection_type TEXT NOT NULL DEFAULT 'custom',is_featured INTEGER NOT NULL DEFAULT 0,sort_order INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS content_collection_videos(collection_id INTEGER NOT NULL REFERENCES content_collections(id) ON DELETE CASCADE,video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(collection_id,video_id))"
  ].join(';'));
  const add = db.prepare('INSERT OR IGNORE INTO content_categories(name) VALUES(?)');
  db.prepare("SELECT DISTINCT TRIM(category) name FROM videos WHERE TRIM(COALESCE(category,''))<>''").all().forEach(x=>add.run(x.name));
  const cats=()=>db.prepare("SELECT c.*,(SELECT COUNT(*) FROM videos v WHERE v.category=c.name) video_count FROM content_categories c ORDER BY c.sort_order,c.name COLLATE NOCASE").all();
  const cols=()=>db.prepare("SELECT c.*,COUNT(cv.video_id) video_count FROM content_collections c LEFT JOIN content_collection_videos cv ON cv.collection_id=c.id GROUP BY c.id ORDER BY c.sort_order,c.created_at DESC").all();
  const clean=s=>String(s||'').trim().slice(0,100);
  const slug=s=>String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70)||'collection';
  function local(req){const ip=String(req.socket.remoteAddress||'').replace(/^::ffff:/,'');return ip==='127.0.0.1'||ip==='::1';}
  function cookie(req){const x=String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('bl_host='));return x?decodeURIComponent(x.slice(8)):'';}
  function valid(req){const t=cookie(req),expiry=sessions.get(t);if(!t||!expiry||expiry<Date.now()){if(t)sessions.delete(t);return false;}sessions.set(t,Date.now()+sessionMs);return true;}
  function origin(req){const o=req.get('origin');if(!o)return req.method==='GET';try{return new URL(o).host===req.get('host');}catch{return false;}}
  function loginPage(message){
    const disabled=!password;
    const body='<section class="section top narrow host-login"><div class="eyebrow">PRIVATE OWNER ACCESS</div><h1>HOST</h1><p class="muted">'+(disabled?'Host access is disabled until you set a password in BLACKED_v04/config.json.':'Sign in with your owner password to manage categories and collections.')+'</p>'+
      (disabled?'<div class="host-message">Set the hostPassword value in config.json, save the file and restart BLACKED Local.</div>':'<form id="hostLogin" class="upload" method="post" action="/host/login"><label>HOST PASSWORD<input type="password" name="password" autocomplete="current-password" required autofocus></label><button class="btn">SIGN IN</button></form>')+
      '<p id="hostMessage" class="host-message">'+esc(message||'')+'</p></section>'+(disabled?'':'<script src="/static/js/host.js"></script>');
    return page('Host',body);
  }
  function guard(req,res,next){
    if(!local(req)||!origin(req))return res.status(403).json({error:'Host access is local-only and same-origin.'});
    if(!password)return res.status(503).json({error:'Set hostPassword in config.json first.'});
    if(!valid(req))return res.status(401).json({error:'Host session expired. Sign in again.'});
    next();
  }

  app.use((req,res,next)=>{
    const send=res.send;
    res.send=function(body){
      if(typeof body==='string'&&body.includes('</nav>')){
        body=body.replace('</nav>','<a href="/host">HOST</a></nav>').replace('</head>','<link rel="stylesheet" href="/static/css/host.css"></head>');
        if(req.path==='/'&&body.includes('</main>')){
          const block=cols().filter(x=>x.is_featured).map(x=>'<a class="category" href="/collection/'+encodeURIComponent(x.slug)+'"><span>'+esc(x.name)+'</span><b>'+x.video_count+'</b></a>').join('');
          if(block)body=body.replace('</main>','<section class="section"><div class="section-head"><h2>FEATURED COLLECTIONS</h2><a href="/categories">VIEW ALL</a></div><div class="category-grid">'+block+'</div></section></main>');
        }
      }
      return send.call(this,body);
    };
    next();
  });

  app.get('/host',(req,res)=>{
    if(!password)return res.status(503).send(loginPage(''));
    if(!valid(req))return res.send(loginPage(''));
    const categories=cats(),collections=cols(),videos=db.prepare('SELECT id,title,category,duration,size_bytes FROM videos ORDER BY id DESC').all();
    const catRows=categories.map(c=>'<div class="host-row"><div><b>'+esc(c.name)+'</b><small>'+c.video_count+' video(s) · '+esc(c.description||'No description')+'</small></div><div class="host-actions"><button class="btn ghost" data-cat-edit="'+c.id+'" data-name="'+esc(c.name)+'" data-description="'+esc(c.description)+'">EDIT</button><button class="btn danger" data-cat-delete="'+c.id+'">DELETE</button></div></div>').join('')||'<div class="empty">No categories yet.</div>';
    const colRows=collections.map(c=>'<div class="host-row"><div><b>'+esc(c.name)+'</b><small>'+c.video_count+' video(s) · '+esc(c.collection_type)+(c.is_featured?' · FEATURED':'')+'</small></div><div class="host-actions"><a class="btn ghost" href="/collection/'+encodeURIComponent(c.slug)+'">VIEW</a><button class="btn danger" data-col-delete="'+c.id+'">DELETE</button></div></div>').join('')||'<div class="empty">No collections yet.</div>';
    const options=collections.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('');
    const videoRows=videos.map(v=>'<label class="host-video"><input type="checkbox" name="video_ids" value="'+v.id+'"><span>'+esc(v.title)+'<small>'+esc(v.category||'Uncategorized')+' · '+Math.round((Number(v.duration)||0)/60)+' min · '+Math.round((Number(v.size_bytes)||0)/1048576)+' MB</small></span></label>').join('')||'<div class="empty">Import videos using the existing Upload page.</div>';
    const body='<section class="section top host-page"><div class="section-head"><div><div class="eyebrow">PRIVATE OWNER WORKSPACE</div><h1>HOST</h1><p class="muted">Create categories, curate collections and organize your existing library.</p></div><form method="post" action="/host/logout"><button class="btn ghost">SIGN OUT</button></form></div>'+
      '<div class="host-tabs"><button class="host-tab active" data-tab="categories">CATEGORIES</button><button class="host-tab" data-tab="collections">COLLECTIONS</button><button class="host-tab" data-tab="assign">ASSIGN VIDEOS</button></div>'+
      '<section class="host-panel active" id="panel-categories"><div class="host-columns"><form id="categoryForm" class="host-box"><h2>CREATE CATEGORY</h2><label>NAME<input name="name" maxlength="100" required placeholder="New This Week"></label><label>DESCRIPTION<textarea name="description" rows="3"></textarea></label><button class="btn">CREATE CATEGORY</button></form><div class="host-box"><h2>EXISTING CATEGORIES</h2>'+catRows+'</div></div></section>'+
      '<section class="host-panel" id="panel-collections"><div class="host-columns"><form id="collectionForm" class="host-box"><h2>CREATE COLLECTION</h2><label>NAME<input name="name" maxlength="100" required placeholder="Weekly Highlights"></label><label>DESCRIPTION<textarea name="description" rows="3"></textarea></label><label>TYPE<select name="collection_type"><option value="weekly">Weekly</option><option value="featured">Featured</option><option value="popular">Popular</option><option value="custom">Custom</option></select></label><label class="host-check"><input type="checkbox" name="is_featured"> FEATURE ON HOMEPAGE</label><button class="btn">CREATE COLLECTION</button></form><div class="host-box"><h2>EXISTING COLLECTIONS</h2>'+colRows+'</div></div></section>'+
      '<section class="host-panel" id="panel-assign"><div class="host-box"><h2>ADD VIDEOS TO A COLLECTION</h2><p class="muted">Collection membership references existing videos; files are not copied or moved.</p><form id="assignForm"><label>COLLECTION<select name="collection_id" required>'+options+'</select></label><div class="host-video-list">'+videoRows+'</div><button class="btn" '+(videos.length&&collections.length?'':'disabled')+'>ADD SELECTED VIDEOS</button></form></div></section><p id="hostStatus" class="host-status"></p></section><script src="/static/js/host.js"></script>';
    res.send(page('Host',body));
  });

  app.post('/host/login',(req,res)=>{
    if(!local(req)||!origin(req))return res.status(403).send(loginPage('Request blocked.'));
    if(!password)return res.status(503).send(loginPage(''));
    const ip=String(req.socket.remoteAddress||'local'),a=attempts.get(ip)||{count:0,until:0};
    if(a.until>Date.now())return res.status(429).send(loginPage('Too many attempts. Wait 15 minutes.'));
    const given=Buffer.from(String(req.body.password||'')),expected=Buffer.from(password);
    const match=given.length===expected.length&&crypto.timingSafeEqual(given,expected);
    if(!match){a.count++;if(a.count>=6){a.count=0;a.until=Date.now()+900000;}attempts.set(ip,a);return res.status(401).send(loginPage('Incorrect password.'));}
    attempts.delete(ip);const token=crypto.randomBytes(32).toString('hex');sessions.set(token,Date.now()+sessionMs);
    res.setHeader('Set-Cookie','bl_host='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200');res.redirect('/host');
  });
  app.post('/host/logout',(req,res)=>{const t=cookie(req);if(t)sessions.delete(t);res.setHeader('Set-Cookie','bl_host=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');res.redirect('/host');});
  app.get('/manage-content',(req,res)=>res.redirect('/host'));

  app.get('/categories',(req,res)=>{
    const a=cats(),b=cols();
    const ca=a.map(c=>'<a class="category" href="/category/'+encodeURIComponent(c.name)+'"><span>'+esc(c.name)+'</span><b>'+c.video_count+'</b></a>').join('')||'<div class="empty">No categories yet.</div>';
    const co=b.map(c=>'<a class="category" href="/collection/'+encodeURIComponent(c.slug)+'"><span>'+esc(c.name)+'</span><b>'+c.video_count+'</b></a>').join('')||'<div class="empty">No curated collections yet.</div>';
    res.send(page('Categories','<section class="section top"><div class="section-head"><h1>CATEGORIES</h1></div><div class="category-grid">'+ca+'</div><div class="section-head" style="margin-top:50px"><h2>CURATED COLLECTIONS</h2></div><div class="category-grid">'+co+'</div></section>'));
  });
  app.get('/collection/:slug',(req,res)=>{
    const c=db.prepare('SELECT * FROM content_collections WHERE slug=?').get(req.params.slug);
    if(!c)return res.status(404).send(page('Not found','<div class="empty top">Collection not found.</div>'));
    const rows=db.prepare('SELECT v.* FROM videos v JOIN content_collection_videos cv ON cv.video_id=v.id WHERE cv.collection_id=? ORDER BY cv.added_at DESC').all(c.id);
    res.send(page(c.name,'<section class="section top"><div class="section-head"><div><div class="eyebrow">'+esc(c.collection_type.toUpperCase())+' COLLECTION</div><h1>'+esc(c.name)+'</h1><p class="muted">'+esc(c.description)+'</p></div></div><div class="grid">'+(rows.map(card).join('')||'<div class="empty">This collection is empty.</div>')+'</div></section>'));
  });

  app.use('/api/host',guard);
  app.post('/api/host/categories',(req,res)=>{
    const name=clean(req.body.name);if(!name)return res.status(400).json({error:'Category name is required.'});
    try{const r=db.prepare('INSERT INTO content_categories(name,description,sort_order) VALUES(?,?,?)').run(name,String(req.body.description||'').trim().slice(0,500),cats().length);res.json({ok:true,id:r.lastInsertRowid});}
    catch{res.status(409).json({error:'That category already exists.'});}
  });
  app.post('/api/host/categories/:id/edit',(req,res)=>{
    const id=Number(req.params.id),old=db.prepare('SELECT * FROM content_categories WHERE id=?').get(id),name=clean(req.body.name);
    if(!old)return res.status(404).json({error:'Category not found.'});if(!name)return res.status(400).json({error:'Category name is required.'});
    try{db.transaction(()=>{db.prepare('UPDATE content_categories SET name=?,description=? WHERE id=?').run(name,String(req.body.description||'').trim().slice(0,500),id);db.prepare('UPDATE videos SET category=?,updated_at=CURRENT_TIMESTAMP WHERE category=?').run(name,old.name);})();res.json({ok:true});}
    catch{res.status(409).json({error:'That category name is already in use.'});}
  });
  app.post('/api/host/categories/:id/delete',(req,res)=>{
    const id=Number(req.params.id),c=db.prepare('SELECT * FROM content_categories WHERE id=?').get(id);if(!c)return res.status(404).json({error:'Category not found.'});
    db.transaction(()=>{db.prepare("UPDATE videos SET category='Uncategorized',updated_at=CURRENT_TIMESTAMP WHERE category=?").run(c.name);db.prepare('DELETE FROM content_categories WHERE id=?').run(id);})();res.json({ok:true});
  });
  app.post('/api/host/collections',(req,res)=>{
    const name=clean(req.body.name);if(!name)return res.status(400).json({error:'Collection name is required.'});
    let s=slug(name),n=2;while(db.prepare('SELECT id FROM content_collections WHERE slug=?').get(s))s=slug(name)+'-'+n++;
    const r=db.prepare('INSERT INTO content_collections(name,slug,description,collection_type,is_featured,sort_order) VALUES(?,?,?,?,?,?)').run(name,String(req.body.description||'').trim().slice(0,500),s,['weekly','featured','popular','custom'].includes(req.body.collection_type)?req.body.collection_type:'custom',req.body.is_featured?1:0,cols().length);
    res.json({ok:true,id:r.lastInsertRowid,slug:s});
  });
  app.post('/api/host/collections/:id/delete',(req,res)=>{
    const r=db.prepare('DELETE FROM content_collections WHERE id=?').run(Number(req.params.id));if(!r.changes)return res.status(404).json({error:'Collection not found.'});res.json({ok:true});
  });
  app.post('/api/host/collections/:id/videos',(req,res)=>{
    const id=Number(req.params.id);if(!db.prepare('SELECT id FROM content_collections WHERE id=?').get(id))return res.status(404).json({error:'Collection not found.'});
    const ids=Array.isArray(req.body.video_ids)?req.body.video_ids:[req.body.video_ids],insert=db.prepare('INSERT OR IGNORE INTO content_collection_videos(collection_id,video_id) SELECT ?,id FROM videos WHERE id=?');
    db.transaction(values=>values.filter(Boolean).forEach(v=>insert.run(id,Number(v))))(ids);res.json({ok:true,requested:ids.length});
  });
};
