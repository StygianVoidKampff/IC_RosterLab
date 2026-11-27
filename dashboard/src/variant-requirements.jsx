import React from 'react';
import {variantRestrictions} from '../dist/variant-restrictions.mjs';

const requirementLabels={optional:'Optional',required:'Required',fixed:'Required · locked',movable:'Required · movable'};

// Read the same target scale as the formation screen, keeping its thresholds canonical.
export function VariantRequirements({champion}){
  if(!champion)return null;
  const targets=[...document.querySelectorAll('.variant-targets button')].map(button=>({
    variant:Number(button.dataset.variant),tier:Number(button.dataset.tier),
    zone:Number(button.querySelector('.target-zone').textContent),dps:button.querySelector('.target-dps').textContent
  }));
  return <section className="variant-requirements" aria-label={`${champion.name} variant requirements`}>
    <header><span>{champion.name} · Variant requirements</span><small>Inspecting requirements does not change event picks</small></header>
    <div className="planner-table-frame"><table className="planner-table"><thead><tr>{['Variant','Required champion','Alignment','Role','Other restrictions','Targets'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{[1,2,3].map(number=>{
      const variant=champion.variants?.find(v=>v.number===number),summary=variantRestrictions(champion.name,variant);
      return <tr key={number}><th scope="row"><span>V{number} · {variant?.name??'Rules unavailable'}</span>{variant?.rules&&<details><summary>Full rules</summary><p>{variant.rules}</p></details>}</th><td>{requirementLabels[summary?.requirement]??'Unverified'}</td><td>{summary?summary.alignment??'—':'Unverified'}</td><td>{summary?summary.role??'—':'Unverified'}</td><td>{summary?summary.other??'—':'See full rules'}</td><td><div className="requirements-targets">{targets.filter(t=>t.variant===number).map(target=>{
        const zone=target.tier===1?variant?.tier1??target.zone:target.zone;
        return <span key={target.tier}>T{target.tier}<strong>Zone {zone}</strong><small>{zone===target.zone?`${target.dps} DPS`:'DPS unavailable'}</small></span>;
      })}</div></td></tr>;
    })}</tbody></table></div>
  </section>;
}
