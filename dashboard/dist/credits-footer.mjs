// Shared attribution UI. Source provenance and license notices remain in the data/repository.
class LabFooter extends HTMLElement{
  connectedCallback(){
    if(this.dataset.mounted)return;
    this.dataset.mounted='true';
    this.innerHTML=`<footer class="common-footer"><div><span class="footer-brand">IC Roster Lab</span><span id="sync" class="footer-sync"></span></div><button type="button" class="credits-trigger">Credits</button></footer>
    <dialog class="credits-dialog" aria-labelledby="credits-title"><div class="credits-content"><header><h2 id="credits-title">Credits &amp; acknowledgements</h2><form method="dialog"><button aria-label="Close credits" title="Close" type="submit">×</button></form></header>
    <section><h3><a href="https://ic.byteglow.com/" target="_blank" rel="noreferrer">Byteglow</a></h3><p>Account data powered by Byteglow. Thank you to its independent developer for the original account-data foundation and verified champion thumbnails. Byteglow assets and code retain their respective ownership.</p></section>
    <section><h3><a href="https://github.com/Emmotes/emmotes.github.io/tree/main/docs" target="_blank" rel="noreferrer">Emmotes</a></h3><p>These community projects make the lab’s reference and planning features possible.</p><ul><li><a href="https://github.com/Emmotes/ic_servercalls" target="_blank" rel="noreferrer">Idle Champions Server Calls</a> — the read-only protocol used for direct account syncing.</li><li><a href="https://emmotes.github.io/ic_spoilers/" target="_blank" rel="noreferrer">Idle Champions Spoilers</a> — event previews, rosters and variant references.</li><li><a href="https://emmotes.github.io/ic_wiki/" target="_blank" rel="noreferrer">Idle Champions Wiki</a> — champion traits, abilities, equipment and feats.</li><li><a href="https://emmotes.github.io/ic_rosters/" target="_blank" rel="noreferrer">Idle Champions Rosters</a> — additional roster and patron reference tables.</li></ul></section>
    <section><h3><a href="https://www.idlechampions.com/" target="_blank" rel="noreferrer">Idle Champions of the Forgotten Realms</a></h3><p>Game data, characters and artwork belong to their respective owners, including Codename Entertainment and Wizards of the Coast. Direct account snapshots are sourced from the game servers; historical Byteglow provenance remains attached to older imports.</p></section>
    <details><summary>Open-source licenses</summary><p>Emmotes’ server-call code: copyright © 2024 Emmote (@Emmotes), MIT. Wiki: copyright © 2023 Emmote (@Emmotes), MIT. Upstream license notices are retained in this repository.</p><p><a href="https://github.com/Emmotes/ic_servercalls/blob/main/LICENSE" target="_blank" rel="noreferrer">Server Calls license</a> · <a href="https://github.com/Emmotes/ic_wiki/blob/main/LICENSE" target="_blank" rel="noreferrer">Wiki license</a> · <a href="https://github.com/Emmotes/ic_rosters/blob/main/LICENSE" target="_blank" rel="noreferrer">Rosters license</a></p><p>The interface uses React and React DOM (MIT) and marked (MIT); their bundled license notices are preserved.</p></details>
    </div></dialog>`;
    const dialog=this.querySelector('dialog');
    this.querySelector('.credits-trigger').addEventListener('click',()=>dialog.showModal());
    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  }
}
if(!customElements.get('lab-footer'))customElements.define('lab-footer',LabFooter);
