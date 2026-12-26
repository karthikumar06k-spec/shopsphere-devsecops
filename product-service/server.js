import express from 'express';
const app=express();app.use(express.json());
const products=[
{id:'p-101',name:'Arc Ceramic Vase',category:'Home',description:'A sculptural accent for quiet corners.',price:38.00},
{id:'p-102',name:'Form Everyday Tote',category:'Accessories',description:'Roomy, durable and ready for anywhere.',price:26.50},
{id:'p-103',name:'Stillwater Bottle',category:'Wellness',description:'A considered companion for daily rituals.',price:32.00},
{id:'p-104',name:'Dune Desk Lamp',category:'Home',description:'Warm light for focused evenings.',price:64.00},
{id:'p-105',name:'Sunday Journal',category:'Stationery',description:'A little space for your big ideas.',price:18.00},
{id:'p-106',name:'Terra Travel Kit',category:'Accessories',description:'Thoughtful essentials, neatly together.',price:44.00}
];
app.get('/health',(_req,res)=>res.json({status:'ok',service:'product-service'}));
app.get('/products',(req,res)=>{const q=String(req.query.q||'').toLowerCase();const category=String(req.query.category||'');const result=products.filter(p=>(!q||`${p.name} ${p.description}`.toLowerCase().includes(q))&&(!category||p.category===category));res.json({count:result.length,products:result})});
app.get('/products/:id',(req,res)=>{const product=products.find(p=>p.id===req.params.id);if(!product)return res.status(404).json({error:'Product not found'});res.json({product})});
const port=process.env.PORT||3001;app.listen(port,'0.0.0.0',()=>console.log(`Product service listening on ${port}`));
