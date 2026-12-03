// Compatibility view adapter: interpretation is owned by the shared rule engine.
import {variantRuleSet} from './variant-rules.mjs';
export function variantRestrictions(champion,variant){return variantRuleSet(champion,variant).summary;}
