// Educational fixture: never connects to a real rental provider.
export function rentalTool(action, input) {
  const fail = (code) => ({ok:false, code});
  const success = (data) => ({ok:true, ...data});
  const venues = [
    {id:'city-demo', name:'Central demo', city:'Cidade Exemplo'},
    {id:'airport-demo', name:'Airport demo', city:'Cidade Exemplo'},
  ];
  const options = [
    {id:'eco-basic', group:'Economy', coverage:'Basic', dailyCents:12000},
    {id:'eco-plus', group:'Economy', coverage:'Plus', dailyCents:16000},
    {id:'family-basic', group:'Family', coverage:'Basic', dailyCents:20000},
  ];
  const id = (value) => typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value);
  const parsePeriod = ({pickup, dropoff} = {}) => {
    if (typeof pickup !== 'string' || typeof dropoff !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\dZ$/.test(pickup) ||
        !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\dZ$/.test(dropoff)) return null;
    const a = Date.parse(pickup), b = Date.parse(dropoff);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) return null;
    if (new Date(a).toISOString().replace('.000Z','Z') !== pickup ||
        new Date(b).toISOString().replace('.000Z','Z') !== dropoff) return null;
    const days = Math.ceil((b-a)/86400000);
    if (days > 30) return null;
    return {pickup, dropoff, days};
  };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('INVALID_INPUT');
  const period = parsePeriod(input);
  const venue = venues.find(v=>v.id===input.locationId);
  const option = options.find(o=>o.id===input.offerId);
  const quote = () => {
    if (!period || !venue || !option) return null;
    return {locationId:venue.id, offerId:option.id, ...period,
      amountCents:period.days*option.dailyCents,currency:'BRL', simulation:true};
  };
  const preId = () => id(input.requestId) ? 'demo-'+input.requestId : null;
  switch(action) {
    case 'period': return period ? success({period}) : fail('INVALID_PERIOD');
    case 'locations':
      if(!period) return fail('INVALID_PERIOD');
      return success({locations:venues.filter(v=>v.city===input.city)});
    case 'offers':
      if(!period || !venue) return fail('INVALID_SEARCH');
      return success({offers:options.map(o=>({...o, amountCents:o.dailyCents*period.days, currency:'BRL'})),simulation:true});
    case 'checkout': {
      const q=quote();
      if(!q) return fail('INVALID_OFFER');
      return success({quote:q,requiresConfirmation:true});
    }
    case 'pre-reservation': {
      const q=quote(), reservationId=preId();
      if(!q || !reservationId) return fail('INVALID_REQUEST');
      if(input.confirmed!==true) return fail('CONFIRMATION_REQUIRED');
      // Deterministic mock receipt, not durable idempotency or a provider write.
      return success({reservationId, quote:q, status:'SIMULATED_PRE_RESERVATION'});
    }
    case 'payment': {
      if(!id(input.requestId) || input.reservationId!==preId()) return fail('INVALID_REFERENCE');
      if(input.confirmed!==true) return fail('CONFIRMATION_REQUIRED');
      return success({paymentRef:'fixture-'+input.requestId,status:'SIMULATED_ONLY',externalWrite:false});
    }
    case 'status':
      if(!id(input.requestId) || input.reservationId!==preId()) return fail('INVALID_REFERENCE');
      return success({reservationId:preId(), status:'SIMULATED_PRE_RESERVATION',authoritative:false});
    default:return fail('UNKNOWN_ACTION');
  }
}

export function route(event, map) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) throw Error('INVALID_EVENT');
  if (typeof event.action !== 'string' || !Object.hasOwn(map,event.action)) throw Error('UNKNOWN_ACTION');
  if (!event.input || typeof event.input !== 'object' || Array.isArray(event.input)) throw Error('INVALID_INPUT');
  const workflowId = map[event.action];
  if (!workflowId || workflowId.startsWith('REPLACE_')) throw Error('CONFIGURE_WORKFLOW_IDS_FIRST');
  return {action:event.action, workflowId, input:event.input};
}
