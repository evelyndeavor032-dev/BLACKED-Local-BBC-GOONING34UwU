module.exports = function installContentManager(app, db, helpers) {
  const esc = helpers.esc, page = helpers.page, card = helpers.card;
  db.pragma('foreign_keys = ON');
  db.exec("CREATE TABLE IF NOT EXISTS content_categories(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL COLLATE NOCASE UNIQUE,description TEXT NOT NULL DEFAULT '',sort_order INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS content_collections(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,slug TEXT NOT NULL UNIQUE,description TEXT NOT NULL DEFAULT '',collection_type TEXT NOT NULL DEFAULT 'custom',is_featured INTEGER NOT NULL DEFAULT 0,sort_order INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS content_collection_videos(collection_id INTEGER NOT NULL REFERENCES content_collections(id) ON DELETE CASCADE,video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(collection_id,video_id));");
  const add = db.prepare("INSERT OR IGNORE INTO content_categories(name) VALUES(?)");
  db.prepare("SELECT DISTINCT TRIM(category) AS name FROM videos WHERE TRIM(COALESCE(category,''))<>''").all().forEach(x => add.run(x.name));
  const categories = () => db.prepare("SELECT c.*,(SELECT COUNT(*) FROM videos v WHERE v.category=c.name) AS video_count FROM content_categories c ORDER BY sort_order,name COLLATE NOCASE").all();
  const collections = () => db.prepare("SELECT c.*,COUNT(cv.video_id) AS video_count FROM content_collections c LEFT JOIN content_collection_videos cv ON cv.collection_id=c.id GROUP BY c.id ORDER BY c.sort_order,c.created_at DESC").all();
  const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70) || 'collection';
  const clean = s => String(s || '').trim().slice(0,100);

  app.use((req,res,next) => {
    const send=res.send;
    res.send=function(body){if(typeof body==='string'&&body.includes('</nav>')){body=body.replace('</nav>','<a href="/manage-content">CONTENT MANAGER</a></nav>').replace('</head>','<link rel="stylesheet" href="/static/css/content-manager.css"></head>');if(req.path==='/'&&body.includes('</main>')){const featured=collections().filter(x=>x.is_featured);const block=featured.map(x=>'<a class="category" href="/collection/'+encodeURIComponent(x.slug)+'"><span>'+esc(x.name)+'</span><b>'+x.video_count+'</b></a>').join('');if(block)body=body.replace('</main>','<section class="section"><div class="section-head"><h2>FEATURED COLLECTIONS</h2><a href="/categories">VIEW ALL</a></div><div class="category-grid">'+block+'</div></section></main>');}}return send.call(this,body);};
    next();
  });

  app.get('/categories',(req,res)=>{
    const cats=categories(), cols=collections();
    const catHtml=cats.map(c=>'<a class="category" href="/category/'+encodeURIComponent(c.name)+'"><span>'+esc(c.name)+'</span><b>'+c.video_count+'</b></a>').join('') || '<div class="empty">No categories yet. Create one in Content Manager.</div>';
    const colHtml=cols.map(c=>'<a class="category" href="/collection/'+encodeURIComponent(c.slug)+'"><span>'+esc(c.name)+'</span><b>'+c.video_count+'</b></a>').join('') || '<div class="empty">No curated collections yet.</div>';
    res.send(page('Categories','<section class="section top"><div class="section-head"><h1>CATEGORIES</h1><a class="btn ghost" href="/manage-content">MANAGE CATEGORIES</a></div><div class="category-grid">'+catHtml+'</div><div class="section-head" style="margin-top:50px"><h2>CURATED COLLECTIONS</h2><a href="/manage-content">MANAGE</a></div><div class="category-grid">'+colHtml+'</div></section>'));
  });

  app.get('/manage-content',(req,res)=>{
    const cats=categories(), cols=collections(), vids=db.prepare("SELECT id,title,category,duration,size_bytes FROM videos ORDER BY id DESC").all();
    const catRows=cats.map(c=>'<div class="cm-row"><div><b>'+esc(c.name)+'</b><small>'+c.video_count+' video(s) · '+esc(c.description||'No description')+'</small></div><div class="row-actions"><button class="btn ghost" data-cat-edit="'+c.id+'" data-name="'+esc(c.name)+'" data-description="'+esc(c.description)+'">EDIT</button><button class="btn danger" data-cat-delete="'+c.id+'">DELETE</button></div></div>').join('')||'<div class="empty">No categories yet.</div>';
    const colRows=cols.map(c=>'<div class="cm-row"><div><b>'+esc(c.name)+'</b><small>'+c.video_count+' video(s) · '+esc(c.collection_type)+(c.is_featured?' · FEATURED':'')+'</small></div><div class="row-actions"><a class="btn ghost" href="/collection/'+encodeURIComponent(c.slug)+'">VIEW</a><button class="btn danger" data-col-delete="'+c.id+'">DELETE</button></div></div>').join('')||'<div class="empty">No collections yet.</div>';
    const options=cols.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('');
    const videoRows=vids.map(v=>'<label class="cm-video"><input type="checkbox" name="video_ids" value="'+v.id+'"><span>'+esc(v.title)+'<small>'+esc(v.category||'Uncategorized')+' · '+Math.round((Number(v.duration)||0)/60)+' min · '+Math.round((Number(v.size_bytes)||0)/1048576)+' MB</small></span></label>').join('')||'<div class="empty">Import videos using the existing Upload page.</div>';
    const html='<section class="section top cm-page"><div class="section-head"><div><div class="eyebrow">OWNER WORKSPACE</div><h1>CONTENT MANAGER</h1><p class="muted">Organize imported videos, categories and curated weekly collections.</p></div><span class="pill">v0.6</span></div>'+
    '<div class="cm-tabs"><button class="cm-tab active" data-tab="cats">CATEGORIES</button><button class="cm-tab" data-tab="cols">COLLECTIONS</button><button class="cm-tab" data-tab="assign">ASSIGN VIDEOS</button></div>'+
    '<section class="cm-panel active" id="tab-cats"><div class="cm-columns"><form id="catForm" class="cm-box"><h2>CREATE CATEGORY</h2><label>NAME<input name="name" maxlength="100" required placeholder="New This Week"></label><label>DESCRIPTION<textarea name="description" rows="3"></textarea></label><button class="btn">CREATE CATEGORY</button></form><div class="cm-box"><h2>EXISTING CATEGORIES</h2>'+catRows+'</div></div></section>'+
    '<section class="cm-panel" id="tab-cols"><div class="cm-columns"><form id="colForm" class="cm-box"><h2>CREATE COLLECTION</h2><label>NAME<input name="name" maxlength="100" required placeholder="Weekly Highlights"></label><label>DESCRIPTION<textarea name="description" rows="3"></textarea></label><label>TYPE<select name="collection_type"><option value="weekly">Weekly</option><option value="featured">Featured</option><option value="popular">Popular</option><option value="custom">Custom</option></select></label><label class="check"><input type="checkbox" name="is_featured"> Feature on homepage (saved for future homepage integration)</label><button class="btn">CREATE COLLECTION</button></form><div class="cm-box"><h2>COLLECTIONS</h2>'+colRows+'</div></div></section>'+
    '<section class="cm-panel" id="tab-assign"><div class="cm-box"><h2>ADD VIDEOS TO A COLLECTION</h2><p class="muted">This creates library references only. It does not move, copy or delete media files.</p><form id="assignForm"><label>COLLECTION<select name="collection_id" required>'+options+'</select></label><div class="cm-video-list">'+videoRows+'</div><button class="btn" '+(vids.length?'':'disabled')+'>ADD SELECTED VIDEOS</button></form></div></section><p id="cmStatus" class="cm-status"></p></section><script src="/static/js/content-manager.js"></script>';
    res.send(page('Content Manager',html));
  });

  app.get('/collection/:slug',(req,res)=>{
    const c=db.prepare("SELECT * FROM content_collections WHERE slug=?").get(req.params.slug);
    if(!c)return res.status(404).send(page('Not found','<div class="empty top">Collection not found.</div>'));
    const vids=db.prepare("SELECT v.* FROM videos v JOIN content_collection_videos cv ON cv.video_id=v.id WHERE cv.collection_id=? ORDER BY cv.added_at DESC").all(c.id);
    res.send(page(c.name,'<section class="section top"><div class="section-head"><div><div class="eyebrow">'+esc(c.collection_type.toUpperCase())+' COLLECTION</div><h1>'+esc(c.name)+'</h1><p class="muted">'+esc(c.description)+'</p></div><a class="btn ghost" href="/manage-content">MANAGE</a></div><div class="grid">'+(vids.map(card).join('')||'<div class="empty">This collection is empty.</div>')+'</div></section>'));
  });

  app.post('/api/content-manager/categories',(req,res)=>{
    const name=clean(req.body.name);if(!name)return res.status(400).json({error:'Category name is required.'});
    try{const x=db.prepare("INSERT INTO content_categories(name,description,sort_order) VALUES(?,?,?)").run(name,String(req.body.description||'').trim().slice(0,500),categories().length);res.json({ok:true,id:x.lastInsertRowid});}
    catch(e){res.status(409).json({error:'That category already exists.'});}
  });
  app.post('/api/content-manager/categories/:id/edit',(req,res)=>{
    const id=Number(req.params.id),old=db.prepare("SELECT * FROM content_categories WHERE id=?").get(id),name=clean(req.body.name);
    if(!old)return res.status(404).json({error:'Category not found.'});if(!name)return res.status(400).json({error:'Category name is required.'});
    try{db.transaction(()=>{db.prepare("UPDATE content_categories SET name=?,description=? WHERE id=?").run(name,String(req.body.description||'').trim().slice(0,500),id);db.prepare("UPDATE videos SET category=?,updated_at=CURRENT_TIMESTAMP WHERE category=?").run(name,old.name);})();res.json({ok:true});}
    catch(e){res.status(409).json({error:'That category name is already in use.'});}
  });
  app.post('/api/content-manager/categories/:id/delete',(req,res)=>{
    const id=Number(req.params.id),c=db.prepare("SELECT * FROM content_categories WHERE id=?").get(id);if(!c)return res.status(404).json({error:'Category not found.'});
    db.transaction(()=>{db.prepare("UPDATE videos SET category='Uncategorized',updated_at=CURRENT_TIMESTAMP WHERE category=?").run(c.name);db.prepare("DELETE FROM content_categories WHERE id=?").run(id);})();res.json({ok:true});
  });
  app.post('/api/content-manager/collections',(req,res)=>{
    const name=clean(req.body.name);if(!name)return res.status(400).json({error:'Collection name is required.'});
    let slug=slugify(name),n=2;while(db.prepare("SELECT id FROM content_collections WHERE slug=?").get(slug))slug=slugify(name)+'-'+n++;
    const x=db.prepare("INSERT INTO content_collections(name,slug,description,collection_type,is_featured,sort_order) VALUES(?,?,?,?,?,?)").run(name,String(req.body.description||'').trim().slice(0,500),slug,['weekly','featured','popular','custom'].includes(req.body.collection_type)?req.body.collection_type:'custom',(req.body.is_featured===true||req.body.is_featured==='true')?1:0,collections().length);
    res.json({ok:true,id:x.lastInsertRowid,slug});
  });
  app.post('/api/content-manager/collections/:id/delete',(req,res)=>{
    const x=db.prepare("DELETE FROM content_collections WHERE id=?").run(Number(req.params.id));if(!x.changes)return res.status(404).json({error:'Collection not found.'});res.json({ok:true});
  });
  app.post('/api/content-manager/collections/:id/videos',(req,res)=>{
    const id=Number(req.params.id);if(!db.prepare("SELECT id FROM content_collections WHERE id=?").get(id))return res.status(404).json({error:'Collection not found.'});
    const ids=Array.isArray(req.body.video_ids)?req.body.video_ids:[req.body.video_ids];
    const insert=db.prepare("INSERT OR IGNORE INTO content_collection_videos(collection_id,video_id) SELECT ?,id FROM videos WHERE id=?");
    db.transaction(values=>values.filter(Boolean).forEach(v=>insert.run(id,Number(v))))(ids);res.json({ok:true,requested:ids.length});
  });
};
