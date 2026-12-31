import React from 'react';

const source='https://docs.google.com/document/d/1R_exQd-hmfyY8nD0-DGeQtMZ9MqfowIPQKx_rR8u0jM/edit';
export function ChampionRanks({ranking,interactive=true}){
  const tier=ranking?.tier;
  const date=ranking?.syncedAt?new Date(ranking.syncedAt).toLocaleDateString():null;
  const status=date?(ranking.stale?'Cached':'Synced')+' '+date:'No verified sync';
  const title='Tyredack overall tier: '+(tier??'Unrated')+' · '+status;
  const Tag=interactive?'a':'span';
  return <div className="champion-ranks">
    <span className="custom-rank" title="Custom ranking coming later" aria-label="Custom rank unavailable">
      <small>Custom</small><strong>—</strong>
    </span>
    <Tag className="tyredack-rank" data-tier={tier?.[0]} title={title} aria-label={title}
      {...interactive?{href:source,target:'_blank',rel:'noopener noreferrer'}:{}}>
      <small>Tyredack</small><strong>{tier??'—'}</strong>
      {ranking?.stale&&<small>{tier?'Cached':'Offline'}</small>}
    </Tag>
  </div>;
}
