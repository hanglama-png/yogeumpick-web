"""Refresh a checked snapshot. Python 3.10+, standard library only."""
import json,os,re,sys,datetime as dt,urllib.request as web,time
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'public'
data=root/'data'
base=os.getenv('SOURCE_BASE','https://www.mvnopick.com').rstrip('/')
def get(path):
 for i in range(3):
  try:
   with web.urlopen(base+'/'+path,timeout=60) as r:return r.read()
  except OSError:
   if i==2:raise
   time.sleep(2**i)
def positive(n):return n if type(n) is int and n>0 else None
def normalize(x,checks):
 pid=x['id']
 fee=positive(x.get('monthly_display_fee_won'))
 months=positive(x.get('discount_months'))
 after=positive(x.get('after_discount_fee_won'))
 life=x.get('discount_type')=='LIFETIME_LABEL'
 total=None
 if fee:
  if life:total=fee*12
  elif months and (months>=12 or after):total=min(12,months)*fee+max(0,12-months)*(after or 0)
 name=x['name']
 # Reject GB, decimal amounts, 15G and ambiguous shorthand such as 200분5G.
 signal=re.search(r'(?:^|[\s\[(]|시월)5G(?!\s*B|\d)',name,re.I)
 if x.get('data_gb')==5 and not re.search(r'5\s*GB|(?:^|[\[(])5G',name,re.I):signal=None
 gen='LTE' if x.get('generation')=='LTE' or 'LTE' in name.upper() else '5G' if signal else None
 check=checks.get(pid,{})
 return dict(id=pid,brand=x['brand'],name=name,url=x['official_url'] if re.match(r'https?://',x.get('official_url') or '') else None,
  observed_date=(x.get('observed_at_kst') or '')[:10],status=check.get('status'),attempted=check.get('attempted_at_utc'),
  fee=fee,months=months,after=after,life=life,total=total,gb=x.get('data_gb'),daily=x.get('daily_data_gb'),net=x.get('mno'),gen=gen,
  qos=x.get('qos_kbps'),voice='기본제공' if x.get('voice_unlimited') else x.get('voice_minutes'),sms='기본제공' if x.get('sms_unlimited') else x.get('sms_count'))
def main():
 if '--logos' in sys.argv:
  for item in json.loads((data/'carriers-meta.json').read_text()):
   if item.get('logo'):
    f=root/item['logo'].lstrip('/')
    if f.exists():continue
    b=get(item['logo'].lstrip('/'))
    if not (b.startswith(b'\x89PNG') or b'<svg' in b[:1024]):raise ValueError(f)
    f.write_bytes(b)
  return
 src,checks=[json.loads(get(p)) for p in ['plans.public.json','plan-checks.json']]
 rows=[normalize(x,checks) for x in src]
 out=data/'plans-live.json'
 old=json.loads(out.read_text())['plans'] if out.exists() else []
 def valid(a):return [p for p in a if p['fee'] and p['status']=='product_matched']
 if len(set(p['id'] for p in rows))!=len(rows) or len(valid(rows))<max(50,len(valid(old))*.8) or (old and max(x['observed_date'] for x in rows)<max(x['observed_date'] for x in old)):raise ValueError('Invalid, stale or incomplete snapshot')
 temp=out.with_suffix('.tmp')
 temp.write_text(json.dumps(dict(synced_at=dt.datetime.now(dt.timezone.utc).isoformat(),plans=rows),ensure_ascii=False,separators=(',',':')))
 temp.replace(out)
 print(len(rows),len(valid(rows)))
if __name__=='__main__':main()
