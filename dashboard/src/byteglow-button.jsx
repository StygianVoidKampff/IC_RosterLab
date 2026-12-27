import React from 'react';

export function ByteGlowButton({id}){
  if(!Number.isSafeInteger(id)||id<1)return null;
  return <a className="byteglow-button" href={`https://ic.byteglow.com/champion/${id}`}
    target="_blank" rel="noopener noreferrer" title={`Open ByteGlow champion #${id} in a new tab`}>
    View Champion (ByteGlow)
  </a>;
}
