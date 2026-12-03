import {useEffect,useState} from 'react';
import {getSpoilersPreference,subscribeSpoilersPreference} from '../dist/feature-state.mjs';

export function useSpoilers(){
  const [enabled,setEnabled]=useState(getSpoilersPreference);
  useEffect(()=>subscribeSpoilersPreference(setEnabled),[]);
  return enabled;
}
