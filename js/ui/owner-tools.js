// Owner tools: find a member, then ban/unban or remove their account.
import { html, render, toast } from '../core/dom.js';
import { fmtLong } from '../core/dates.js';
import { openSheet, confirmDialog } from './sheet.js';
import { icons } from './icons.js';
import { ownerMembers, ownerSetBan, ownerRemoveMember } from '../cloud/owner.js';

export async function openOwnerTools() {
  await openSheet({
    title: 'Owner tools',
    subtitle: 'Ban or remove members. Banned members are signed out and can’t sign in until unbanned.',
    className: 'owner-tools-sheet',
    body: html`
      <label class="field library-search"><span class="sr-only">Search members</span>${icons.search}
        <input class="input" type="search" data-owner-search placeholder="Search username or name" autocomplete="off" enterkeyhint="search"></label>
      <div class="owner-list" data-owner-list role="list"><p class="muted small">Loading members…</p></div>`,
    onMount(sheet) {
      const list = sheet.querySelector('[data-owner-list]'), search = sheet.querySelector('[data-owner-search]');
      let members = [], generation = 0, timer = 0;
      const show = () => render(list, members.length ? html`${members.map((m) => html`
        <div class="owner-member" role="listitem" data-key="${m.id}">
          <div class="row-main"><b>${m.display_name || '@' + m.username}${m.owner ? html` <span class="owner-badge">Owner</span>` : ''}${m.banned ? html` <span class="owner-badge banned">Banned</span>` : ''}</b>
            <small>@${m.username} · joined ${fmtLong(String(m.created_at).slice(0, 10))}</small></div>
          ${m.owner ? '' : html`<div class="owner-actions">
            <button type="button" class="btn btn-soft btn-sm" data-owner-ban="${m.id}" data-banned="${m.banned ? '1' : ''}">${m.banned ? 'Unban' : 'Ban'}</button>
            <button type="button" class="btn btn-danger btn-sm" data-owner-remove="${m.id}">Remove</button></div>`}
        </div>`)}` : html`<p class="muted small">No members found.</p>`);
      const load = async () => {
        const mine = ++generation;
        try {
          const rows = await ownerMembers(search.value.trim());
          if (mine !== generation || !sheet.isConnected) return;
          members = rows; show();
        } catch (error) {
          if (mine === generation && sheet.isConnected) render(list, html`<p class="form-error">${error.message}</p>`);
        }
      };
      search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 250); });
      sheet.addEventListener('click', async (event) => {
        const ban = event.target.closest('[data-owner-ban]'), remove = event.target.closest('[data-owner-remove]');
        const member = members.find((m) => m.id === (ban || remove)?.dataset[ban ? 'ownerBan' : 'ownerRemove']);
        if (!member) return;
        const name = '@' + member.username;
        if (ban) {
          const banning = !ban.dataset.banned;
          if (banning && !await confirmDialog(`${name} will be signed out on every device and won’t be able to sign in. You can unban them later.`, { title: `Ban ${name}?`, ok: 'Ban', danger: true })) return;
          try { await ownerSetBan(member.id, banning); toast(banning ? `${name} is banned.` : `${name} is unbanned.`); await load(); }
          catch (error) { toast(error.message, { tone: 'error' }); }
        } else {
          if (!await confirmDialog(`This deletes ${name}’s account and all their workouts, meals, photos and messages. It can’t be undone.`, { title: `Remove ${name}?`, ok: 'Remove account', danger: true })) return;
          try { await ownerRemoveMember(member.id); toast(`${name} was removed.`); await load(); }
          catch (error) { toast(error.message, { tone: 'error' }); }
        }
      });
      void load();
    },
  });
}
