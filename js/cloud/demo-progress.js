// Local test data for the preview demo accounts. The regular progress client uses Supabase.
import { previewDemoProfile, read, write } from '../core/store.js';
import { addDays, ymd } from '../core/dates.js';
import { validProgressImage } from '../domain/progress.js';

const key = 'demoProgress';
const me = previewDemoProfile?.id;
const friend = { userId: '00000000-0000-4000-8000-000000000101', username: 'alex_demo' };
const mine = '00000000-0000-4000-8000-000000000102';
const theirs = '00000000-0000-4000-8000-000000000103';
export const demoProgressFriends = [friend];

function sampleImage(first, second) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  const shade = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  shade.addColorStop(0, first);
  shade.addColorStop(1, second);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(240, 150);
  ctx.rotate(-.27);
  ctx.fillStyle = '#e9eff4';
  ctx.fillRect(-95, -7, 190, 14);
  ctx.fillRect(-86, -46, 26, 92);
  ctx.fillRect(60, -46, 26, 92);
  ctx.restore();
  ctx.fillStyle = '#e9eff4';
  ctx.font = '600 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DEMO PROGRESS', 240, 260);
  return canvas.toDataURL('image/jpeg', .72);
}

function store(data) {
  if (!write(key, data)) throw new Error('Could not save this demo on the device.');
}

function data() {
  const saved = read(key, null);
  if (saved) return saved;
  const now = new Date();
  const initial = {
    photos: [
      { id: mine, user_id: me, owner: { username: 'you' }, photo_date: ymd(now),
        caption: 'First check-in', image_data: sampleImage('#26384a', '#374c63') },
      { id: theirs, user_id: friend.userId, owner: friend, photo_date: ymd(addDays(now, -3)),
        caption: 'Training together this week', image_data: sampleImage('#213f38', '#4b634d') },
    ],
    tags: [{ photo_id: theirs, owner_id: friend.userId, invited_id: me, accepted: false, collaborator: { username: 'you' } }],
    reactions: [{ photo_id: theirs, emoji: '💪', reaction_count: 1, mine: false }],
    comments: [{ id: '00000000-0000-4000-8000-000000000104', photo_id: theirs,
      user_id: friend.userId, username: friend.username, created_at: now.toISOString(), body: 'Ready for the next session?' }],
  };
  store(initial);
  return initial;
}

function photoPage(rows, before, limit) {
  const offset = before ? Math.max(0, rows.findIndex(row => row.id === before.id) + 1) : 0;
  return rows.slice(offset, offset + limit);
}

export const demoProgress = {
  async progressPhotos(before) {
    return photoPage(data().photos, before, 30);
  },
  async postProgressPhoto(photo) {
    if (!validProgressImage(photo.image_data) || !photo.photo_date) throw new Error('Check the picture and date.');
    const saved = data();
    if (saved.photos.some(row => row.id === photo.id)) return;
    saved.photos.unshift({ ...photo, user_id: me, owner: { username: 'you' } });
    store(saved);
  },
  async deleteProgressPhoto(id) {
    const saved = data();
    if (!saved.photos.some(row => row.id === id && row.user_id === me)) throw new Error('Only the owner can delete this picture.');
    saved.photos = saved.photos.filter(row => row.id !== id);
    saved.tags = saved.tags.filter(row => row.photo_id !== id);
    saved.reactions = saved.reactions.filter(row => row.photo_id !== id);
    saved.comments = saved.comments.filter(row => row.photo_id !== id);
    store(saved);
  },
  async progressCollaborators(ids) {
    return data().tags.filter(row => ids.includes(row.photo_id));
  },
  async inviteProgressCollaborator(id, friendId) {
    const saved = data();
    if (friendId !== friend.userId || !saved.photos.some(row => row.id === id && row.user_id === me)
      || saved.tags.some(row => row.photo_id === id)) throw new Error('This picture can’t invite that collaborator.');
    saved.tags.push({ photo_id: id, owner_id: me, invited_id: friendId, accepted: false, collaborator: friend });
    store(saved);
  },
  async respondToProgressCollaboration(id, accept) {
    const saved = data();
    const tag = saved.tags.find(row => row.photo_id === id && (row.invited_id === me || !accept && row.owner_id === me));
    if (!tag) throw new Error('This invitation is no longer available.');
    if (accept) tag.accepted = true;
    else saved.tags = saved.tags.filter(row => row !== tag);
    store(saved);
  },
  async progressReactions(ids) {
    return data().reactions.filter(row => ids.includes(row.photo_id));
  },
  async setProgressReaction(id, emoji, remove) {
    const saved = data();
    const existing = saved.reactions.find(row => row.photo_id === id && row.emoji === emoji);
    if (Boolean(existing?.mine) === !remove) return;
    if (existing) {
      existing.mine = !remove;
      existing.reaction_count += remove ? -1 : 1;
      saved.reactions = saved.reactions.filter(row => row.reaction_count > 0);
    } else saved.reactions.push({ photo_id: id, emoji, reaction_count: 1, mine: true });
    store(saved);
  },
  async progressComments(id, before) {
    return photoPage(data().comments.filter(row => row.photo_id === id), before, 30).reverse();
  },
  async postProgressComment(photoId, id, body) {
    const saved = data();
    if (saved.comments.some(row => row.id === id)) return;
    saved.comments.unshift({ id, photo_id: photoId, user_id: me, username: 'you', body: body.trim(), created_at: new Date().toISOString() });
    store(saved);
  },
  async deleteProgressComment(id) {
    const saved = data();
    saved.comments = saved.comments.filter(row => row.id !== id || row.user_id !== me);
    store(saved);
  },
};
