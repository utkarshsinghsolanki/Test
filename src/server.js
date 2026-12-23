const express = require('express');
const helmet = require('helmet');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');
const {ensureAdmin, verifyPassword, requireAuth} = require('./auth');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const sessions = new Map();
const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
ensureAdmin();

app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'1mb'}));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((req,res,next)=>{
  const sid = req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('medicare_sid='))?.slice(13);
  req.session = sid ? sessions.get(sid) : null;
  req.sessionId = sid;
  next();
});
function setSession(res, user) {
  const sid = crypto.randomBytes(32).toString('hex');
  sessions.set(sid, {user});
  res.setHeader('Set-Cookie', `medicare_sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
}
function clearSession(req,res) {
  if(req.sessionId) sessions.delete(req.sessionId);
  res.setHeader('Set-Cookie','medicare_sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
}
const num = (v, d=0) => Number.isFinite(Number(v)) ? Number(v) : d;
const round = n => Math.round((n + Number.EPSILON)*100)/100;
const safeProduct = p => ({...p, prescription_required:!!p.prescription_required, active:!!p.active});

app.post('/api/auth/login',(req,res)=>{
  const {username,password} = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(String(username||''));
  if(!user || !verifyPassword(String(password||''), user.salt, user.password_hash)) return res.status(401).json({error:'Invalid username or password'});
  setSession(res,{id:user.id,username:user.username});
  res.json({user:{id:user.id,username:user.username}});
});
app.post('/api/auth/logout',(req,res)=>{clearSession(req,res);res.json({ok:true});});
app.get('/api/auth/me',(req,res)=>res.json({user:req.session?.user||null}));

app.get('/api/public/products',(req,res)=>{
  const q = `%${String(req.query.q||'').trim()}%`;
  const rows = db.prepare(`SELECT p.*, COALESCE(SUM(CASE WHEN b.expiry > date('now') THEN b.qty ELSE 0 END),0) stock
    FROM products p LEFT JOIN batches b ON b.product_id=p.id
    WHERE p.active=1 AND (p.name LIKE ? OR p.brand LIKE ? OR p.composition LIKE ? OR p.manufacturer LIKE ?)
    GROUP BY p.id ORDER BY p.name LIMIT 200`).all(q,q,q,q).map(safeProduct);
  res.json(rows);
});
app.get('/api/public/categories',(req,res)=>{
  res.json(db.prepare('SELECT DISTINCT category FROM products WHERE active=1 ORDER BY category').all().map(x=>x.category));
});

app.use('/api/admin',requireAuth);
app.get('/api/admin/summary',(req,res)=>{
  const today = db.prepare("SELECT COALESCE(SUM(total),0) total, COUNT(*) bills FROM sales WHERE date(created_at)=date('now','localtime')").get();
  const stock = db.prepare("SELECT COUNT(*) products, COALESCE(SUM(qty),0) units FROM batches WHERE expiry > date('now')").get();
  const low = db.prepare(`SELECT p.name, SUM(b.qty) qty FROM products p JOIN batches b ON b.product_id=p.id WHERE b.expiry>date('now') GROUP BY p.id HAVING SUM(b.qty)<=10 ORDER BY qty LIMIT 10`).all();
  const expiry = db.prepare(`SELECT p.name,b.batch_no,b.expiry,b.qty FROM batches b JOIN products p ON p.id=b.product_id WHERE b.expiry<=date('now','+90 days') ORDER BY b.expiry LIMIT 12`).all();
  const recent = db.prepare('SELECT * FROM sales ORDER BY id DESC LIMIT 8').all();
  res.json({today,stock,low,expiry,recent});
});
app.get('/api/admin/products',(req,res)=>{
  const q=`%${String(req.query.q||'').trim()}%`;
  const rows=db.prepare(`SELECT p.*, COALESCE((SELECT SUM(qty) FROM batches WHERE product_id=p.id),0) stock FROM products p WHERE p.name LIKE ? OR p.brand LIKE ? OR p.composition LIKE ? ORDER BY p.name`).all(q,q,q).map(safeProduct);
  res.json(rows);
});
app.post('/api/admin/products',(req,res)=>{
  const p=req.body||{};
  if(!String(p.name||'').trim()) return res.status(400).json({error:'Medicine name is required'});
  const info=db.prepare(`INSERT INTO products(name,brand,composition,category,strength,form,manufacturer,hsn,gst_rate,mrp,sale_price,prescription_required)
    VALUES(@name,@brand,@composition,@category,@strength,@form,@manufacturer,@hsn,@gst_rate,@mrp,@sale_price,@prescription_required)`).run({
    name:String(p.name).trim(),brand:p.brand||'',composition:p.composition||'',category:p.category||'General',strength:p.strength||'',form:p.form||'',manufacturer:p.manufacturer||'',hsn:p.hsn||'',gst_rate:num(p.gst_rate),mrp:num(p.mrp),sale_price:num(p.sale_price),prescription_required:p.prescription_required?1:0
  });
  res.status(201).json({id:info.lastInsertRowid});
});
app.put('/api/admin/products/:id',(req,res)=>{
  const p=req.body||{};
  const old=db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if(!old) return res.status(404).json({error:'Product not found'});
  db.prepare(`UPDATE products SET name=?,brand=?,composition=?,category=?,strength=?,form=?,manufacturer=?,hsn=?,gst_rate=?,mrp=?,sale_price=?,prescription_required=?,active=? WHERE id=?`).run(
    p.name??old.name,p.brand??old.brand,p.composition??old.composition,p.category??old.category,p.strength??old.strength,p.form??old.form,p.manufacturer??old.manufacturer,p.hsn??old.hsn,num(p.gst_rate,old.gst_rate),num(p.mrp,old.mrp),num(p.sale_price,old.sale_price),p.prescription_required===undefined?old.prescription_required:(p.prescription_required?1:0),p.active===undefined?old.active:(p.active?1:0),req.params.id);
  res.json({ok:true});
});
app.delete('/api/admin/products/:id',(req,res)=>{
  db.prepare('UPDATE products SET active=0 WHERE id=?').run(req.params.id);
  res.json({ok:true});
});
app.get('/api/admin/batches',(req,res)=>{
  res.json(db.prepare(`SELECT b.*,p.name product_name FROM batches b JOIN products p ON p.id=b.product_id ORDER BY b.expiry`).all());
});
app.post('/api/admin/batches',(req,res)=>{
  const b=req.body||{};
  if(!b.product_id||!b.batch_no||!b.expiry||num(b.qty)<0) return res.status(400).json({error:'Product, batch, expiry and valid quantity are required'});
  const info=db.prepare('INSERT INTO batches(product_id,batch_no,expiry,qty,purchase_price,mrp,supplier) VALUES(?,?,?,?,?,?,?)').run(b.product_id,b.batch_no,b.expiry,num(b.qty),num(b.purchase_price),num(b.mrp),b.supplier||'');
  db.prepare("INSERT INTO inventory_movements(product_id,batch_id,movement_type,qty,note) VALUES(?,?,'PURCHASE',?,?)").run(b.product_id,info.lastInsertRowid,num(b.qty),'Opening stock / batch entry');
  res.status(201).json({id:info.lastInsertRowid});
});
app.get('/api/admin/suppliers',(req,res)=>res.json(db.prepare('SELECT * FROM suppliers ORDER BY name').all()));
app.post('/api/admin/suppliers',(req,res)=>{
  const s=req.body||{};
  if(!String(s.name||'').trim()) return res.status(400).json({error:'Supplier name required'});
  const info=db.prepare('INSERT INTO suppliers(name,gstin,phone,address) VALUES(?,?,?,?)').run(s.name,s.gstin||'',s.phone||'',s.address||'');
  res.status(201).json({id:info.lastInsertRowid});
});
app.post('/api/admin/sales',(req,res)=>{
  const {items,customer_name='Walk-in customer',customer_phone='',payment_method='Cash',discount=0,place_of_supply='intra'}=req.body||{};
  if(!Array.isArray(items)||!items.length) return res.status(400).json({error:'Add at least one item'});
  const transaction=db.transaction(()=>{
    let subtotal=0,taxable=0,cgst=0,sgst=0,igst=0;
    const prepared=[];
    for(const item of items){
      const product=db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(item.product_id);
      if(!product) throw new Error('A selected product is unavailable');
      const qty=Math.floor(num(item.qty));
      if(qty<1) throw new Error('Quantity must be at least one');
      const batch=db.prepare(`SELECT * FROM batches WHERE product_id=? AND qty>=? AND expiry>date('now') ORDER BY expiry,id LIMIT 1`).get(product.id,qty);
      if(!batch) throw new Error(`Insufficient unexpired stock for ${product.name}`);
      const unit=num(item.unit_price,product.sale_price||product.mrp);
      const gross=round(unit*qty);
      const rate=num(product.gst_rate);
      const base=round(gross/(1+rate/100));
      const tax=round(gross-base);
      const c=place_of_supply==='intra'?round(tax/2):0;
      const s=place_of_supply==='intra'?round(tax-c):0;
      const i=place_of_supply==='inter'?tax:0;
      prepared.push({product,batch,qty,unit,gross,base,c,s,i,rate});
      subtotal+=gross; taxable+=base; cgst+=c; sgst+=s; igst+=i;
    }
    const disc=Math.max(0,Math.min(num(discount),subtotal));
    const factor=subtotal?((subtotal-disc)/subtotal):1;
    taxable=round(taxable*factor);cgst=round(cgst*factor);sgst=round(sgst*factor);igst=round(igst*factor);
    const total=round(subtotal-disc);
    const invoiceNo='INV-'+new Date().getFullYear()+'-'+String(Date.now()).slice(-8);
    const sale=db.prepare(`INSERT INTO sales(invoice_no,customer_name,customer_phone,subtotal,discount,taxable,cgst,sgst,igst,total,payment_method)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(invoiceNo,customer_name,customer_phone,round(subtotal),round(disc),taxable,cgst,sgst,igst,total,payment_method);
    for(const x of prepared){
      db.prepare('UPDATE batches SET qty=qty-? WHERE id=? AND qty>=?').run(x.qty,x.batch.id,x.qty);
      db.prepare(`INSERT INTO sale_items(sale_id,product_id,batch_id,product_name,batch_no,qty,unit_price,gst_rate,taxable,cgst,sgst,igst,line_total)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(sale.lastInsertRowid,x.product.id,x.batch.id,x.product.name,x.batch.batch_no,x.qty,x.unit,x.base,x.rate,x.c,x.s,x.i,round(x.gross*(1-disc/(subtotal||1))));
      db.prepare("INSERT INTO inventory_movements(product_id,batch_id,movement_type,qty,note) VALUES(?,?,'SALE',?,?)").run(x.product.id,x.batch.id,-x.qty,invoiceNo);
    }
    return {id:sale.lastInsertRowid,invoice_no:invoiceNo,total,taxable,cgst,sgst,igst};
  });
  try {res.status(201).json(transaction());} catch(e){res.status(400).json({error:e.message});}
});
app.get('/api/admin/sales',(req,res)=>{
  const from=req.query.from||'2000-01-01',to=req.query.to||'2099-12-31';
  res.json(db.prepare("SELECT * FROM sales WHERE date(created_at)>=date(?) AND date(created_at)<=date(?) ORDER BY id DESC LIMIT 1000").all(from,to));
});
app.get('/api/admin/sales/:id',(req,res)=>{
  const sale=db.prepare('SELECT * FROM sales WHERE id=?').get(req.params.id);
  if(!sale)return res.status(404).json({error:'Invoice not found'});
  sale.items=db.prepare('SELECT * FROM sale_items WHERE sale_id=?').all(sale.id);
  res.json(sale);
});
app.get('/api/admin/reports/gst',(req,res)=>{
  const from=req.query.from||'2000-01-01',to=req.query.to||'2099-12-31';
  const sales=db.prepare(`SELECT COUNT(*) invoices,COALESCE(SUM(taxable),0) taxable,COALESCE(SUM(cgst),0) cgst,COALESCE(SUM(sgst),0) sgst,COALESCE(SUM(igst),0) igst,COALESCE(SUM(total),0) total FROM sales WHERE date(created_at)>=date(?) AND date(created_at)<=date(?)`).get(from,to);
  const hsn=db.prepare(`SELECT p.hsn,si.gst_rate,COUNT(*) lines,SUM(si.taxable) taxable,SUM(si.cgst) cgst,SUM(si.sgst) sgst,SUM(si.igst) igst FROM sale_items si JOIN products p ON p.id=si.product_id JOIN sales s ON s.id=si.sale_id WHERE date(s.created_at)>=date(?) AND date(s.created_at)<=date(?) GROUP BY p.hsn,si.gst_rate ORDER BY p.hsn`).all(from,to);
  res.json({sales,hsn});
});
app.get('/api/admin/reports/stock',(req,res)=>{
  res.json(db.prepare(`SELECT p.id,p.name,p.category,COALESCE(SUM(CASE WHEN b.expiry>date('now') THEN b.qty ELSE 0 END),0) available_stock,COALESCE(SUM(b.qty*b.purchase_price),0) stock_cost FROM products p LEFT JOIN batches b ON b.product_id=p.id WHERE p.active=1 GROUP BY p.id ORDER BY p.name`).all());
});
app.get('/api/admin/movements',(req,res)=>res.json(db.prepare(`SELECT m.*,p.name product_name,b.batch_no FROM inventory_movements m JOIN products p ON p.id=m.product_id LEFT JOIN batches b ON b.id=m.batch_id ORDER BY m.id DESC LIMIT 200`).all()));
app.post('/api/admin/expenses',(req,res)=>{
  const e=req.body||{};
  if(!e.description||num(e.amount)<=0||!e.expense_date)return res.status(400).json({error:'Description, positive amount and date required'});
  const info=db.prepare('INSERT INTO expenses(description,amount,expense_date) VALUES(?,?,?)').run(e.description,num(e.amount),e.expense_date);
  res.status(201).json({id:info.lastInsertRowid});
});
app.get('/api/admin/expenses',(req,res)=>res.json(db.prepare('SELECT * FROM expenses ORDER BY expense_date DESC').all()));

app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'..','public','index.html')));
app.listen(PORT,()=>console.log(`MediCare Pharmacy running at http://localhost:${PORT}`));
