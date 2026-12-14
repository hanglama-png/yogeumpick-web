from sync_plans import normalize
for n,g in [('5GB',None),('15GB',None),('15G',None),('음성 200분5G',None),('5G 든든 5GB','5G'),('LTE 5GB','LTE')]:
 x=dict(name=n,id='1',brand='test',data_gb=5)
 assert normalize(x,{})['gen']==g
for fee in [None,0,'',False]:
 assert normalize(dict(x,monthly_display_fee_won=fee),{})['fee'] is None
x.update(monthly_display_fee_won=10,discount_months=6)
assert normalize(x,{})['total'] is None
assert normalize(dict(x,after_discount_fee_won=19800),{})['total']==118860
