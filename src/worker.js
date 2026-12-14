const EXPECTED_AUD = "922640095405-nl2m6ingvuqhhmh3oml8tdg152mphhhd.apps.googleusercontent.com";

async function verifyGoogleToken(idToken) {
  const res = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken));
  if (!res.ok) return null;
  const info = await res.json();
  if (info.aud !== EXPECTED_AUD || !info.sub) return null;
  return { sub: info.sub, email: info.email || "" };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync") {
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!token) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
      const user = await verifyGoogleToken(token);
      if (!user) return Response.json({ error: "로그인 인증이 만료되었습니다." }, { status: 401 });
      if (request.method === "GET") {
        const row = await env.DB.prepare("SELECT data_json, updated_at FROM user_sync WHERE user_id = ?").bind(user.sub).first();
        return Response.json({
          email: user.email,
          data: row ? JSON.parse(row.data_json || "{}") : { lines: [], favorites: [] },
          updated_at: row ? row.updated_at : null
        });
      }
      if (request.method === "POST") {
        const body = await request.json();
        const payload = JSON.stringify({
          lines: Array.isArray(body.lines) ? body.lines : [],
          favorites: Array.isArray(body.favorites) ? body.favorites : []
        });
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO user_sync (user_id, email, data_json, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             email = excluded.email, data_json = excluded.data_json, updated_at = excluded.updated_at`
        ).bind(user.sub, user.email, payload, now).run();
        return Response.json({ ok: true, updated_at: now });
      }
      return Response.json({ error: "지원하지 않는 요청입니다." }, { status: 405 });
    }
    const asset=path=>env.ASSETS.fetch(new URL(path,url).href)
    const catalog=async()=> (await asset('/data/plans-live.json')).json()
    if(url.pathname==='/api/plans-live') return asset('/data/plans-live.json')
    if(url.pathname==='/api/visit'||url.pathname==='/api/report'){
      if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return new Response(null,{status:403})
      const day=new Date(Date.now()+32400000).toISOString().slice(0,10)
      if(url.pathname==='/api/visit'){
        const fresh=!request.headers.get('cookie')?.split(/;\s*/).includes('yp_day='+day)
        if(fresh)await env.DB.prepare('INSERT INTO visits_v7(day,n) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET n=n+1').bind(day).run()
        const counts=await env.DB.prepare('SELECT coalesce(sum(CASE WHEN day=? THEN n ELSE 0 END),0) today, coalesce(sum(n),0) total FROM visits_v7').bind(day).first()
        return Response.json(counts,{headers:{'Cache-Control':'no-store','Set-Cookie':`yp_day=${day}; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Lax`}})
      }
      const b=await request.json().catch(()=>null)
      if(!Number.isInteger(b?.price)||b.price<0||b.price>1000000||!(await catalog()).plans.some(p=>p.id===b.id))return new Response(null,{status:400})
      await env.DB.prepare('INSERT INTO reports_v7(plan_id,price) VALUES (?,?)').bind(b.id,b.price).run()
      return Response.json({ok:true})
    }
    if(url.pathname==='/'&&url.searchParams.has('plan')){
      const p=(await catalog()).plans.find(x=>x.id===url.searchParams.get('plan'))
      if(p){
        const og={title:p.brand+' · '+p.name,description:`${p.observed_date} 표시 월요금 ${p.fee?p.fee+'원':'미확인'} · 12개월 예상 월평균 ${p.total?Math.round(p.total/12)+'원':'미확인'}`,image:'https://mvnopick.com/assets/hero.webp',url:'https://mvnopick.com/?plan='+encodeURIComponent(p.id)}
        const rewriter=new HTMLRewriter()
        for(const [k,v] of Object.entries(og))rewriter.on(`meta[property="og:${k}"]`,{element(e){e.setAttribute('content',v)}})
        return rewriter.transform(await asset('/'))
      }
    }
    return env.ASSETS.fetch(request)
  }
}
