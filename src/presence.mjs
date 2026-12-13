export const PRESENCE_TTL_MS = 12000;
const roles = ['michael','liv'];

export function isRoleOnline(session,role,now = Date.now()) {
  return Boolean(session.tokens?.[role] && session.presence?.[role] > 0 && now - session.presence[role] < PRESENCE_TTL_MS);
}

// Client leases are ephemeral. Persisted credentials survive restart, presence does not.
export class PresenceLeases {
  constructor({ttlMs=PRESENCE_TTL_MS,maxClients=32}={}) {
    this.ttlMs=ttlMs;this.maxClients=maxClients;this.sessions=new Map();
  }
  touch(session,role,clientId,now=Date.now()) {
    if(!roles.includes(role)||typeof clientId!=='string'||!clientId.length||clientId.length>80)throw Error('Invalid client presence');
    let clients=this.sessions.get(session.id);
    if(!clients){clients=new Map();this.sessions.set(session.id,clients);}
    for(const [key,lease]of clients)if(now-lease.at>=this.ttlMs)clients.delete(key);
    const key=`${role}:${clientId}`;
    if(!clients.has(key)&&clients.size>=this.maxClients)throw Error('Too many active browser clients');
    const wasOnline=isRoleOnline(session,role,now);
    clients.set(key,{role,at:Math.max(clients.get(key)?.at||0,now)});
    const latest=Math.max(...[...clients.values()].filter(lease=>lease.role===role).map(lease=>lease.at));
    session.presence[role]=Math.max(session.presence[role]||0,latest);
    return !wasOnline;
  }
  prune(now=Date.now()) {
    for(const [id,clients]of this.sessions){
      for(const [key,lease]of clients)if(now-lease.at>=this.ttlMs)clients.delete(key);
      if(!clients.size)this.sessions.delete(id);
    }
  }
}
