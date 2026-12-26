import express from 'express';
import cors from 'cors';
const app=express();app.use(cors());app.use(express.json());
const PRODUCT_URL=process.env.PRODUCT_SERVICE_URL||'http://product-service:3001';
const ORDER_URL=process.env.ORDER_SERVICE_URL||'http://order-service:3002';
app.get('/health',(_req,res)=>res.json({status:'ok',service:'api-gateway'}));
app.use('/products',async(req,res)=>{try{const upstream=await fetch(`${PRODUCT_URL}${req.originalUrl}`,{method:req.method,headers:{'content-type':'application/json'},body:['GET','HEAD'].includes(req.method)?undefined:JSON.stringify(req.body)});res.status(upstream.status).json(await upstream.json())}catch{res.status(502).json({error:'Product service unavailable'})}});
app.use('/orders',async(req,res)=>{try{const upstream=await fetch(`${ORDER_URL}${req.originalUrl}`,{method:req.method,headers:{'content-type':'application/json'},body:['GET','HEAD'].includes(req.method)?undefined:JSON.stringify(req.body)});res.status(upstream.status).json(await upstream.json())}catch{res.status(502).json({error:'Order service unavailable'})}});
const port=process.env.PORT||3000;app.listen(port,'0.0.0.0',()=>console.log(`API gateway listening on ${port}`));
