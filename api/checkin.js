import {createHandler} from '../lib/checkin.js';

// Vercel owns the HTTP listener. Only this route needs a server runtime.
export default async function checkin(req,res) {
  try {
    return await createHandler(process.env)(req,res);
  } catch (error) {
    console.error('Check-in request failed', error.name);
    if (!res.headersSent) {
      res.writeHead(500, {'Content-Type':'application/json','Cache-Control':'no-store'});
    }
    res.end(JSON.stringify({error:'Scanner unavailable. Contact the event owner.'}));
  }
}
